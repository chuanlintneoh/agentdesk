"""The embedding model, named once: ingestion writes it on each collection, search compares it."""

MODEL_NAME = "Snowflake/snowflake-arctic-embed-s"   # the app's model (L05, was MiniLM)
MINILM = "all-MiniLM-L6-v2"                          # Chroma's built-in model: the older stores

# Fixed text a model expects in front of (question, chunk), from its model card. Models not listed use none.
PREFIXES = {
    "Snowflake/snowflake-arctic-embed-s": ("Represent this sentence for searching relevant passages: ", ""),
    "Snowflake/snowflake-arctic-embed-m-v1.5": ("Represent this sentence for searching relevant passages: ", ""),
    "BAAI/bge-small-en-v1.5": ("Represent this sentence for searching relevant passages: ", ""),
    "intfloat/e5-small-v2": ("query: ", "passage: "),
}


def prefixes(model_name: str) -> tuple[str, str]:
    return PREFIXES.get(model_name, ("", ""))


def load_question_model(model_name: str):
    """The embedding function for questions. It must be the model the chunks were built with."""
    from chromadb.utils.embedding_functions import DefaultEmbeddingFunction, SentenceTransformerEmbeddingFunction
    if model_name == MINILM:
        return DefaultEmbeddingFunction()
    return SentenceTransformerEmbeddingFunction(model_name=model_name)
