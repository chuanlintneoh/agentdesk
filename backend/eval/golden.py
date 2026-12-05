"""Load a golden set. Movie passages are stored as positions, so no script text is committed."""
import hashlib
import json
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
SCRIPTS = BACKEND / ".tmp/movies/movie-scripts-corpus/screenplay_data/data/raw_texts/raw_texts"


def read_script(source: str) -> str:
    # Same read options as ingestion (scripts/db_vector.py), so positions line up.
    return (SCRIPTS / source).read_text(encoding="utf-8", errors="ignore")


def load_golden(path) -> list[dict]:
    rows = [json.loads(line) for line in Path(path).read_text(encoding="utf-8").splitlines() if line.strip()]
    for row in rows:
        if "span_pos" in row:
            start, end = row["span_pos"]
            span = read_script(row["source"])[start:end]
            # The fingerprint catches a different dataset version that would silently shift the text.
            if hashlib.sha1(span.encode("utf-8")).hexdigest() != row["span_sha1"]:
                raise ValueError(f"{row['id']}: passage in {row['source']} does not match the stored fingerprint")
            row["gold_answer_span"] = span
    return rows
