from __future__ import annotations

import re
from typing import List, Dict, Any


PRONOUN_FOLLOWUP_RE = re.compile(
    r"\b(it|its|they|them|their|these|those|this paper|that paper|that model|these algorithms|such methods)\b",
    re.IGNORECASE,
)


def classify_query_intent(query: str) -> str:
    q = query.lower()
    if any(w in q for w in ["compare", "difference", "versus", "vs", "better than", "contrast"]):
        return "comparison"
    if any(w in q for w in ["gap", "limitation", "future", "underexplored", "weakness", "drawback", "open problem"]):
        return "research_gap"
    if any(w in q for w in ["explain simply", "beginner", "simple terms", "eli5", "intuition"]):
        return "explain_simply"
    if any(w in q for w in ["summarize", "summary", "overview", "key findings", "main takeaway"]):
        return "summarization"
    if any(w in q for w in ["which paper", "largest dataset", "across all", "both", "and what"]):
        return "multi_hop"
    return "research_qa"


def rewrite_query(
    query: str,
    chat_history: List[Dict[str, str]] | None = None,
) -> Dict[str, Any]:
    """
    Conversational query rewriting & academic term normalization.
    Resolves follow-up pronouns from recent turns and enriches retrieval terms.
    """
    cleaned = re.sub(r"\s+", " ", query).strip()
    intent = classify_query_intent(cleaned)
    rewritten = cleaned
    was_rewritten = False

    if chat_history:
        # Grab last user message and last assistant snippet for coreference grounding
        recent_user = [m["content"] for m in chat_history if m.get("role") == "user"][-2:]
        recent_assistant = [m["content"] for m in chat_history if m.get("role") == "assistant"][-1:]

        if PRONOUN_FOLLOWUP_RE.search(cleaned) or len(cleaned.split()) <= 6:
            context_terms: List[str] = []
            if recent_user:
                context_terms.append(recent_user[-1])
            if recent_assistant:
                # Extract capitalized/technical nouns from previous answer
                tech_terms = re.findall(
                    r"\b(?:CNN|ResNet-?\d+|VGG-?\d+|EfficientNet|ViT|Vision Transformer|Random Forest|SVM|YOLO|"
                    r"PlantVillage|Transfer Learning|F1-score|accuracy|precision|recall|leaf|disease|dataset)\b",
                    recent_assistant[-1],
                    re.IGNORECASE,
                )
                if tech_terms:
                    unique_terms = list(dict.fromkeys(tech_terms))[:6]
                    context_terms.append(" ".join(unique_terms))
            if context_terms:
                rewritten = f"{cleaned} (Context: {' ; '.join(context_terms)})"
                was_rewritten = True

    # Lightweight academic synonym expansion for retrieval recall
    expansions: List[str] = []
    q_low = rewritten.lower()
    if "limitation" in q_low or "gap" in q_low:
        expansions.append("challenges drawbacks future work generalization")
    if "dataset" in q_low:
        expansions.append("samples images benchmark training set")
    if "cnn" in q_low:
        expansions.append("convolutional neural network deep learning")

    retrieval_query = f"{rewritten} {' '.join(expansions)}".strip() if expansions else rewritten

    return {
        "original_query": cleaned,
        "rewritten_query": rewritten,
        "retrieval_query": retrieval_query,
        "was_rewritten": was_rewritten,
        "intent": intent,
    }
