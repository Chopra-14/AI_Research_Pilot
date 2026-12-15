from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import List, Dict, Any

import pymupdf as fitz  # PyMuPDF


@dataclass
class TextBlock:
    text: str
    page_number: int
    font_size: float = 10.0
    is_bold: bool = False
    is_heading: bool = False


@dataclass
class ParsedPage:
    page_number: int
    text: str
    blocks: List[TextBlock] = field(default_factory=list)


@dataclass
class ParsedPDF:
    page_count: int
    pdf_metadata: Dict[str, Any]
    pages: List[ParsedPage]
    full_text: str


HEADING_PATTERN = re.compile(
    r"^(?:"
    r"(?:\d+(?:\.\d+)*\.?\s+[A-Z][^\n]{2,90})|"
    r"(?:[IVX]+\.\s+[A-Z][^\n]{2,90})|"
    r"(?:Abstract|ABSTRACT|Introduction|INTRODUCTION|Related Work|RELATED WORK|"
    r"Background|Methodology|METHODOLOGY|Methods|Materials and Methods|"
    r"Proposed Method|Proposed Approach|Experimental Setup|Experiments|Results|"
    r"Results and Discussion|Discussion|Limitations|Future Work|Future Scope|"
    r"Conclusion|Conclusions|Conclusion and Future Work|References|Acknowledgments?)"
    r")$"
)


def _clean_text(text: str) -> str:
    text = re.sub(r"-\s*\n\s*", "", text)
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def parse_pdf(file_path: str | Path) -> ParsedPDF:
    """Extract page-level text and layout blocks from a PDF using PyMuPDF."""
    path = Path(file_path)
    doc = fitz.open(str(path))
    try:
        pdf_metadata = doc.metadata or {}
        raw_pages: List[ParsedPage] = []

        # Collect font sizes across document to estimate body text size
        font_sizes: List[float] = []
        page_dicts: List[tuple[int, dict]] = []
        for idx, page in enumerate(doc, start=1):
            pdict = page.get_text("dict")
            page_dicts.append((idx, pdict))
            for block in pdict.get("blocks", []):
                if block.get("type") != 0:
                    continue
                for line in block.get("lines", []):
                    for span in line.get("spans", []):
                        txt = span.get("text", "").strip()
                        if txt:
                            font_sizes.append(float(span.get("size", 10.0)))

        median_size = sorted(font_sizes)[len(font_sizes) // 2] if font_sizes else 10.0

        all_page_texts: List[str] = []
        for page_num, pdict in page_dicts:
            blocks: List[TextBlock] = []
            page_lines: List[str] = []

            for block in pdict.get("blocks", []):
                if block.get("type") != 0:
                    continue
                block_text_parts: List[str] = []
                sizes: List[float] = []
                bold_flags: List[bool] = []

                for line in block.get("lines", []):
                    line_str = "".join(span.get("text", "") for span in line.get("spans", [])).strip()
                    if not line_str:
                        continue
                    block_text_parts.append(line_str)
                    for span in line.get("spans", []):
                        if span.get("text", "").strip():
                            sizes.append(float(span.get("size", median_size)))
                            flags = int(span.get("flags", 0))
                            font_name = str(span.get("font", "")).lower()
                            bold_flags.append(bool(flags & 16) or ("bold" in font_name))

                joined = _clean_text("\n".join(block_text_parts))
                if not joined:
                    continue

                avg_size = sum(sizes) / len(sizes) if sizes else median_size
                is_bold = (sum(1 for b in bold_flags if b) > len(bold_flags) / 2) if bold_flags else False
                first_line = joined.split("\n")[0].strip()

                is_heading = (
                    len(joined) <= 120
                    and "\n" not in joined
                    and (
                        bool(HEADING_PATTERN.match(first_line))
                        or (avg_size >= median_size * 1.15 and len(first_line.split()) <= 12)
                        or (is_bold and len(first_line.split()) <= 10 and not first_line.endswith("."))
                    )
                )

                blocks.append(
                    TextBlock(
                        text=joined,
                        page_number=page_num,
                        font_size=round(avg_size, 2),
                        is_bold=is_bold,
                        is_heading=is_heading,
                    )
                )
                page_lines.append(joined)

            page_text = "\n\n".join(page_lines).strip()
            all_page_texts.append(page_text)
            raw_pages.append(ParsedPage(page_number=page_num, text=page_text, blocks=blocks))

        return ParsedPDF(
            page_count=len(raw_pages),
            pdf_metadata=pdf_metadata,
            pages=raw_pages,
            full_text="\n\n".join(all_page_texts),
        )
    finally:
        doc.close()
