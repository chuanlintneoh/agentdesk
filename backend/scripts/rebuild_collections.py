"""Build one Chroma collection per chunking strategy (L04). Never touches existing collections.

Movies:  python scripts/rebuild_collections.py movies --source <dir of .txt scripts> --manifest <file> --out data/agentdesk_chroma
Apple:   python scripts/rebuild_collections.py aapl --source <full-submission.txt> --out data/corporateAAPL_chroma

Collections are named <base>__<variant>, e.g. movie_screenplays__recursive. --model picks the embedding model
(default: the app's, see embedding_config.py). With --require-gpu it runs on CUDA and the script stops if it cannot.
"""
import argparse
import os
import shutil
import sys
import time

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import chromadb
from chromadb.utils.embedding_functions import (
    DefaultEmbeddingFunction, ONNXMiniLM_L6_V2, SentenceTransformerEmbeddingFunction)

from embedding_config import MINILM, MODEL_NAME, prefixes
from scripts.chunking import STRATEGIES, _tokenizer
from scripts.cleaning import clean_html, title_from_source

# variant name -> (chunking strategy, put the title in front of the chunk text, cap in model tokens)
# MiniLM reads 256 tokens, 2 of them special. "fixed" stays uncapped as the "before" reference.
MAX_TOKENS = 220
MOVIE_VARIANTS = {
    "fixed": ("fixed", False, None),
    "tokens": ("tokens", False, None),              # already windows of 220 tokens
    "fixed_cap": ("fixed", False, MAX_TOKENS),
    "recursive_cap": ("recursive", False, MAX_TOKENS),
    "scenes_cap": ("scenes", False, MAX_TOKENS),
    "scenes_carry_cap": ("scenes_carry", False, MAX_TOKENS),
    "fixed_title_cap": ("fixed", True, MAX_TOKENS),
}
AAPL_VARIANTS = {
    "fixed": ("fixed", False, None),
    "tokens": ("tokens", False, None),
    "fixed_cap": ("fixed", False, MAX_TOKENS),
    "recursive_cap": ("recursive", False, MAX_TOKENS),
    "sections_cap": ("sections", False, MAX_TOKENS),
}
AAPL_CHARS = 500_000          # same limit as the baseline: the first 500,000 characters


def load_movies(source_dir: str, manifest: str | None, limit: int | None) -> list[dict]:
    names = [n.strip() for n in open(manifest, encoding="utf-8")] if manifest else sorted(os.listdir(source_dir))
    names = [n for n in names if n.endswith(".txt")][:limit]
    docs = []
    for name in names:
        with open(os.path.join(source_dir, name), encoding="utf-8", errors="ignore") as f:
            text = f.read()
        docs.append({"id": f"movie_script_{name[:-4]}", "text": text,
                     "meta": {"source": name, "movie_id": name[:-4], "title": title_from_source(name), "type": "screenplay"}})
    return docs


def load_aapl(path: str, ticker: str = "AAPL") -> list[dict]:
    with open(path, encoding="utf-8", errors="ignore") as f:
        text = clean_html(f.read())[:AAPL_CHARS]
    title = "Apple Inc. annual report (10-K)" if ticker == "AAPL" else f"{ticker} annual report (10-K)"
    return [{"id": f"corp_{ticker.lower()}_10k_latest", "text": text,
             "meta": {"source": f"{ticker.lower()}_10k_latest.txt", "ticker": ticker, "title": title, "type": "10-K"}}]


def onnx_model(require_gpu: bool) -> ONNXMiniLM_L6_V2:
    """One loaded copy of the baseline's ONNX model, on the GPU if required."""
    if not require_gpu:
        return ONNXMiniLM_L6_V2()
    import onnxruntime as ort
    if hasattr(ort, "preload_dlls"):
        ort.preload_dlls()          # load the CUDA libraries installed as Python packages
    if "CUDAExecutionProvider" not in ort.get_available_providers():
        sys.exit("STOP: CUDAExecutionProvider is not available (check the GPU runtime and onnxruntime-gpu)")
    model = ONNXMiniLM_L6_V2(preferred_providers=["CUDAExecutionProvider", "CPUExecutionProvider"])
    model(["warm-up"])              # downloads the model if needed and creates the session
    if model.model.get_providers()[0] != "CUDAExecutionProvider":   # CUDA listed but failed to load
        sys.exit(f"STOP: the session fell back to {model.model.get_providers()}")
    return model


def load_model(model_name: str, require_gpu: bool):
    """The embedding function for --model: the baseline's ONNX MiniLM, or any sentence-transformers model."""
    if model_name == MINILM:
        return onnx_model(require_gpu)
    return SentenceTransformerEmbeddingFunction(model_name=model_name, device="cuda" if require_gpu else "cpu")


def build(docs: list[dict], base: str, variants: dict, out: str, only: list[str] | None, backup: str | None, model,
          model_name: str = MODEL_NAME, metric: str = "l2") -> None:
    client = chromadb.PersistentClient(path=out)
    # the embedding function Chroma remembers for the collection
    embed = DefaultEmbeddingFunction() if model_name == MINILM else model
    known = {}   # chunk text -> vector from any collection already in the store, so only new text is embedded
    for existing in client.list_collections():
        other = client.get_collection(existing.name)
        if (other.metadata or {}).get("embedding_model") != model_name:
            continue                                   # never reuse another model's vectors
        stored = other.get(include=["documents", "embeddings"])
        known.update(zip(stored["documents"], stored["embeddings"]))
    for variant, (strategy, with_title, cap) in variants.items():
        if only and variant not in only:
            continue
        name = f"{base}__{variant}"
        ids, texts, metas = [], [], []
        for doc in docs:
            title = f"{doc['meta']['title']}\n\n" if with_title else ""
            options = {}
            if cap:   # the title takes its share of the cap
                options["max_tokens"] = cap - len(_tokenizer().encode(title, add_special_tokens=False).ids)
            for c in STRATEGIES[strategy](doc["text"], **options):
                ids.append(f"{doc['id']}_chunk_{c.index}")
                texts.append(title + c.text)
                meta = {**doc["meta"], "chunk_idx": c.index, "start": c.start, "end": c.end, "strategy": variant}
                if c.heading:
                    meta["heading"] = c.heading
                metas.append(meta)
        if cap or strategy == "tokens":
            over = sum(len(e.ids) > 256 for e in _tokenizer().encode_batch(texts))   # with the 2 special tokens
            print(f"{name}: {over} of {len(texts)} chunks over 256 tokens", flush=True)
            if over:
                sys.exit(f"STOP: {name} would be truncated")
        if name in [c.name for c in client.list_collections()]:
            old = client.get_collection(name)
            built = ((old.metadata or {}).get("embedding_model"), old.configuration_json["hnsw"]["space"])
            if built != (model_name, metric):
                sys.exit(f"STOP: {name} exists with model and metric {built}, not {(model_name, metric)}. "
                         "Use another --out folder.")
            count = old.count()
            if count == len(ids):
                print(f"skip {name}: complete ({count} chunks)")
                continue
            print(f"rebuild {name}: only {count} of {len(ids)} chunks")   # an interrupted run
            client.delete_collection(name)
        collection = client.create_collection(
            name, embedding_function=embed, configuration={"hnsw": {"space": metric, "ef_search": 200}},   # L06: default 100 found 94% of exact top 3, 200 found 99%
            metadata={"embedding_model": model_name})
        t0 = time.time()
        for i in range(0, len(ids), 500):
            batch = texts[i:i + 500]
            new = list(dict.fromkeys(t for t in batch if t not in known))
            if new:
                passage_prefix = prefixes(model_name)[1]      # embedded with the chunk, not stored in it
                known.update(zip(new, model([passage_prefix + t for t in new])))
            collection.upsert(ids=ids[i:i + 500], documents=batch, metadatas=metas[i:i + 500],
                              embeddings=[known[t] for t in batch])
        print(f"{name}: {len(ids)} chunks in {time.time() - t0:.0f} s", flush=True)
        if backup:   # copy the whole store after each collection, so a lost runtime costs one collection at most
            shutil.make_archive(os.path.join(backup, os.path.basename(os.path.normpath(out))), "zip", out)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("corpus", choices=["movies", "aapl"])
    ap.add_argument("--source", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--manifest")
    ap.add_argument("--limit", type=int, help="use only the first N scripts (testing)")
    ap.add_argument("--only", nargs="*", help="build only these variants")
    ap.add_argument("--backup", help="folder that receives a zip of the store after each collection")
    ap.add_argument("--require-gpu", action="store_true", help="embed on CUDA, stop if it is not available")
    ap.add_argument("--model", default=MODEL_NAME, help="embedding model name")
    ap.add_argument("--metric", default="l2", choices=["l2", "cosine", "ip"])
    a = ap.parse_args()
    model = load_model(a.model, a.require_gpu)
    options = {"model_name": a.model, "metric": a.metric}
    if a.corpus == "movies":
        build(load_movies(a.source, a.manifest, a.limit), "movie_screenplays", MOVIE_VARIANTS, a.out, a.only, a.backup, model, **options)
    else:
        build(load_aapl(a.source), "aapl_10k", AAPL_VARIANTS, a.out, a.only, a.backup, model, **options)
