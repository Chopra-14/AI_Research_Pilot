from __future__ import annotations

import re
from pathlib import Path
from typing import Dict, Any, List, Optional

from app.ingestion.pdf_parser import ParsedPDF


def extract_metadata(parsed: ParsedPDF, filename: str) -> Dict[str, Any]:
    """Extract title, authors, publication year, abstract, and venue from a parsed PDF."""
    meta = parsed.pdf_metadata or {}
    first_page_blocks = parsed.pages[0].blocks if parsed.pages else []
    first_page_text = parsed.pages[0].text if parsed.pages else ""

    # 1. Title: prefer largest font block on page 1 if meaningful, else PDF metadata title, else filename
    title = ""
    if first_page_blocks:
        # Look among top 6 blocks on page 1 for largest font block that isn't a journal header
        top_blocks = [b for b in first_page_blocks[:8] if len(b.text) >= 12]
        if top_blocks:
            best = max(top_blocks, key=lambda b: (b.font_size, min(len(b.text), 180)))
            candidate = best.text.replace("\n", " ").strip()
            if 10 <= len(candidate) <= 280 and not candidate.lower().startswith("abstract"):
                title = candidate

    raw_meta_title = str(meta.get("title") or "").strip()
    if not title and raw_meta_title and len(raw_meta_title) > 5:
        title = raw_meta_title
    if not title:
        title = Path(filename).stem.replace("_", " ").replace("-", " ").strip().title()

    # 2. Authors: look at PDF metadata or lines between title and Abstract on page 1
    authors: List[str] = []
    raw_author = str(meta.get("author") or "").strip()
    if raw_author and raw_author.lower() not in {"unknown", "author", "user", "admin"}:
        authors = [a.strip() for a in re.split(r"[,;]|\band\b", raw_author) if len(a.strip()) > 2][:8]

    if not authors and first_page_text:
        lines = [l.strip() for l in first_page_text.splitlines() if l.strip()]
        for i, line in enumerate(lines[:15]):
            if line == title or title in line:
                # Inspect next 1-3 lines before Abstract/Keywords
                for nxt in lines[i + 1 : i + 5]:
                    if re.match(r"^(abstract|keywords|1\.|introduction|doi:|http)", nxt, re.I):
                        break
                    if "@" in nxt or re.search(r"university|institute|department|college|lab", nxt, re.I):
                        continue
                    if 3 <= len(nxt) <= 140:
                        parts = [p.strip() for p in re.split(r"[,;]|\band\b", nxt) if len(p.strip()) >= 3]
                        authors.extend(parts)
                break
        authors = authors[:8]

    # 3. Year
    year: Optional[int] = None
    creation_date = str(meta.get("creationDate") or "")
    m_date = re.search(r"(19\d{2}|20[0-2]\d)", creation_date)
    if m_date:
        year = int(m_date.group(1))
    m_text_year = re.search(r"\b(20[0-2]\d|199\d)\b", first_page_text[:1500])
    if m_text_year:
        year = int(m_text_year.group(1))

    # 4. Abstract
    abstract = ""
    abs_match = re.search(
        r"(?:^|\n)\s*Abstract[:.\s—-]*\n?(.*?)(?=\n\s*(?:Keywords|Index Terms|1\.?\s+Introduction|I\.\s+Introduction|Introduction)\b)",
        parsed.full_text[:6000],
        re.IGNORECASE | re.DOTALL,
    )
    if abs_match:
        abstract = re.sub(r"\s+", " ", abs_match.group(1)).strip()
    elif len(first_page_text) > 120:
        abstract = re.sub(r"\s+", " ", first_page_text[:700]).strip()

    # 5. Venue / Journal hint
    venue = str(meta.get("subject") or "").strip()
    if not venue:
        venue_match = re.search(
            r"(IEEE[^\n]{0,80}|Elsevier[^\n]{0,80}|Springer[^\n]{0,80}|ACM[^\n]{0,80}|"
            r"Computers and Electronics in Agriculture|Journal of[^\n]{0,60}|Proceedings of[^\n]{0,80}|arXiv:\d+\.\d+)",
            first_page_text[:1200],
            re.IGNORECASE,
        )
        if venue_match:
            venue = venue_match.group(1).strip()

    return {
        "title": title,
        "authors": authors or ["Research Author(s)"],
        "year": year,
        "abstract": abstract[:2000],
        "venue": venue[:250],
    }
