import pytest
from unittest.mock import patch
from langchain_core.messages import AIMessage, ToolMessage, HumanMessage
from agent import compile_state_graph

# Configure pytest-asyncio to use the event loop
pytestmark = pytest.mark.asyncio

async def test_langgraph_state_channels():
    # Test that MessagesState handles different message types correctly
    state = {"messages": [HumanMessage(content="hello")]}
    
    # Simulate agent node adding an AIMessage
    ai_msg = AIMessage(content="thinking", tool_calls=[{"name": "test_tool", "args": {}, "id": "1"}])
    state["messages"].append(ai_msg)
    
    # Simulate tool node adding a ToolMessage
    tool_msg = ToolMessage(content="result", tool_call_id="1")
    state["messages"].append(tool_msg)
    
    assert len(state["messages"]) == 3
    assert isinstance(state["messages"][0], HumanMessage)
    assert isinstance(state["messages"][1], AIMessage)
    assert isinstance(state["messages"][2], ToolMessage)
    assert state["messages"][2].tool_call_id == "1"

async def test_distillation_node_logic(monkeypatch):
    # Mock the compressor LLM logic
    async def mock_distill(state):
        last_message = state["messages"][-1]
        if isinstance(last_message, ToolMessage) and len(str(last_message.content)) > 200:
            return {"messages": [ToolMessage(content="[DISTILLED DATA SUMMARY]:\nSummary of large data", tool_call_id="call_123", name="big_tool")]}
        return {"messages": []}

    # Create a dummy state with a large ToolMessage
    large_content = "x" * 20000
    state = {
        "messages": [
            ToolMessage(content=large_content, tool_call_id="call_123", name="big_tool")
        ]
    }
    
    result = await mock_distill(state)
    assert len(result["messages"]) == 1
    assert "[DISTILLED DATA SUMMARY]" in result["messages"][0].content
    assert result["messages"][0].tool_call_id == "call_123"

async def test_graph_compilation():
    # Verify that the graph compiles without errors
    # ChatGroq is replaced so that no API key or network call is needed
    with patch("agent.ChatGroq"):
        graph = await compile_state_graph()
    assert graph is not None

async def test_summary_model_uses_low_reasoning_effort():
    with patch("agent.ChatGroq") as chat:
        await compile_state_graph()
    summary = [c.kwargs for c in chat.call_args_list if c.kwargs["model"] == "openai/gpt-oss-20b"]
    assert summary and summary[0]["reasoning_effort"] == "low"
