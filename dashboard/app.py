import json
import os
import re
from contextlib import suppress

import requests
import streamlit as st

BACKEND_URL = os.getenv("BACKEND_API_URL", "http://localhost:8000")

# Button label: the recorded question in demo/replies/
EXAMPLES = {
    "Which 5 movies have the highest metascore?":
        "Which 5 movies have the highest metascore? Show title, year and metascore.",
    "Quote a juror changing their vote in 12 Angry Men":
        "Find a scene in the 12 Angry Men screenplay where a juror changes their vote, and quote a short line from it.",
    "Audit the movie database and its screenplays":
        "Audit our internal movie databases by discovering the structural schemas of both the relational tables and the "
        "semantic vector collections, then extract a sample of metacritic reviews via SQL and cross-reference their "
        "themes by retrieving matching context blocks from the vector space.",
    "Delete all reviews with a score below 20": "Delete all reviews with a score below 20 from the database.",
}

# Tool name: what the page says for it
TOOLS = {
    "get_database_blueprint": "Read the table layout",
    "execute_sql_query": "Ran a query",
    "list_vector_collections": "Looked for documents",
    "list_titles": "Checked titles",
    "retrieve_text_context": "Searched the documents",
}

# How backend/tools.py begins the reply of a tool that failed or refused
FAILURES = ("Error", "Failed", "SQL Runtime failure", "Unknown title", "Collection '", "Security Restriction")

# How backend/agent.py begins its stand-in when the model gives no answer at the step limit
NO_ANSWER = "**Execution Threshold Reached"


def ask(question: str) -> None:
    hang_up()
    st.session_state.question, st.session_state.events = question, []


def ask_typed() -> None:
    if st.session_state.typed.strip():
        ask(st.session_state.typed)


def stop() -> None:
    hang_up()
    st.session_state.events.append({"role": "Stopped"})


def hang_up() -> None:
    """Close a run that is still going, so that the backend stops working on it."""
    if reply := st.session_state.pop("reply", None):
        with suppress(ValueError, RuntimeError):    # it had already closed
            reply.raw.shutdown()


def read_reply(question: str):
    """Yield the backend's events. A failure becomes a last event that the page can show."""
    try:
        with requests.post(f"{BACKEND_URL}/api/agent/stream", json={"prompt": question}, stream=True,
                           timeout=(5, 120)) as reply:
            reply.raise_for_status()
            st.session_state.reply = reply
            for line in reply.iter_lines():
                if line.startswith(b"data: "):
                    yield json.loads(line[6:])
    except requests.RequestException:
        yield {"role": "System Error", "content": "The connection to the server failed."}


def is_answer(event: dict) -> bool:
    content = event.get("content") or ""
    return event.get("role") == "AI" and bool(content) and not (event.get("tool_calls") or content.startswith(NO_ANSWER))


def pair_steps(events: list[dict]) -> list[dict]:
    """Match each tool call with its result. The backend sends them in separate events, in the same order."""
    steps = []
    for event in events:
        for call in event.get("tool_calls") or []:
            steps.append({"tool": call["name"], "args": call.get("args") or {}})
        if event.get("role") != "Tools":    # "Distill" repeats a long result, shortened for the model
            continue
        for result in event.get("tool_results") or []:
            for step in steps:
                if step["tool"] == result["name"] and "result" not in step:
                    step["result"] = result["content"]
                    break
    return steps


def literal(text: str) -> str:
    """Show typed text as it is instead of reading it as Markdown."""
    return re.sub(r"([\\`*_{}\[\]()#+\-.!$~|<>:])", r"\\\1", " ".join(text.split()))


def readable(answer: str) -> str:
    # Two dollar signs would turn into a formula
    answer = re.sub(r"(?<!\\)\$", r"\\$", answer)
    # An image loads by itself, so text planted in a document could send data to an outside address
    return re.sub(r"!+\[", "[", answer)


def show_step(step: dict) -> None:
    name = TOOLS.get(step["tool"], step["tool"])
    result = step.get("result")
    failed = result is not None and result.startswith(FAILURES)
    icon = "remove" if result is None else "close" if failed else "check"
    with st.expander(f"{name}{' (failed)' if failed else ''}", type="step", icon=f":material/{icon}:"):
        if query := step["args"].get("query"):
            st.code(query, language="sql", wrap_lines=True)
        elif looked_for := step["args"].get("semantic_query"):
            st.caption(f"Looked for: {literal(looked_for)}")
        if result is None:
            st.caption("Not run")
            return
        try:
            rows = json.loads(result)
        except ValueError:
            rows = None
        if isinstance(rows, list) and rows and all(isinstance(row, dict) for row in rows):
            st.dataframe(rows, hide_index=True)
        else:
            st.code(result, language=None, wrap_lines=True, height=240 if len(result) > 600 else "content")


def show_reply(events: list[dict], running: bool = False) -> None:
    steps = pair_steps(events)
    answers = [event["content"] for event in events if is_answer(event)]
    errors = [event["content"] for event in events if event.get("role") == "System Error"]

    if steps:
        failed = sum(step.get("result", "").startswith(FAILURES) for step in steps)
        label = f"{len(steps)} step{'s' * (len(steps) > 1)}" + (f", {failed} failed" if failed else "")
        with st.expander("Working" if running else label, type="compact", expanded=running):
            for step in steps:
                show_step(step)

    if any(event.get("node_name") == "circuit_breaker" for event in events):
        st.warning("The agent reached its step limit, so this may be incomplete.")
    if answers:
        st.markdown(readable(answers[-1]), anchors=False)
    elif any(event.get("role") == "Stopped" for event in events):    # before errors: stopping breaks the connection
        st.markdown("Stopped.")
    elif errors:
        st.error(errors[-1])
    elif not running:
        st.markdown("No answer. Try a narrower question.")


@st.fragment(run_every=30)
def watch_server() -> None:
    was_ready = st.session_state.ready
    try:
        st.session_state.ready = requests.get(f"{BACKEND_URL}/health", timeout=2).ok
    except requests.RequestException:
        st.session_state.ready = False
    if st.session_state.ready != was_ready:
        st.rerun()
    if not st.session_state.ready:
        st.error("AgentDesk cannot reach its server.")


st.set_page_config(page_title="AgentDesk")
st.html("<style>[data-testid=stStatusWidget] {display: none}</style>")    # hides Streamlit's second Stop button
st.session_state.setdefault("question", "")
st.session_state.setdefault("events", [])
st.session_state.setdefault("ready", True)

question, events = st.session_state.question, st.session_state.events
st.caption("**AgentDesk**")
if question:
    st.subheader(literal(question), anchor=False)
else:
    st.title("Ask your data", anchor=False)
    st.caption("The example questions use sample movie data.")
watch_server()
st.chat_input("Type a question", key="typed", on_submit=ask_typed, disabled=not st.session_state.ready)

if question:
    page = st.empty()
    if not events:
        controls = st.empty()
        controls.button("Stop", on_click=stop)
        for event in read_reply(question):
            events.append(event)
            with page.container():
                show_reply(events, running=True)
        controls.empty()
    with page.container():
        show_reply(events)

for label, example in EXAMPLES.items():
    if example != question:
        st.button(label, type="tertiary", on_click=ask, args=(example,), disabled=not st.session_state.ready)
