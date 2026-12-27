"""Score retrieval on the golden sets.  Run from backend/:

    python eval/run_retrieval_eval.py baseline                       # the L03 stores as they are
    python eval/run_retrieval_eval.py fixed-fix fixed                # collections named <name>__fixed (L04)
    python eval/run_retrieval_eval.py baseline-archived "" data/archive/L03_baseline   # stores in another folder

Add --bm25 (keyword search) or --hybrid (both lists merged) to change the method; the default is embedding search.
Add --rerank=minilm or --rerank=mxbai to take 30 candidates from that method and reorder them with a cross-encoder.
Reranked runs go to results_rerank.csv, which has extra columns.
Add --mmr=0.7 (embedding search only) to pick from 30 candidates with maximal marginal relevance; 1 is relevance only.
"""
import csv
import html
import sys
import time
from datetime import date
from pathlib import Path

import chromadb
import numpy as np
from chromadb.utils.embedding_functions import ONNXMiniLM_L6_V2

from golden import BACKEND, load_golden
sys.path.append(str(BACKEND))   # for embedding_config
from embedding_config import MINILM, load_question_model, prefixes
from metrics import hit_at_k, ndcg_at_k, percentile, recall_at_k, reciprocal_rank
from retrieval import Result, dense, hybrid
from retrieval.bm25 import BM25Index
from retrieval.mmr import mmr
from retrieval.rerank import rerank

CORPORA = {  # name: (chroma folder, collection, golden file)
    "movies": ("data/agentdesk_chroma", "movie_screenplays", "movies/golden.jsonl"),
    "aapl": ("data/corporateAAPL_chroma", "aapl_10k", "aapl/golden.jsonl"),
}
TOP = 10
RESULTS = BACKEND / "eval/results.csv"
# --exact: rank by comparing the question with every stored vector instead of using the approximate HNSW index,
# whose graph differs from one build to the next and can move a score by several questions. Latency is still
# measured on the index. Use it to compare chunking strategies.
EXACT = "--exact" in sys.argv
METHOD = "bm25" if "--bm25" in sys.argv else "hybrid" if "--hybrid" in sys.argv else "dense"
RERANKERS = {"minilm": "cross-encoder/ms-marco-MiniLM-L6-v2", "mxbai": "mixedbread-ai/mxbai-rerank-xsmall-v1"}
RERANK = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--rerank=")), None)
MMR = next((float(a.split("=", 1)[1]) for a in sys.argv if a.startswith("--mmr=")), None)


def clean(text: str) -> str:
    """Same treatment for passages and chunks: decode &#8217; etc. and remove all whitespace.

    Removing it (not just collapsing runs) makes a passage match whether the text has a space, a line
    break or nothing between two pieces, so the cleaning of the source cannot decide the score.
    """
    return "".join(html.unescape(text).split())


def distances(matrix: np.ndarray, vector: np.ndarray, metric: str) -> np.ndarray:
    """Chroma's three distances from one question to every chunk. Lower is closer."""
    if metric == "l2":
        return ((matrix - vector) ** 2).sum(axis=1)
    if metric == "cosine":
        return 1 - matrix @ vector / (np.linalg.norm(matrix, axis=1) * np.linalg.norm(vector))
    return 1 - matrix @ vector   # ip


def evaluate(corpus: str, config: str, strategy: str = "", root: str = "data") -> list[dict]:
    folder, name, golden_file = CORPORA[corpus]
    folder = str(Path(root) / Path(folder).name)
    if strategy:
        name = f"{name}__{strategy}"
    client = chromadb.PersistentClient(path=str(BACKEND / folder))
    if name not in [c.name for c in client.list_collections()]:   # some strategies exist for one corpus only
        print(f"skip {corpus}: no collection {name} in {folder}")
        return []
    collection = client.get_collection(name, embedding_function=None)
    # Questions use the model written on the collection. Unstamped stores (the L03 baseline) are MiniLM.
    model_name = (collection.metadata or {}).get("embedding_model", MINILM)
    metric = collection.configuration_json["hnsw"]["space"]
    query_prefix = prefixes(model_name)[0]
    # MiniLM is loaded once: DefaultEmbeddingFunction reloads it on every call, which would time model loading.
    embed = ONNXMiniLM_L6_V2() if model_name == MINILM else load_question_model(model_name)
    stored = collection.get(include=["documents", "metadatas"] + (["embeddings"] if EXACT else []))
    matrix = np.array(stored["embeddings"], dtype=np.float32) if EXACT else None
    chunks = {i: clean(d) for i, d in zip(stored["ids"], stored["documents"])}
    rows = [r for r in load_golden(BACKEND / "eval" / golden_file) if r["gold_answer_span"]]  # skip unanswerable

    keywords = BM25Index(stored["ids"], stored["documents"], stored["metadatas"]) if METHOD != "dense" else None
    depth = hybrid.DEPTH if METHOD == "hybrid" or RERANK or MMR is not None else TOP
    keep = hybrid.DEPTH if RERANK else TOP   # a reranker gets 30 candidates to reorder
    if MMR is not None:
        got = collection.get(include=["embeddings"])
        vectors = dict(zip(got["ids"], got["embeddings"]))
    collection.query(query_embeddings=embed(["warm-up"]), n_results=1)  # not timed: loads model and index
    if RERANK:
        import torch
        from sentence_transformers import CrossEncoder
        # float32 because mxbai is stored as float16, which can be slow on a CPU
        reranker = CrossEncoder(RERANKERS[RERANK], model_kwargs={"dtype": torch.float32})
        reranker.predict([("warm-up", "warm-up")])
    for row in rows:
        span = clean(row["gold_answer_span"])
        relevant = {i for i, text in chunks.items() if span in text}
        start = time.perf_counter()
        vector = embed([query_prefix + row["question"]]) if METHOD != "bm25" else None
        middle = time.perf_counter()
        near = dense.search(collection, vector, depth) if METHOD != "bm25" else []
        matched = keywords.search(row["question"], depth) if keywords else []
        results = hybrid.fuse(near, matched, n=keep) if METHOD == "hybrid" else near or matched
        end = time.perf_counter()
        if EXACT and METHOD != "bm25":   # same distance as the collection uses
            distance = distances(matrix, np.array(vector[0], dtype=np.float32), metric)
            near = [Result(stored["ids"][n], stored["documents"][n], stored["metadatas"][n].get("source", ""),
                           float(distance[n])) for n in np.argsort(distance, kind="stable")[:depth]]
            results = hybrid.fuse(near, matched, n=keep) if METHOD == "hybrid" else near
        picking = 0.0
        if MMR is not None:
            before = time.perf_counter()
            results = mmr(vector[0], vectors, near, n=TOP, lam=MMR)
            picking = time.perf_counter() - before
        if RERANK:
            row["in_candidates"] = int(any(r.id in relevant for r in results))
            before = time.perf_counter()
            results = rerank(reranker, row["question"], results, n=TOP)
            row["rerank_ms"] = (time.perf_counter() - before) * 1000
        found = [r.id for r in results]
        row["total"] = len(relevant)
        row["ranks"] = [rank for rank, i in enumerate(found, 1) if i in relevant]
        row["embed_ms"], row["search_ms"] = (middle - start) * 1000, (end - middle + picking) * 1000

    groups = {"all": rows, "dev": [r for r in rows if r["split"] == "dev"],
              "holdout": [r for r in rows if r["split"] == "holdout"]}
    if corpus == "movies":  # same passages asked with and without the film title
        paired = {r["paired_with"] for r in rows if r.get("paired_with")}
        groups["pair_with_title"] = [r for r in rows if r["id"] in paired]
        groups["pair_no_title"] = [r for r in rows if r.get("paired_with")]
    return [summarise(config, corpus, group, members) for group, members in groups.items()]


def summarise(config: str, corpus: str, group: str, rows: list[dict]) -> dict:
    scored = [r for r in rows if r["total"]]  # a passage no chunk holds is counted separately

    def mean(fn):  # rows with no holding chunk score 0
        return round(sum(fn(r) for r in scored) / len(rows), 3)

    out = {"date": date.today().isoformat(), "config": config, "corpus": corpus, "group": group,
           "questions": len(rows), "no_chunk": len(rows) - len(scored)}
    for k in (1, 3, 5, 10):
        out[f"hit@{k}"] = mean(lambda r: hit_at_k(r["ranks"], k))
    out["recall@3"] = mean(lambda r: recall_at_k(r["ranks"], r["total"], 3))
    out["mrr@10"] = mean(lambda r: reciprocal_rank(r["ranks"], TOP))
    out["ndcg@10"] = mean(lambda r: ndcg_at_k(r["ranks"], r["total"], TOP))
    for step in ("embed_ms", "search_ms"):
        for p in (50, 95):
            out[f"{step[:-3]}_p{p}_ms"] = round(percentile([r[step] for r in rows], p), 1)
    if RERANK:
        out["hit@30_candidates"] = mean(lambda r: r["in_candidates"])
        for p in (50, 95):
            out[f"rerank_p{p}_ms"] = round(percentile([r["rerank_ms"] for r in rows], p), 1)
    return out


if __name__ == "__main__":
    if MMR is not None and (METHOD != "dense" or RERANK):
        sys.exit("--mmr works with embedding search only")
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    config = args[0] if args else "baseline"
    strategy = args[1] if len(args) > 1 else ""
    root = args[2] if len(args) > 2 else "data"
    table = [line for corpus in CORPORA for line in evaluate(corpus, config, strategy, root)]
    if not table:
        sys.exit("nothing evaluated")
    path = RESULTS.with_name("results_rerank.csv") if RERANK else RESULTS
    new_file = not path.exists()
    with open(path, "a", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=table[0].keys())
        if new_file:
            writer.writeheader()
        writer.writerows(table)
    shown = [k for k in table[0] if k not in ("date", "config")]
    print(" | ".join(shown))
    for line in table:
        print(" | ".join(str(line[k]) for k in shown))
