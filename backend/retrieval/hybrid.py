"""Reciprocal Rank Fusion: merge ranked lists using only each chunk's position, not its score."""
from dataclasses import replace

from retrieval import Result

RRF_K = 60
DEPTH = 30   # how many results to take from each list before merging


def fuse(*rankings: list[Result], n: int, k: int = RRF_K) -> list[Result]:
    scores, chunks = {}, {}
    for ranking in rankings:
        for rank, result in enumerate(ranking, 1):
            scores[result.id] = scores.get(result.id, 0) + 1 / (k + rank)
            chunks[result.id] = result
    best = sorted(scores, key=scores.get, reverse=True)[:n]   # ties: the earlier list wins
    return [replace(chunks[i], score=scores[i]) for i in best]
