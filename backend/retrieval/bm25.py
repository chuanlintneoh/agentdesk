"""Keyword search: BM25 over the same chunks, held in memory."""
import re

import numpy as np
from rank_bm25 import BM25Okapi

from retrieval import Result


def tokenize(text: str) -> list[str]:
    """Lowercase words and numbers. No stemming: "sale" does not match "sales"."""
    return re.findall(r"\w+", text.lower())


class BM25Index:
    def __init__(self, ids: list[str], texts: list[str], metadatas: list[dict]):
        self.ids, self.texts, self.metadatas = ids, texts, metadatas
        self.index = BM25Okapi([tokenize(t) for t in texts])   # library defaults: k1=1.5, b=0.75

    def search(self, question: str, n: int) -> list[Result]:
        scores = self.index.get_scores(tokenize(question))
        best = np.argsort(-scores, kind="stable")[:n]
        return [Result(self.ids[i], self.texts[i], self.metadatas[i].get("source", ""), float(scores[i]))
                for i in best if scores[i] > 0]   # a chunk with no question word is not a match
