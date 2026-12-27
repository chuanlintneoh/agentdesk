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
    # these tests are about filtering and prefixes, not the distance cut-off or the reranker
    monkeypatch.setitem(tools.current_profile, "max_distance", float("inf"))
    monkeypatch.setitem(tools.current_profile, "reranker", None)
    stamp = {"embedding_model": tools.current_profile["model_name"]}
    client.create_collection("films", embedding_function=ef, metadata=stamp).add(
        ids=["a", "b"], documents=["He fries an egg.", "She boils an egg."],
        metadatas=[{"title": "Rush Hour", "source": "a.txt"}, {"title": "Heat", "source": "b.txt"}])
    client.create_collection("old", embedding_function=ef, metadata=stamp).add(
        ids=["a"], documents=["He fries an egg."], metadatas=[{"source": "a.txt"}])
    client.create_collection("other_model", embedding_function=ef, metadata={"embedding_model": "another"}).add(
        ids=["a"], documents=["He fries an egg."])
    client.create_collection("unstamped", embedding_function=ef).add(
        ids=["a"], documents=["He fries an egg."])
    return client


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


@pytest.mark.parametrize("name, stored", [("other_model", "another"), ("unstamped", "None")])
def test_wrong_or_missing_model_is_refused(store, name, stored):
    result = tools.retrieve_text_context(name, "egg")
    assert f"was built with model '{stored}'" in result and "fries" not in result


def test_only_the_chosen_collections_are_listed(store, monkeypatch):
    monkeypatch.setitem(tools.current_profile, "collections", ["films"])
    assert tools.list_vector_collections() == "Available vector collections: films"


def test_another_metric_is_refused(store):
    stamp = {"embedding_model": tools.current_profile["model_name"]}
    store.create_collection("angles", embedding_function=tools.ef, metadata=stamp,
                            configuration={"hnsw": {"space": "cosine"}}).add(ids=["a"], documents=["He fries an egg."])
    result = tools.retrieve_text_context("angles", "egg")
    assert "uses the 'cosine' metric" in result and "fries" not in result


def test_question_gets_the_models_prefix(store, monkeypatch):
    asked, embed = [], tools.ef

    def recording(texts):
        asked.extend(texts)
        return embed(texts)

    monkeypatch.setattr(tools, "ef", recording)
    monkeypatch.setitem(tools.current_profile, "model_name", "intfloat/e5-small-v2")
    store.create_collection("e5_films", embedding_function=None, metadata={"embedding_model": "intfloat/e5-small-v2"}).add(
        ids=["a"], documents=["He fries an egg."], metadatas=[{"source": "a.txt"}], embeddings=embed(["He fries an egg."]))
    assert "fries" in tools.retrieve_text_context("e5_films", "egg")
    assert asked == ["query: egg"]
