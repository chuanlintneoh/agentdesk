# Chunking strategies (L04). Every strategy takes the text and returns a list of Chunk,
# so the rebuild script and the evaluation can swap strategies by name.
import os
import re
from bisect import bisect_left, bisect_right
from dataclasses import dataclass
from functools import lru_cache, partial


@dataclass(frozen=True)
class Chunk:
    text: str
    start: int   # character offset of the first character in the source text
    end: int     # offset after the last character (text == source[start:end])
    index: int   # position of the chunk within its document
    heading: str = ""   # scene heading the chunk belongs to (structure-aware strategy only)


def _token_bounds(text: str, max_tokens: int | None):
    """(last_end, first_start) for a cap of `max_tokens` model tokens; no cap if None.

    last_end(start): furthest end of a chunk beginning at `start`. first_start(end): earliest start of
    a chunk ending at `end`. MiniLM embeds only the first 256 tokens, so a size in characters alone
    leaves the tail of a dense chunk unsearchable.
    """
    if max_tokens is None:
        return lambda start: len(text), lambda end: 0
    offsets = _tokenizer().encode(text, add_special_tokens=False).offsets
    starts, ends = [a for a, _ in offsets], [b for _, b in offsets]

    def last_end(start: int) -> int:
        last = bisect_right(ends, start) + max_tokens - 1    # index of the last token that fits
        return len(text) if last >= len(ends) - 1 else ends[last]

    def first_start(end: int) -> int:
        first = bisect_left(starts, end) - max_tokens
        return 0 if first <= 0 else starts[first]

    return last_end, first_start


def chunk_fixed(text: str, size: int = 1000, overlap: int = 200, max_tokens: int | None = None) -> list[Chunk]:
    """Fixed windows of `size` characters, moving forward by size - overlap.

    Same windows as the original loop in db_vector.py, except that it stops after the
    window that reaches the end of the text (the old loop added one more window that was
    fully inside the previous one).
    """
    if overlap >= size:
        raise ValueError("overlap must be smaller than size")
    last_end, _ = _token_bounds(text, max_tokens)
    chunks: list[Chunk] = []
    start = 0
    while start < len(text):
        cap = last_end(start)
        end = min(start + size, len(text), cap)
        chunks.append(Chunk(text[start:end], start, end, len(chunks)))
        if end >= len(text):
            break
        # a window shortened by the token cap overlaps by at most a fifth of its length
        start = end - (min(overlap, (end - start) // 5) if cap < start + size else overlap)
    return chunks


_SEPARATORS = ("\n\n", "\n", ". ", " ")   # coarsest first: paragraph, line, sentence, word


def _cut_point(text: str, start: int, limit: int, min_end: int) -> int:
    """Largest cut <= limit (and > min_end) that follows the coarsest separator found."""
    for sep in _SEPARATORS:
        i = text.rfind(sep, min_end, limit)
        if i != -1:
            return i + len(sep)
    return limit            # no separator in the window: cut at the size limit


def chunk_recursive(text: str, size: int = 1000, overlap: int = 200, max_tokens: int | None = None) -> list[Chunk]:
    """Cut at the coarsest boundary inside the window: paragraph, else line, else sentence, else word.

    The window is [start, start + size]. The cut must leave at least half a window of text
    in the chunk. The next chunk starts `overlap` characters before the cut, moved forward
    to the start of a word so that it does not begin in the middle of one.
    """
    if overlap >= size // 2:
        raise ValueError("overlap must be smaller than half of size")
    last_end, _ = _token_bounds(text, max_tokens)
    chunks: list[Chunk] = []
    start = 0
    while start < len(text):
        cap = last_end(start)
        window = min(size, cap - start)
        limit = min(start + window, len(text))
        end = limit if limit == len(text) else _cut_point(text, start, limit, start + window // 2)
        chunks.append(Chunk(text[start:end], start, end, len(chunks)))
        if end >= len(text):
            break
        nxt = end - (min(overlap, (end - start) // 5) if cap < start + size else overlap)
        if nxt > 0 and not text[nxt - 1].isspace():
            j = nxt
            while j < end and not text[j].isspace():
                j += 1
            nxt = j + 1
        start = max(min(nxt, end), start + 1)
    return chunks


_SCENE_HEADING = re.compile(
    r"^[ \t]*(?:\d+[A-Z]?[ \t]+)?(?:INT|EXT|INT\./EXT|EXT\./INT|I/E)\b[\.\- /]", re.MULTILINE)


def _chunk_by_headings(text: str, pattern: re.Pattern, size: int, overlap: int, min_headings: int, carry: int,
                       max_tokens: int | None) -> list[Chunk]:
    """Cut at the lines that `pattern` matches (scene headings, or the \"Item\" headings of a 10-K).

    Short scenes in a row are packed into one chunk up to `size`. A scene longer than `size`
    is split with chunk_recursive (overlap applies only there) and each piece keeps the
    scene's heading. Scripts with fewer than `min_headings` headings fall back to recursive.
    """
    starts = [m.start() for m in pattern.finditer(text)]
    if len(starts) < min_headings:
        return chunk_recursive(text, size, overlap, max_tokens)
    heading_at = {s: text[s:text.find("\n", s) if text.find("\n", s) != -1 else len(text)].strip() for s in starts}
    bounds = ([0] if starts[0] > 0 else []) + starts + [len(text)]
    chunks: list[Chunk] = []

    def add(start: int, end: int, heading: str, repeat: bool = False) -> None:
        if repeat and carry and chunks:
            first = max(start - carry, chunks[-1].start + 1, first_start(end))
            newline = text.find("\n", first, start)
            start = newline + 1 if newline != -1 else start
        chunks.append(Chunk(text[start:end], start, end, len(chunks), heading))

    limit = size - carry
    _, first_start = _token_bounds(text, max_tokens)
    # packed scenes leave the same share of the token cap free for the carried text
    packed_end, _ = _token_bounds(text, None if max_tokens is None else max_tokens - max_tokens * carry // size)

    def too_big(start: int, end: int) -> bool:
        return end - start > limit or end > packed_end(start)

    group_start, group_end, group_head = None, 0, ""
    for a, b in zip(bounds, bounds[1:]):
        if group_start is not None and too_big(group_start, b):
            add(group_start, group_end, group_head, repeat=True)
            group_start = None
        if too_big(a, b):                                   # one scene larger than a chunk
            for c in chunk_recursive(text[a:b], size, overlap, max_tokens):
                add(a + c.start, a + c.end, heading_at.get(a, ""))
            continue
        if group_start is None:
            group_start, group_head = a, ""
        group_end = b
        group_head = group_head or heading_at.get(a, "")
    if group_start is not None:
        add(group_start, group_end, group_head, repeat=True)
    return chunks


@lru_cache(maxsize=1)
def _tokenizer():
    """The word-piece tokenizer of the embedding model (all-MiniLM-L6-v2), its own copy: no truncation, no padding."""
    from chromadb.utils.embedding_functions.onnx_mini_lm_l6_v2 import ONNXMiniLM_L6_V2
    from tokenizers import Tokenizer
    ONNXMiniLM_L6_V2()._download_model_if_not_exists()
    path = os.path.join(ONNXMiniLM_L6_V2.DOWNLOAD_PATH, ONNXMiniLM_L6_V2.EXTRACTED_FOLDER_NAME, "tokenizer.json")
    tok = Tokenizer.from_file(path)
    tok.no_truncation()
    tok.no_padding()
    return tok


def chunk_tokens(text: str, size: int = 220, overlap: int = 44) -> list[Chunk]:
    """Windows of `size` model tokens, moving forward by size - overlap tokens.

    Token positions are mapped back to character offsets, so chunk.text is still an exact slice of
    the source. A window never starts or ends inside a word that the tokenizer split into pieces.
    The default 220 leaves room in the model's 256-token limit for 2 special tokens and a title.
    """
    if overlap >= size:
        raise ValueError("overlap must be smaller than size")
    enc = _tokenizer().encode(text, add_special_tokens=False)
    tokens, offsets = enc.tokens, enc.offsets
    n = len(tokens)
    chunks: list[Chunk] = []
    i = 0
    while i < n:
        while i < n and tokens[i].startswith("##"):          # do not start inside a word
            i += 1
        if i >= n:
            break
        j = min(i + size, n)
        while j < n and j > i + 1 and tokens[j].startswith("##"):   # do not end inside a word
            j -= 1
        start, end = offsets[i][0], offsets[j - 1][1]
        chunks.append(Chunk(text[start:end], start, end, len(chunks)))
        if j >= n:
            break
        i = max(j - overlap, i + 1)
    return chunks


# A real 10-K section heading has its title on the same line ("Item 1A. Risk Factors");
# the contents page lists "Item 1A." with the title on a separate line, so it does not match.
_SECTION_HEADING = re.compile(r"^Item\s+\d+[A-C]?\.[ \t]*\S", re.MULTILINE | re.IGNORECASE)


def chunk_scenes(text: str, size: int = 1000, overlap: int = 200, min_headings: int = 5, carry: int = 0,
                   max_tokens: int | None = None) -> list[Chunk]:
    """Screenplays: cut at INT./EXT. scene headings (see _chunk_by_headings)."""
    return _chunk_by_headings(text, _SCENE_HEADING, size, overlap, min_headings, carry, max_tokens)


def chunk_sections(text: str, size: int = 1000, overlap: int = 200, min_headings: int = 5, carry: int = 0,
                   max_tokens: int | None = None) -> list[Chunk]:
    """10-K filings: cut at the real "Item N." section headings (see _chunk_by_headings)."""
    return _chunk_by_headings(text, _SECTION_HEADING, size, overlap, min_headings, carry, max_tokens)


STRATEGIES = {"fixed": chunk_fixed, "tokens": chunk_tokens, "recursive": chunk_recursive, "scenes": chunk_scenes,
              "scenes_carry": partial(chunk_scenes, carry=200),
              "sections": chunk_sections}
