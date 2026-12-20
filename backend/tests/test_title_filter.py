import chromadb
import pytest
from chromadb.utils.embedding_functions import DefaultEmbeddingFunction

import tools


@pytest.fixture
def store(tmp_path, monkeypatch):
    client = chromadb.PersistentClient(path=str(tmp_path))
    ef = DefaultEmbeddingFunction()
    monkeypatch.setattr(tools, "chroma_client", client)
    monkeypatch.setattr(tools, "ef", ef, raising=False)
    client.create_collection("films", embedding_function=ef).add(
        ids=["a", "b"], documents=["He fries an egg.", "She boils an egg."],
        metadatas=[{"title": "Rush Hour", "source": "a.txt"}, {"title": "Heat", "source": "b.txt"}])
    client.create_collection("old", embedding_function=ef).add(
        ids=["a"], documents=["He fries an egg."], metadatas=[{"source": "a.txt"}])


def test_list_titles_narrows_by_word(store):
    assert tools.list_titles("films") == "Heat\nRush Hour"
    assert tools.list_titles("films", "rush") == "Rush Hour"
    assert "No title contains" in tools.list_titles("films", "alien")


def test_filter_returns_only_that_title(store):
    result = tools.retrieve_text_context("films", "egg", titles=["Heat"])
    assert "boils" in result and "fries" not in result


def test_wrong_title_is_reported_not_silent(store):
    assert "Unknown title(s): Rush" in tools.retrieve_text_context("films", "egg", titles=["Rush"])


def test_collection_without_titles_says_so(store):
    assert "has no titles" in tools.list_titles("old")
    assert "has no titles" in tools.retrieve_text_context("old", "egg", titles=["Heat"])
