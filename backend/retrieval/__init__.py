"""Search methods that return the same result type, so they can be compared and combined."""
from dataclasses import dataclass


@dataclass
class Result:
    id: str        # chunk id in the collection
    text: str
    source: str
    score: float   # dense: distance, lower is closer. bm25 and hybrid: higher is better.
