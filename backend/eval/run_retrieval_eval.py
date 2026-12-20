"""Score retrieval on the golden sets.  Run from backend/:

    python eval/run_retrieval_eval.py baseline                       # the L03 stores as they are
    python eval/run_retrieval_eval.py fixed-fix fixed                # collections named <name>__fixed (L04)
    python eval/run_retrieval_eval.py baseline-archived "" data/archive/L03_baseline   # stores in another folder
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
    stored = collection.get(include=["documents", "embeddings"] if EXACT else ["documents"])
    matrix = np.array(stored["embeddings"], dtype=np.float32) if EXACT else None
    chunks = {i: clean(d) for i, d in zip(stored["ids"], stored["documents"])}
    rows = [r for r in load_golden(BACKEND / "eval" / golden_file) if r["gold_answer_span"]]  # skip unanswerable

    collection.query(query_embeddings=embed(["warm-up"]), n_results=1)  # not timed: loads model and index
    for row in rows:
        span = clean(row["gold_answer_span"])
        relevant = {i for i, text in chunks.items() if span in text}
        start = time.perf_counter()
        vector = embed([query_prefix + row["question"]])
        middle = time.perf_counter()
        found = collection.query(query_embeddings=vector, n_results=TOP)["ids"][0]
        end = time.perf_counter()
        if EXACT:   # same distance as the collection uses
            distance = distances(matrix, np.array(vector[0], dtype=np.float32), metric)
            found = [stored["ids"][n] for n in np.argsort(distance, kind="stable")[:TOP]]
        row["total"] = len(relevant)
        row["ranks"] = [rank for rank, i in enumerate(found, 1) if i in relevant]
        row["embed_ms"], row["search_ms"] = (middle - start) * 1000, (end - middle) * 1000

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
    return out


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a != "--exact"]
    config = args[0] if args else "baseline"
    strategy = args[1] if len(args) > 1 else ""
    root = args[2] if len(args) > 2 else "data"
    table = [line for corpus in CORPORA for line in evaluate(corpus, config, strategy, root)]
    if not table:
        sys.exit("nothing evaluated")
    new_file = not RESULTS.exists()
    with open(RESULTS, "a", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=table[0].keys())
        if new_file:
            writer.writeheader()
        writer.writerows(table)
    shown = [k for k in table[0] if k not in ("date", "config")]
    print(" | ".join(shown))
    for line in table:
        print(" | ".join(str(line[k]) for k in shown))
