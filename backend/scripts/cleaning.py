# Text cleaning and title helpers used before chunking (L04).
import html
import re

# Tags that end a line or block in the page: replace them with a newline so headings
# and paragraphs stay on their own lines after the tags are removed.
_BLOCK_TAG = re.compile(r"</?(?:p|div|tr|br|li|ul|ol|table|h[1-6])\b[^>]*>", re.IGNORECASE)
_ANY_TAG = re.compile(r"<[^>]+>")
_SOURCE_SUFFIX = re.compile(r"_\d+\.txt$")

# File names that lost punctuation or accents. Only names checked by hand go here.
TITLE_OVERRIDES = {
    "3 10 to Yuma": "3:10 to Yuma",
    "1976 l lection du Parti qu b cois": "1976 élection du Parti québécois",
}


def clean_html(raw: str) -> str:
    """HTML text -> plain text: newlines at block tags, tags removed, entities decoded."""
    text = _BLOCK_TAG.sub("\n", raw)
    text = _ANY_TAG.sub("", text)
    text = html.unescape(text)
    text = text.replace("\xa0", " ")
    text = re.sub(r"[ \t]+", " ", text)          # runs of spaces and tabs -> one space
    text = re.sub(r" ?\n ?", "\n", text)          # no spaces around line breaks
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def title_from_source(source: str) -> str:
    """'10 Cloverfield Lane_1179933.txt' -> '10 Cloverfield Lane'."""
    name = _SOURCE_SUFFIX.sub("", source)
    return TITLE_OVERRIDES.get(name, name)
