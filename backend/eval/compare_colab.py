"""compare_models.py for Colab: reads bundle.json instead of the local stores and uses the GPU if there is one.

    python eval/compare_colab.py <model>

Scores are comparable with the local run. Speeds are Colab's, not the laptop's.
"""
import json
import sys
import time

import numpy as np
import torch
from sentence_transformers import SentenceTransformer

from run_retrieval_eval import BACKEND, TOP, clean, distances, summarise
from embedding_config import prefixes

name = sys.argv[1]
device = "cuda" if torch.cuda.is_available() else "cpu"
start = time.perf_counter()
model = SentenceTransformer(name, device=device)
load_s = time.perf_counter() - start
model_mb = sum(p.numel() * p.element_size() for p in model.parameters()) / 1e6
query_prefix, passage_prefix = prefixes(name)
hardware = torch.cuda.get_device_name(0) if device == "cuda" else "CPU"
print(f"{name} on Colab {hardware}: load {load_s:.1f} s (with download), weights in memory {model_mb:.0f} MB", flush=True)

for corpus, data in json.loads((BACKEND / "bundle.json").read_text(encoding="utf-8")).items():
    texts, rows = data["texts"], data["rows"]
    start = time.perf_counter()
    matrix = model.encode([passage_prefix + t for t in texts], batch_size=32)
    ms_per_chunk = (time.perf_counter() - start) * 1000 / len(texts)
    print(f"{corpus}: {len(texts)} chunks, {ms_per_chunk:.1f} ms/chunk, dim {matrix.shape[1]}, "
          f"vectors {matrix.nbytes / 1e6:.1f} MB", flush=True)

    cleaned = [clean(t) for t in texts]
    vectors = []
    for row in rows:
        start = time.perf_counter()
        vectors.append(model.encode([query_prefix + row["question"]])[0])
        row["embed_ms"], row["search_ms"] = (time.perf_counter() - start) * 1000, 0.0
    for metric in ("l2", "cosine"):
        for row, vector in zip(rows, vectors):
            relevant = {i for i, t in enumerate(cleaned) if clean(row["gold_answer_span"]) in t}
            found = np.argsort(distances(matrix, vector, metric), kind="stable")[:TOP]
            row["total"] = len(relevant)
            row["ranks"] = [rank for rank, i in enumerate(found, 1) if i in relevant]
        for group in ("all", "dev", "holdout"):
            line = summarise(name, corpus, group, [r for r in rows if group == "all" or r["split"] == group])
            print(f"  {metric:6} {group:7} hit@3 {line['hit@3']:.3f}  mrr {line['mrr@10']:.3f}  "
                  f"ndcg {line['ndcg@10']:.3f}  question ms {line['embed_p50_ms']}", flush=True)
