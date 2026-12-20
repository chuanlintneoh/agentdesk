"""Compare embedding models and metrics on the same chunks (L05).  Run from backend/, one model per run:

    python eval/compare_models.py Snowflake/snowflake-arctic-embed-s

The chunk texts are read from the chosen collections, so only the model and the metric change. Ranking is exact
(every chunk is compared), and nothing is written to the stores. Each model runs through sentence-transformers on
the CPU, so the speeds are comparable with each other.
"""
import sys
import time

import chromadb
import numpy as np
from sentence_transformers import SentenceTransformer

from run_retrieval_eval import BACKEND, CORPORA, TOP, clean, distances, load_golden, summarise
from embedding_config import prefixes

CHOSEN = {"movies": "fixed_title_cap", "aapl": "recursive_cap"}   # L04 picks
METRICS = ("l2", "cosine")

name = sys.argv[1]
start = time.perf_counter()
model = SentenceTransformer(name, device="cpu")
load_s = time.perf_counter() - start
model_mb = sum(p.numel() * p.element_size() for p in model.parameters()) / 1e6
query_prefix, passage_prefix = prefixes(name)
print(f"{name}: load {load_s:.1f} s, weights in memory {model_mb:.0f} MB", flush=True)

for corpus, variant in CHOSEN.items():
    folder, base, golden_file = CORPORA[corpus]
    collection = chromadb.PersistentClient(path=str(BACKEND / folder)).get_collection(
        f"{base}__{variant}", embedding_function=None)
    texts = collection.get(include=["documents"])["documents"]
    start = time.perf_counter()
    matrix = model.encode([passage_prefix + t for t in texts], batch_size=32)
    ms_per_chunk = (time.perf_counter() - start) * 1000 / len(texts)
    print(f"{corpus}: {len(texts)} chunks, {ms_per_chunk:.1f} ms/chunk, dim {matrix.shape[1]}, "
          f"vectors {matrix.nbytes / 1e6:.1f} MB", flush=True)

    rows = [r for r in load_golden(BACKEND / "eval" / golden_file) if r["gold_answer_span"]]
    cleaned = [clean(t) for t in texts]
    vectors = []
    for row in rows:
        start = time.perf_counter()
        vectors.append(model.encode([query_prefix + row["question"]])[0])
        row["embed_ms"], row["search_ms"] = (time.perf_counter() - start) * 1000, 0.0
    for metric in METRICS:
        for row, vector in zip(rows, vectors):
            relevant = {i for i, t in enumerate(cleaned) if clean(row["gold_answer_span"]) in t}
            found = np.argsort(distances(matrix, vector, metric), kind="stable")[:TOP]
            row["total"] = len(relevant)
            row["ranks"] = [rank for rank, i in enumerate(found, 1) if i in relevant]
        for group in ("all", "dev", "holdout"):
            line = summarise(name, corpus, group, [r for r in rows if group == "all" or r["split"] == group])
            print(f"  {metric:6} {group:7} hit@3 {line['hit@3']:.3f}  mrr {line['mrr@10']:.3f}  "
                  f"ndcg {line['ndcg@10']:.3f}  question ms {line['embed_p50_ms']}", flush=True)
