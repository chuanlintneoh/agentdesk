// Talks to backend/api.py: sends the question, and reads the events of the run as they come in.

import type { AgentEvent, Problem } from "./run";

export const backendUrl = process.env.NEXT_PUBLIC_BACKEND_API_URL || "http://localhost:8000";
const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/.test(backendUrl);

/** Why no backend answers, and what to do about it. A backend on this machine does not need the network. */
export const unreachable = (): Problem =>
  !isLocal && !navigator.onLine
    ? { title: "You are offline.", detail: "Connect to the internet first." }
    : {
        title: "The agent cannot be reached.",
        detail: `Nothing answers at ${backendUrl.replace(/^https?:\/\//, "")}. Start the backend first.`,
      };

const refused = (status: number): Problem =>
  status >= 500
    ? { title: "The backend failed.", detail: `It replied with status ${status}. Its log says why.` }
    : { title: "The backend refused the question.", detail: `It replied with status ${status}.` };

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const asText = (value: unknown): string => (typeof value === "string" ? value : value == null ? "" : JSON.stringify(value));
const named = (list: unknown) =>
  (Array.isArray(list) ? list : []).filter((item): item is Record<string, unknown> & { name: string } => isObject(item) && typeof item.name === "string");

/** The event in a block of the stream, or null. A part that is missing becomes empty, so that nothing after this has to check. */
export function toEvent(value: unknown): AgentEvent | null {
  if (!isObject(value)) return null;
  const { role } = value;
  if (role === "System Error") return { role, content: asText(value.content) };
  if (role === "Tools" || role === "Distill")
    return { role, tool_results: named(value.tool_results).map(({ name, content }) => ({ name, content: asText(content) })) };
  if (role !== "AI") return null;
  return {
    role,
    ...(typeof value.node_name === "string" && { node_name: value.node_name }),
    content: asText(value.content),
    tool_calls: named(value.tool_calls).map(({ name, args }) => ({ name, args: isObject(args) ? args : {} })),
  };
}

export async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<AgentEvent> {
  const reader = body.pipeThrough(new TextDecoderStream() as ReadableWritablePair<string, Uint8Array>).getReader();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) return;
    buffer += value;
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() ?? "";
    for (const block of blocks) {
      const data = block.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice("data:".length)).join("\n");
      if (!data) continue;
      let event: AgentEvent | null = null;
      try {
        event = toEvent(JSON.parse(data));
      } catch {
        // Not JSON: it is reported below, like anything else that is not an event
      }
      if (event) yield event;
      else console.warn("Skipped something in the stream that is not an event:", block.slice(0, 200));
    }
  }
}

/** Reads ahead while the page is still drawing. An answer that has come in is then not lost with the connection. */
async function* readAhead(events: AsyncIterable<AgentEvent>): AsyncGenerator<AgentEvent> {
  const read: AgentEvent[] = [];
  let ended = false;
  let failure: { error: unknown } | null = null;
  let wake = () => {};
  (async () => {
    try {
      for await (const event of events) {
        read.push(event);
        wake();
      }
    } catch (error) {
      failure = { error };
    }
    ended = true;
    wake();
  })();
  while (true) {
    const event = read.shift();
    if (event) yield event;
    else if (ended) break;
    else await new Promise<void>((done) => (wake = done));
  }
  if (failure) throw (failure as { error: unknown }).error;
}

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

interface Options {
  signal: AbortSignal;
  onEvent: (event: AgentEvent) => void;
  /** How long the page needs to draw an event, in ms. The next one waits for that. */
  drawing?: (event: AgentEvent) => number;
}

/** Asks the agent, and hands over its events one by one. Resolves to what went wrong. After `signal` nothing is handed over. */
export async function follow(prompt: string, { signal, onEvent, drawing = () => 0 }: Options): Promise<Problem | null> {
  let answering = false;
  try {
    const response = await fetch(`${backendUrl}/api/agent/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt }),
      signal,
    });
    answering = true;
    if (!response.ok || !response.body) return refused(response.status);
    let drawn = 0;
    for await (const event of readAhead(readEvents(response.body))) {
      const wait = drawn - performance.now();
      if (wait > 0) await pause(wait);
      if (signal.aborted) return null;
      onEvent(event);
      drawn = performance.now() + drawing(event);
    }
    return null;
  } catch (error) {
    if (signal.aborted) return null;
    console.warn("The run was cut short:", error);
    return answering ? { title: "The connection was lost before the answer came back." } : unreachable();
  }
}
