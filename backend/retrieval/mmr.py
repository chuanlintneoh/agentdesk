"""Maximal marginal relevance: pick results one at a time, penalising closeness to those already picked."""
import numpy as np

from retrieval import Result


def mmr(query_vector, vectors: dict, candidates: list[Result], n: int, lam: float) -> list[Result]:
    """vectors: {chunk id: stored embedding}. lam = 1 is relevance only; lower gives more variety."""
    if not candidates:
        return []
    matrix = np.array([vectors[c.id] for c in candidates], dtype=np.float32)
    matrix /= np.linalg.norm(matrix, axis=1, keepdims=True)   # length 1, so a dot product is the cosine
    question = np.asarray(query_vector, dtype=np.float32)
    relevance = matrix @ (question / np.linalg.norm(question))
    closest = np.zeros(len(candidates))   # each candidate's highest similarity to any picked chunk
    picked, left = [], list(range(len(candidates)))
    while left and len(picked) < n:
        best = max(left, key=lambda i: lam * relevance[i] - (1 - lam) * closest[i])
        picked.append(best)
        left.remove(best)
        closest = np.maximum(closest, matrix @ matrix[best])   # compare with the new pick only
    return [candidates[i] for i in picked]
