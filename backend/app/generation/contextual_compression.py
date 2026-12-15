from __future__ import annotations

import re
from typing import List, Dict, Any

from app.retrieval.bm25_search import tokenize


SENTENCE_RE = re.compile(r"(?<=[.!?])\s+")


def compress_passages(
    query: str,
    passages: List[Dict[str, Any]],
    max_sentences_per_passage: int = 4,
) -> List[Dict[str, Any]]:
    """
    Contextual compression: keep the highest-signal sentences from each retrieved chunk
    so LLM context remains concise while preserving full passage text for citation verification.
    """
    q_tokens = set(tokenize(query))
    compressed: List[Dict[str, Any]] = []

    for p in passages:
        content = p.get("content", "")
        sentences = [s.strip() for s in SENTENCE_RE.split(content) if s.strip()]
        if len(sentences) <= max_sentences_per_passage:
            snippet = content
        else:
            scored_sents = []
            for idx, sent in enumerate(sentences):
                s_toks = set(tokenize(sent))
                overlap = len(q_tokens & s_toks) / max(len(q_tokens), 1)
                # Slight boost for numeric/empirical statements and lead sentence
                num_boost = 0.15 if re.search(r"\d+(?:\.\d+)?%?", sent) else 0.0
                lead_boost = 0.08 if idx == 0 else 0.0
                scored_sents.append((idx, overlap + num_boost + lead_boost, sent))

            top = sorted(scored_sents, key=lambda x: x[1], reverse=True)[:max_sentences_per_passage]
            top.sort(key=lambda x: x[0])
            snippet = " ... ".join(s for _, _, s in top)

        item = dict(p)
        item["compressed_content"] = snippet
        compressed.append(item)

    return compressed
