"""Write the embedding model name on collections built before the model check existed.

A collection is stamped only if re-embedding a sample of its chunks reproduces the stored vectors.
Run from backend/:  python scripts/stamp_collections.py data/movies_chroma data/corporateAAPL_chroma
"""
import sys

import chromadb
import numpy as np
from chromadb.utils.embedding_functions import ONNXMiniLM_L6_V2

# The model this script verifies with (ONNXMiniLM_L6_V2). Not read from embedding_config: the name written
# must be the one checked, even after the app moves to another model.
MODEL_NAME = "all-MiniLM-L6-v2"


def built_with(collection, model) -> bool:
    count = collection.count()
    offsets = [0, count // 3, count // 2, max(count - 3, 0)]   # spread over the collection
    rows = [collection.get(limit=3, offset=o, include=["documents", "embeddings"]) for o in offsets]
    documents = [d for r in rows for d in r["documents"]]
    if not documents:
        return False
    stored = np.array([v for r in rows for v in r["embeddings"]])
    fresh = np.array(model(documents))
    similarity = (stored * fresh).sum(1) / np.linalg.norm(stored, axis=1) / np.linalg.norm(fresh, axis=1)
    return bool(similarity.min() > 0.999)


if __name__ == "__main__":
    model = ONNXMiniLM_L6_V2()
    for path in sys.argv[1:]:
        client = chromadb.PersistentClient(path=path)
        for name in [c.name for c in client.list_collections()]:
            collection = client.get_collection(name)
            if not built_with(collection, model):
                print(f"NOT stamped, vectors do not match {MODEL_NAME}: {path} {name}")
                continue
            collection.modify(metadata={**(collection.metadata or {}), "embedding_model": MODEL_NAME})
            print(f"stamped: {path} {name}")
