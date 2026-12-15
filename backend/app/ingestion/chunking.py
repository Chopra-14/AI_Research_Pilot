from __future__ import annotations

import re
import uuid
from dataclasses import dataclass
from typing import List, Optional

from app.ingestion.pdf_parser import ParsedPDF


@dataclass
class DocumentChunk:
    id: str
    chunk_index: int
    page_number: int
    section_heading: str
    content: str
    contextual_header: str
    token_count: int


SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9(\[])")


def _split_into_sentences(text: str) -> List[str]:
    text = re.sub(r"\s+", " ", text).strip()
    if not text:
        return []
    parts = SENTENCE_SPLIT_RE.split(text)
    return [p.strip() for p in parts if p.strip()]


def _normalize_heading(raw_heading: str) -> str:
    h = re.sub(r"\s+", " ", raw_heading).strip()
    return h[:180] if h else "Body"


def build_structure_aware_chunks(
    parsed: ParsedPDF,
    paper_title: str,
    paper_year: Optional[int] = None,
    target_words: int = 240,
    overlap_words: int = 45,
) -> List[DocumentChunk]:
    """
    Split parsed PDF into structure-aware, sentence-aligned chunks preserving
    section headings and page numbers, enriched with contextual headers.
    """
    sections: List[dict] = []
    current_heading = "Abstract / Overview"
    current_page = 1
    current_paragraphs: List[tuple[int, str]] = []

    for page in parsed.pages:
        if not page.blocks and page.text.strip():
            current_paragraphs.append((page.page_number, page.text.strip()))
            continue

        for block in page.blocks:
            if block.is_heading:
                if current_paragraphs:
                    sections.append(
                        {
                            "heading": current_heading,
                            "start_page": current_page,
                            "paragraphs": current_paragraphs,
                        }
                    )
                    current_paragraphs = []
                current_heading = _normalize_heading(block.text)
                current_page = page.page_number
            else:
                # Skip reference bloat if massive, or keep short references chunks
                current_paragraphs.append((page.page_number, block.text))

    if current_paragraphs:
        sections.append(
            {
                "heading": current_heading,
                "start_page": current_page,
                "paragraphs": current_paragraphs,
            }
        )

    chunks: List[DocumentChunk] = []
    chunk_idx = 0
    year_label = f" ({paper_year})" if paper_year else ""

    for sec in sections:
        heading = sec["heading"]
        # Flatten section into (page_number, sentence) pairs so every chunk tracks exact page
        sentence_items: List[tuple[int, str]] = []
        for pno, para in sec["paragraphs"]:
            for sent in _split_into_sentences(para):
                sentence_items.append((pno, sent))

        if not sentence_items:
            continue

        i = 0
        while i < len(sentence_items):
            words_acc = 0
            selected: List[tuple[int, str]] = []
            j = i
            while j < len(sentence_items):
                pno, sent = sentence_items[j]
                w = len(sent.split())
                if selected and words_acc + w > target_words:
                    break
                selected.append((pno, sent))
                words_acc += w
                j += 1

            if not selected:
                selected = [sentence_items[i]]
                j = i + 1

            content = " ".join(s for _, s in selected).strip()
            page_num = selected[0][0]
            contextual_header = f"[Paper: {paper_title}{year_label} | Section: {heading} | Page {page_num}]"

            chunks.append(
                DocumentChunk(
                    id=str(uuid.uuid4()),
                    chunk_index=chunk_idx,
                    page_number=page_num,
                    section_heading=heading,
                    content=content,
                    contextual_header=contextual_header,
                    token_count=len(content.split()),
                )
            )
            chunk_idx += 1

            if j >= len(sentence_items):
                break

            # Step back by overlap_words sentences
            back_words = 0
            new_i = j
            while new_i > i + 1 and back_words < overlap_words:
                new_i -= 1
                back_words += len(sentence_items[new_i][1].split())
            i = max(i + 1, new_i)

    return chunks
