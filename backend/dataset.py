from typing import Dict, Any
import os
from embedding_config import MODEL_NAME, load_question_model
from helper.debug import debug_print

DATASET_PROFILES: Dict[str, Dict[str, Any]] = {
    "corporateAAPL": {
        "sql_path": "./data/corporateAAPL_sqlite.db",
        "chroma_path": "./data/arctic_s/corporateAAPL_chroma",
        "collections": ["aapl_10k__recursive_cap"],               # L04 choice; the store also holds the others
        "embedding_fn": load_question_model(MODEL_NAME),
        "model_name": MODEL_NAME,
        "metric": "l2",
        "max_distance": 0.75,   # L06: if even the closest chunk is farther, answer "not found"
        "reranker": None,   # L06: reorders 30 candidates; None turns it off
    },
    "movies": {
        "sql_path": "./data/movies_sqlite.db",
        # L04 choice (fixed size + title), 50 films. The full 605k store without titles is ./data/movies_chroma.
        "chroma_path": "./data/arctic_s/agentdesk_chroma",
        "collections": ["movie_screenplays__fixed_title_cap"],
        "embedding_fn": load_question_model(MODEL_NAME),
        "model_name": MODEL_NAME,
        "metric": "l2",
        "max_distance": 0.81,   # L06: if even the closest chunk is farther, answer "not found"
        "reranker": "mixedbread-ai/mxbai-rerank-xsmall-v1",   # L06: reorders 30 candidates; None turns it off
    },
    # locally chunked movies
    # "agentdesk": {
    #     "sql_path": "./data/agentdesk_sqlite.db",
    #     "chroma_path": "./data/agentdesk_chroma",
    #     "embedding_fn": DefaultEmbeddingFunction(),
    # }
}

# ACTIVE_DATASET_NAME = os.getenv("ACTIVE_DATASET", "corporateAAPL")
ACTIVE_DATASET_NAME = os.getenv("ACTIVE_DATASET", "movies")
current_profile: Dict[str, Any] = {}

def load_dataset_profile(dataset_name: str) -> None:
    global current_profile, ACTIVE_DATASET_NAME
    if dataset_name not in DATASET_PROFILES:
        debug_print(f"Failed to load profile for dataset '{dataset_name}'.")
        raise ValueError(f"Unknown dataset profile: '{dataset_name}'. Valid options: {list(DATASET_PROFILES.keys())}")
    
    ACTIVE_DATASET_NAME = dataset_name
    current_profile.clear()
    current_profile.update(DATASET_PROFILES[dataset_name])
    debug_print(f"Loaded dataset profile for '{dataset_name}': {current_profile}")

load_dataset_profile(ACTIVE_DATASET_NAME)