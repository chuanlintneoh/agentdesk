import chromadb
import pytest

from embedding_config import MINILM
from scripts.rebuild_collections import build, onnx_model

DOCS = [{"id": "d", "text": "He fries an egg. " * 100, "meta": {"source": "a.txt", "title": "A"}}]
VARIANT = {"x": ("fixed", False, 220)}


@pytest.fixture(scope="module")
def model():
    return onnx_model(False)


def test_build_records_model_and_metric(tmp_path, model):
    build(DOCS, "m", VARIANT, str(tmp_path), None, None, model, model_name=MINILM, metric="cosine")
    collection = chromadb.PersistentClient(path=str(tmp_path)).get_collection("m__x")
    assert collection.metadata == {"embedding_model": "all-MiniLM-L6-v2"}
    assert collection.configuration_json["hnsw"]["space"] == "cosine"


def test_existing_collection_with_another_metric_stops(tmp_path, model):
    build(DOCS, "m", VARIANT, str(tmp_path), None, None, model, model_name=MINILM, metric="cosine")
    with pytest.raises(SystemExit, match="exists with model and metric"):
        build(DOCS, "m", VARIANT, str(tmp_path), None, None, model, model_name=MINILM, metric="l2")


def test_vectors_of_another_model_are_not_reused(tmp_path, model):
    embedded = []

    def counting(texts):
        embedded.extend(texts)
        return model(texts)

    build(DOCS, "m", VARIANT, str(tmp_path), None, None, model, model_name=MINILM)
    build(DOCS, "n", VARIANT, str(tmp_path), None, None, counting, model_name=MINILM)                # same model: reused
    assert embedded == []
    other = onnx_model(False)
    other_calls = []

    class Counting(type(other)):
        def __call__(self, input):
            other_calls.extend(input)
            return super().__call__(input)

    build(DOCS, "o", VARIANT, str(tmp_path), None, None, Counting(), model_name="another-model")
    assert other_calls


def test_passage_prefix_is_embedded_but_not_stored(tmp_path, model):
    embedded = []

    class Recording(type(model)):
        def __call__(self, input):
            embedded.extend(input)
            return super().__call__(input)

    build(DOCS, "m", VARIANT, str(tmp_path), None, None, Recording(), model_name="intfloat/e5-small-v2")
    collection = chromadb.PersistentClient(path=str(tmp_path)).get_collection("m__x", embedding_function=None)
    assert embedded and all(t.startswith("passage: ") for t in embedded)
    assert not any(t.startswith("passage: ") for t in collection.get()["documents"])
