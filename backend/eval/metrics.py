"""Retrieval metrics for one question.

ranks: positions (1 = first) of the returned chunks that are relevant, e.g. [2, 4].
total: how many relevant chunks exist in the collection.
"""
from math import ceil, log2


def hit_at_k(ranks: list[int], k: int) -> int:
    return int(any(r <= k for r in ranks))


def recall_at_k(ranks: list[int], total: int, k: int) -> float:
    return sum(r <= k for r in ranks) / total


def reciprocal_rank(ranks: list[int], k: int = 10) -> float:
    inside = [r for r in ranks if r <= k]
    return 1 / min(inside) if inside else 0.0


def ndcg_at_k(ranks: list[int], total: int, k: int = 10) -> float:
    dcg = sum(1 / log2(r + 1) for r in ranks if r <= k)
    best = sum(1 / log2(r + 1) for r in range(1, min(total, k) + 1))
    return dcg / best


def percentile(values: list[float], p: int) -> float:
    """Nearest-rank: the smallest value that at least p% of the values are at or below."""
    ordered = sorted(values)
    return ordered[ceil(p * len(ordered) / 100) - 1]
