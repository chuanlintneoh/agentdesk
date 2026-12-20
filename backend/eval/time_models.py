"""Time each model on this machine with 100 movie chunks (L05).  Run from backend/, one model per run:

    python eval/time_models.py Snowflake/snowflake-arctic-embed-s

Scores come from compare_models.py; this only measures speed. The 100 chunks are spread evenly over the chosen
collection, encoded on the CPU in batches of 32 as in the full run.
"""
import sys
import time

import chromadb
from sentence_transformers import SentenceTransformer

from run_retrieval_eval import BACKEND, CORPORA, load_golden, percentile
from embedding_config import prefixes

name = sys.argv[1]
folder, base, golden_file = CORPORA["movies"]
collection = chromadb.PersistentClient(path=str(BACKEND / folder)).get_collection(
    f"{base}__fixed_title_cap", embedding_function=None)
texts = sorted(collection.get(include=["documents"])["documents"])
sample = texts[::len(texts) // 100][:100]
questions = [r["question"] for r in load_golden(BACKEND / "eval" / golden_file)][:20]

start = time.perf_counter()
model = SentenceTransformer(name, device="cpu")
load_s = time.perf_counter() - start
query_prefix, passage_prefix = prefixes(name)
model.encode([passage_prefix + t for t in sample[:8]])          # warm-up, not timed

start = time.perf_counter()
model.encode([passage_prefix + t for t in sample], batch_size=32)
ms_per_chunk = (time.perf_counter() - start) * 1000 / len(sample)
question_ms = []
for q in questions:
    start = time.perf_counter()
    model.encode([query_prefix + q])
    question_ms.append((time.perf_counter() - start) * 1000)
print(f"{name}: load {load_s:.1f} s, {ms_per_chunk:.1f} ms/chunk ({len(sample)} chunks), "
      f"question p50 {percentile(question_ms, 50):.1f} ms")
