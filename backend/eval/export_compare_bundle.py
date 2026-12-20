"""Pack what the Colab model comparison needs into data/compare_bundle.zip.  Run from backend/.

The zip holds chunk texts and golden passages (script text), so it lives under data/ and is never committed.
"""
import json
import zipfile

import chromadb

from run_retrieval_eval import BACKEND, CORPORA, load_golden

CHOSEN = {"movies": "fixed_title_cap", "aapl": "recursive_cap"}   # same as compare_models.py
FILES = ["embedding_config.py", "eval/metrics.py", "eval/golden.py", "eval/run_retrieval_eval.py",
         "eval/compare_colab.py"]

bundle = {}
for corpus, variant in CHOSEN.items():
    folder, base, golden_file = CORPORA[corpus]
    collection = chromadb.PersistentClient(path=str(BACKEND / folder)).get_collection(
        f"{base}__{variant}", embedding_function=None)
    rows = [r for r in load_golden(BACKEND / "eval" / golden_file) if r["gold_answer_span"]]
    bundle[corpus] = {"texts": collection.get(include=["documents"])["documents"], "rows": rows}
    print(f"{corpus}: {len(bundle[corpus]['texts'])} chunks, {len(rows)} questions")

with zipfile.ZipFile(BACKEND / "data/compare_bundle.zip", "w", zipfile.ZIP_DEFLATED) as z:
    for name in FILES:
        z.write(BACKEND / name, name)
    z.writestr("bundle.json", json.dumps(bundle))
