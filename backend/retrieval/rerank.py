"""Reranking: a cross-encoder reads each (question, chunk) pair and gives it a new score."""
from dataclasses import replace
from functools import lru_cache

from retrieval import Result


@lru_cache(maxsize=None)
def load_reranker(name: str):
    """Loaded once per model. float32 because mxbai is stored as float16, which can be slow on a CPU."""
    import torch
    from sentence_transformers import CrossEncoder
    return CrossEncoder(name, model_kwargs={"dtype": torch.float32})


def rerank(model, question: str, candidates: list[Result], n: int) -> list[Result]:
    if not candidates:   # BM25 returns nothing when no chunk shares a word with the question
        return []
    scores = model.predict([(question, c.text) for c in candidates])
    ranked = sorted(zip(scores, candidates), key=lambda pair: pair[0], reverse=True)[:n]
    return [replace(c, score=float(s)) for s, c in ranked]
