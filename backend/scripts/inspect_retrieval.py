# L02 audit tool: show exactly what retrieve_text_context would see for a question.
# Run from the backend folder:
#   python scripts/inspect_retrieval.py --list
#   python scripts/inspect_retrieval.py -c <collection> --stats
#   python scripts/inspect_retrieval.py -c <collection> "your question" [-n 10] [--filter name]
import argparse
import os
import sys

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import chromadb
from embedding_config import prefixes
from dataset import current_profile  # same profile the agent uses (ACTIVE_DATASET env var)


def get_tokenizer():
    # Token length is measured with the same model the profile embeds with.
    from sentence_transformers import SentenceTransformer
    model = SentenceTransformer("all-MiniLM-L6-v2", device="cpu")
    return model.tokenizer, model.max_seq_length


def collection_metric(col):
    # Chroma keeps the metric in different places depending on version; show whatever exists.
    info = {}
    cfg = getattr(col, "configuration", None)
    if cfg:
        info["configuration"] = cfg
    if col.metadata:
        info["metadata"] = col.metadata
    return info or "nothing stored -> Chroma default"


def list_collections(client):
    for c in client.list_collections():
        col = client.get_collection(c.name if hasattr(c, "name") else str(c))
        print(f"{col.name}: {col.count()} chunks | metric: {collection_metric(col)}")


def stats(col, sample=300):
    tok, max_len = get_tokenizer()
    n = col.count()
    step = max(1, n // sample)
    lengths, shown = [], 0
    for offset in range(0, n, step):
        got = col.get(limit=1, offset=offset)
        if got["documents"]:
            lengths.append(len(tok.encode(got["documents"][0])))
    lengths.sort()
    over = sum(1 for x in lengths if x > max_len)
    pct = lambda p: lengths[min(len(lengths) - 1, int(p * len(lengths)))]
    print(f"collection={col.name} chunks={n} sampled={len(lengths)}")
    print(f"model max_seq_length={max_len} tokens")
    print(f"token length: min={lengths[0]} p50={pct(.5)} p90={pct(.9)} max={lengths[-1]}")
    print(f"chunks longer than the limit: {over}/{len(lengths)} (their tail is not embedded)")


def query(col, question, n, source_filter):
    tok, max_len = get_tokenizer()
    vector = current_profile["embedding_fn"]([prefixes(current_profile["model_name"])[0] + question])
    kwargs = {"query_embeddings": vector, "n_results": n, "include": ["documents", "metadatas", "distances"]}
    if source_filter:
        kwargs["where"] = {"source": {"$contains": source_filter}}  # the filter tools.py had before L04
    res = col.query(**kwargs)
    print(f"Q: {question}")
    ids = res["ids"][0]
    if not ids:
        print("  (no results)")
    for i, cid in enumerate(ids):
        meta, doc, dist = res["metadatas"][0][i], res["documents"][0][i], res["distances"][0][i]
        ntok = len(tok.encode(doc))
        flag = " TRUNCATED" if ntok > max_len else ""
        text = " ".join(doc.split())[:160]
        print(f"{i+1:>2} dist={dist:.4f} src={meta.get('source')} idx={meta.get('chunk_idx')} "
              f"tokens={ntok}{flag} id={cid}\n     {text}")
    print()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("question", nargs="*")
    ap.add_argument("-c", "--collection")
    ap.add_argument("-n", type=int, default=10)
    ap.add_argument("--filter", help="source substring, as the tool's old source_filter")
    ap.add_argument("--list", action="store_true")
    ap.add_argument("--stats", action="store_true")
    a = ap.parse_args()

    client = chromadb.PersistentClient(path=current_profile["chroma_path"])
    if a.list:
        return list_collections(client)
    if not a.collection:
        sys.exit("pass -c <collection> (see --list)")
    col = client.get_collection(a.collection, embedding_function=None)
    if a.stats:
        return stats(col)
    for q in a.question:
        query(col, q, a.n, a.filter)


if __name__ == "__main__":
    main()
