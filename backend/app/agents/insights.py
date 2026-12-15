from __future__ import annotations

import json
import re
from typing import Any, Dict, List

from sqlalchemy.orm import Session

from app.database.models import Chunk, Paper
from app.generation.llm_client import generate_completion, get_runtime_llm_config


ALGO_PATTERNS = [
    r"\b(?:CNN|Convolutional Neural Network|ResNet-?\d+|VGG-?\d+|EfficientNet-?[B\d]*|MobileNet(?:V\d)?|"
    r"DenseNet-?\d+|InceptionV\d|Vision Transformer|ViT|Swin Transformer|YOLOv?\d+|Random Forest|SVM|"
    r"Support Vector Machine|XGBoost|LightGBM|KNN|Transfer Learning|Attention Mechanism|U-Net|GAN)\b"
]
DATASET_PATTERNS = [
    r"\b(?:PlantVillage|PlantDoc|New Plant Diseases Dataset|Cassava Leaf|Rice Leaf|Corn Leaf|"
    r"Apple Leaf|Tomato Leaf|ImageNet|COCO|FGVC\d+|FieldPlant|DiaMOS|RoCoLe|"
    r"[A-Z][a-zA-Z0-9\-]+ (?:dataset|corpus|benchmark))\b"
]
METRIC_PATTERNS = [
    r"\b(?:accuracy|precision|recall|F1[- ]?score|AUC|ROC-AUC|mAP|IoU|Dice|MSE|RMSE|MAE|loss|latency|FPS)\b"
]


def _extract_matches(text: str, patterns: List[str]) -> List[str]:
    found: List[str] = []
    for pat in patterns:
        for m in re.findall(pat, text, re.IGNORECASE):
            cleaned = re.sub(r"\s+", " ", m).strip()
            if cleaned.lower() not in {f.lower() for f in found}:
                found.append(cleaned)
    return found[:8]


def _sentences_matching(chunks: List[Chunk], keywords: List[str], section_hints: List[str], limit: int = 3) -> List[Dict[str, Any]]:
    hits: List[Dict[str, Any]] = []
    for c in chunks:
        sec_low = (c.section_heading or "").lower()
        sec_bonus = 2 if any(h in sec_low for h in section_hints) else 0
        sents = re.split(r"(?<=[.!?])\s+", c.content)
        for s in sents:
            s_clean = s.strip()
            if len(s_clean) < 30:
                continue
            s_low = s_clean.lower()
            score = sec_bonus + sum(1 for kw in keywords if kw in s_low)
            if score >= 2 or (sec_bonus > 0 and len(s_clean) > 45):
                hits.append(
                    {
                        "text": s_clean,
                        "page_number": c.page_number,
                        "section_heading": c.section_heading,
                        "score": score,
                    }
                )
    hits.sort(key=lambda x: x["score"], reverse=True)
    seen = set()
    unique: List[Dict[str, Any]] = []
    for h in hits:
        key = h["text"][:80].lower()
        if key not in seen:
            seen.add(key)
            unique.append(h)
        if len(unique) >= limit:
            break
    return unique


async def extract_paper_insights(db: Session, paper: Paper, force: bool = False) -> Dict[str, Any]:
    if paper.insights_json and not force:
        return paper.insights_json

    chunks = (
        db.query(Chunk)
        .filter(Chunk.paper_id == paper.id)
        .order_by(Chunk.chunk_index.asc())
        .all()
    )
    full_text = "\n".join(f"[p.{c.page_number} | {c.section_heading}] {c.content}" for c in chunks)

    # Heuristic baseline extraction (always reliable and fast)
    algos = _extract_matches(full_text, ALGO_PATTERNS)
    datasets = _extract_matches(full_text, DATASET_PATTERNS)
    metrics = _extract_matches(full_text, METRIC_PATTERNS)

    obj_hits = _sentences_matching(chunks, ["propose", "aim", "objective", "investigate", "present", "introduce"], ["abstract", "intro"])
    finding_hits = _sentences_matching(chunks, ["achieve", "accuracy", "outperform", "f1", "result", "%", "demonstrate"], ["result", "experiment", "abstract", "conclu"])
    lim_hits = _sentences_matching(chunks, ["limitation", "challenge", "drawback", "struggle", "drop", "overfit", "controlled", "small", "cost"], ["limit", "discuss", "conclu"])
    future_hits = _sentences_matching(chunks, ["future", "further", "extend", "real-world", "edge", "mobile", "deploy"], ["future", "conclu", "discuss"])

    # Numeric metric summary
    perf_matches = re.findall(r"(?:\d{2,3}(?:\.\d+)?%|\b0\.\d{2,4}\b)", full_text)
    reported_results = (
        "; ".join(h["text"] for h in finding_hits[:2])
        if finding_hits
        else ("Metrics observed: " + ", ".join(perf_matches[:4]) if perf_matches else "Not reported")
    )

    insights: Dict[str, Any] = {
        "paper_id": paper.id,
        "title": paper.title,
        "year": paper.year,
        "objectives": [h["text"] for h in obj_hits] or ([paper.abstract[:350]] if paper.abstract else ["Not reported"]),
        "algorithms": algos or ["Not reported"],
        "datasets": datasets or ["Not reported"],
        "evaluation_metrics": metrics or ["Not reported"],
        "reported_results": reported_results,
        "key_findings": [h["text"] for h in finding_hits] or ["Not reported"],
        "limitations": [h["text"] for h in lim_hits] or ["Not reported"],
        "future_scope": [h["text"] for h in future_hits] or ["Not reported"],
        "evidence": {
            "objectives": obj_hits,
            "findings": finding_hits,
            "limitations": lim_hits,
            "future_scope": future_hits,
        },
    }

    # Enhance with LLM if an external API key/provider is configured
    cfg = get_runtime_llm_config(db)
    has_external_llm = (
        (cfg["provider"] == "gemini" and bool(cfg["gemini_api_key"]))
        or (cfg["provider"] == "openai" and bool(cfg["openai_api_key"]))
        or cfg["provider"] == "ollama"
    )
    if has_external_llm and full_text:
        prompt = (
            "Extract structured JSON from this research paper text. Use 'Not reported' if absent.\n"
            "Keys: objectives (list[str]), algorithms (list[str]), datasets (list[str]), "
            "evaluation_metrics (list[str]), reported_results (str), key_findings (list[str]), "
            "limitations (list[str]), future_scope (list[str]).\n\n"
            f"Paper Title: {paper.title}\n\n{full_text[:9000]}"
        )
        raw, _ = await generate_completion(
            system_prompt="Return valid JSON only without markdown fences.",
            user_prompt=prompt,
            db=db,
            temperature=0.1,
        )
        try:
            cleaned_json = re.sub(r"^```(?:json)?|```$", "", raw.strip(), flags=re.MULTILINE).strip()
            parsed = json.loads(cleaned_json)
            if isinstance(parsed, dict):
                for k in ["objectives", "algorithms", "datasets", "evaluation_metrics", "reported_results", "key_findings", "limitations", "future_scope"]:
                    if k in parsed and parsed[k]:
                        insights[k] = parsed[k]
        except Exception:
            pass

    paper.insights_json = insights
    db.add(paper)
    db.commit()
    db.refresh(paper)
    return insights
