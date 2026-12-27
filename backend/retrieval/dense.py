"""Embedding search: the chunks whose vectors are closest to the question's vector."""
from retrieval import Result


def search(collection, vector, n: int) -> list[Result]:
    """vector: the output of the embedding function for one question."""
    found = collection.query(query_embeddings=vector, n_results=n)
    return [Result(i, text, meta.get("source", ""), distance)
            for i, text, meta, distance in zip(found["ids"][0], found["documents"][0],
                                               found["metadatas"][0], found["distances"][0])]
