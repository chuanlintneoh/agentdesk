import json
import runpy
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest
import requests
from streamlit.testing.v1 import AppTest


@pytest.fixture(autouse=True)
def mock_health_check():
    with patch("requests.get") as get:
        get.return_value.ok = True
        yield


def app():
    return AppTest.from_file("../app.py", default_timeout=10)    # the first run is slow to import


def show(*events, question="hello"):
    """The page with these events already in it."""
    at = app()
    at.session_state.question, at.session_state.events = question, list(events)
    at.run()
    assert not at.exception
    return at


def tool_step(name, result, **args):
    return ({"role": "AI", "content": "", "tool_calls": [{"name": name, "args": args}]},
            {"role": "Tools", "tool_results": [{"name": name, "content": result}]})


def test_first_page_offers_questions():
    at = app().run()
    assert at.title[0].value == "Ask your data"
    assert len(at.button) == 4


def test_offline_disables_input():
    with patch("requests.get", side_effect=requests.ConnectionError):
        at = app().run()
    assert at.chat_input[0].disabled
    assert at.error


def test_typed_question_shows_the_answer():
    with patch("requests.post") as post:
        reply = post.return_value.__enter__.return_value
        reply.iter_lines.return_value = [b'data: {"role": "AI", "content": "Costs $5 and $6."}']
        at = app().run()
        at.chat_input[0].set_value("hello").run()
    assert post.call_args.kwargs["json"] == {"prompt": "hello"}
    assert r"Costs \$5 and \$6." in [markdown.value for markdown in at.markdown]


def test_connection_failure_is_reported():
    with patch("requests.post", side_effect=requests.ConnectionError):
        at = app().run()
        at.chat_input[0].set_value("hello").run()
    assert at.error[0].value == "The connection to the server failed."


def test_rows_are_shown_as_a_table():
    at = show(*tool_step("execute_sql_query", json.dumps([{"title": "Heat"}]), query="SELECT title FROM movies"))
    assert at.code[0].value == "SELECT title FROM movies"
    assert at.dataframe[0].value["title"].tolist() == ["Heat"]


def test_failed_step_is_counted():
    at = show(*tool_step("execute_sql_query", "SQL Runtime failure: x"))
    assert at.expander[0].label == "1 step, 1 failed"


def test_images_in_answers_are_not_loaded():
    at = show({"role": "AI", "content": "![x](http://example.com/leak)"})
    assert "[x](http://example.com/leak)" in [markdown.value for markdown in at.markdown]


def test_new_question_closes_the_running_one():
    at = app()
    at.session_state.question, at.session_state.reply = "first", (running := MagicMock())
    with patch("requests.post", side_effect=requests.ConnectionError):
        at.run()
        at.chat_input[0].set_value("second").run()
    running.raw.shutdown.assert_called_once()


def test_examples_ask_the_recorded_questions():
    replies = Path(__file__).parents[2] / "demo" / "replies"
    recorded = {json.loads(path.read_text(encoding="utf-8"))["prompt"] for path in replies.glob("*.json")}
    assert set(runpy.run_path(str(Path(__file__).parents[1] / "app.py"))["EXAMPLES"].values()) <= recorded


def test_stop_ends_the_run():
    at = show({"role": "Stopped"}, {"role": "System Error", "content": "broken"})
    assert "Stopped." in [markdown.value for markdown in at.markdown]
    assert not at.error
