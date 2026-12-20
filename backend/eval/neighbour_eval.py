"""Neighbour expansion: search small, return more.  Run from backend/:  python eval/neighbour_eval.py

For each of the top 3 chunks, also return the chunk before and after it (same document). Searching is
unchanged; only the text handed to the LLM grows. The fair rival is therefore plain retrieval of 9 chunks.
"""
import chromadb
import numpy as np
from chromadb.utils.embedding_functions import DefaultEmbeddingFunction, ONNXMiniLM_L6_V2

from golden import BACKEND, load_golden
from run_retrieval_eval import CORPORA, clean

CHOSEN = {"movies": "tokens", "aapl": "fixed_cap"}


def join(left: str, right: str) -> str:
    """Glue two consecutive chunks, keeping their overlapping text once."""
    for size in range(min(len(left), len(right)), 19, -1):
        if left.endswith(right[:size]):
            return left + right[size:]
    return left + right


def window(chunk_id: str, chunks: dict[str, str]) -> str:
    """The chunk with the one before and after it. Ids look like '<document>_chunk_<number>'."""
    document, number = chunk_id.rsplit("_chunk_", 1)
    text = ""
    for n in (int(number) - 1, int(number), int(number) + 1):
        neighbour = chunks.get(f"{document}_chunk_{n}")  # None past either end of the document
        if neighbour:
            text = join(text, neighbour) if text else neighbour
    return text


if __name__ == "__main__":
    embed = ONNXMiniLM_L6_V2()
    for corpus, strategy in CHOSEN.items():
        folder, name, golden_file = CORPORA[corpus]
        collection = chromadb.PersistentClient(path=str(BACKEND / folder)).get_collection(
            f"{name}__{strategy}", embedding_function=DefaultEmbeddingFunction())
        stored = collection.get(include=["documents", "embeddings"])
        ids, matrix = stored["ids"], np.array(stored["embeddings"], dtype=np.float32)
        chunks = {i: clean(d) for i, d in zip(ids, stored["documents"])}
        rows = [r for r in load_golden(BACKEND / "eval" / golden_file) if r["gold_answer_span"]]

        results = []
        for row in rows:
            span = clean(row["gold_answer_span"])
            vector = np.array(embed([row["question"]])[0], dtype=np.float32)
            found = [ids[n] for n in np.argsort(((matrix - vector) ** 2).sum(axis=1), kind="stable")[:9]]
            expanded = [window(i, chunks) for i in found[:3]]
            results.append({
                "split": row["split"],
                "top 3": (any(span in chunks[i] for i in found[:3]), sum(len(chunks[i]) for i in found[:3])),
                "top 3 + neighbours": (any(span in t for t in expanded), sum(map(len, expanded))),
                "top 9": (any(span in chunks[i] for i in found), sum(len(chunks[i]) for i in found)),
            })

        print(f"{corpus} ({strategy}), {len(rows)} questions")
        for method in ("top 3", "top 3 + neighbours", "top 9"):
            dev = [r[method][0] for r in results if r["split"] == "dev"]
            every = [r[method][0] for r in results]
            size = np.mean([r[method][1] for r in results])
            print(f"  {method:20} dev {sum(dev)}/{len(dev)}  all {sum(every)}/{len(every)}  "
                  f"avg {size:.0f} non-space chars sent")
