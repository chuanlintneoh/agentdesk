# Builds the app's vector collections with the chunking chosen in L04.
# Corporate: download the 10-K from SEC EDGAR. Movie: read raw screenplay text files (Kaggle movie-scripts-corpus).
# Loading, chunking and embedding live in rebuild_collections.py, so there is one way to build a collection.
import os
import sys

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sec_edgar_downloader import Downloader
import glob
from dotenv import load_dotenv
from helper.debug import debug_print
from scripts.rebuild_collections import (
    AAPL_VARIANTS, MOVIE_VARIANTS, build, load_aapl, load_model, load_movies)
from embedding_config import MODEL_NAME

def download_10k(ticker: str, email_address: str = None) -> str:
    """The path of the latest 10-K, or "" if the download failed."""
    ticker_clean = ticker.upper().strip()

    debug_print(f"Downloading {ticker_clean} latest 10-K filing...")
    os.makedirs(".tmp/", exist_ok=True)
    # Initialize the downloader
    dl = Downloader("AgentDesk", email_address, ".tmp")
    # Download the latest 10-K
    dl.get("10-K", ticker_clean, limit=1)
    # Locate the downloaded file
    search_pattern = f".tmp/sec-edgar-filings/{ticker_clean}/10-K/*/*.txt"
    download_path = glob.glob(search_pattern)

    if not download_path:
        debug_print("Failed to locate downloaded SEC disclosure file.")
        return ""

    raw_file = download_path[0]
    debug_print(f"Success! Raw 10-K saved to: {raw_file}")
    return raw_file

def _build(docs: list[dict], base: str, variants: dict, variant: str, db: str) -> None:
    build(docs, base, variants, db, [variant], None, load_model(MODEL_NAME, False))

def setup_corporate_vectordb(ticker: str, db: str = "./data/arctic_s/agentdesk_chroma", variant: str = "recursive_cap"):
    load_dotenv()
    raw_file = download_10k(ticker, email_address=os.getenv("EMAIL_ADDRESS"))
    if not raw_file:
        return
    ticker = ticker.upper().strip()
    _build(load_aapl(raw_file, ticker), f"{ticker.lower()}_10k", AAPL_VARIANTS, variant, db)

def setup_movie_vectordb(dataset_path: str = ".tmp/movies/movie-scripts-corpus", db: str = "./data/arctic_s/agentdesk_chroma",
                         variant: str = "fixed_title_cap", limit: int = 50):
    raw_texts_dir = os.path.join(dataset_path, "screenplay_data", "data", "raw_texts", "raw_texts")
    if not os.path.exists(raw_texts_dir):
        raise FileNotFoundError(f"Missing dataset path: '{raw_texts_dir}'")
    _build(load_movies(raw_texts_dir, None, limit), "movie_screenplays", MOVIE_VARIANTS, variant, db)
