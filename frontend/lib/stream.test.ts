// The stream as a network may deliver it: cut anywhere, with junk in it, lost half way, or no longer wanted.
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import type { AgentEvent } from "./run.ts";
import { follow, readEvents, toEvent } from "./stream.ts";

const events: AgentEvent[] = [
  { role: "AI", content: "Pokémon “café”", tool_calls: [{ name: "list_titles", args: {} }] },
  { role: "Tools", tool_results: [{ name: "list_titles", content: "Amélie\n\n12 Angry Men" }] },
  { role: "AI", content: "Done.", tool_calls: [] },
];
const wire = (end = "\n\n") => events.map((event) => `data: ${JSON.stringify(event)}${end}`).join("");

const { fetch: realFetch } = globalThis;
const { warn } = console;
afterEach(() => {
  globalThis.fetch = realFetch;
  console.warn = warn;
});

/** A body that arrives `size` bytes at a time, and then ends or breaks */
function body(text: string, size = Infinity, broken = false) {
  const bytes = new TextEncoder().encode(text);
  let at = 0;
  return new ReadableStream<Uint8Array>({
    pull(stream) {
      if (at < bytes.length) stream.enqueue(bytes.slice(at, (at += Math.min(size, bytes.length))));
      else if (broken) stream.error(new TypeError("network error"));
      else stream.close();
    },
  });
}
const all = async (stream: ReadableStream<Uint8Array>) => {
  const read = [];
  for await (const event of readEvents(stream)) read.push(event);
  return read;
};
const replyWith = (make: () => Response) => (globalThis.fetch = async () => make());

test("events survive being cut anywhere, also inside a letter", async () => {
  for (const size of [1, 7, 64, Infinity]) {
    assert.deepEqual(await all(body(wire(), size)), events, `${size} bytes at a time`);
    assert.deepEqual(await all(body(wire("\r\n\r\n"), size)), events, `${size} bytes at a time, CRLF`);
  }
});

test("what is not an event is skipped, and the rest still arrives", async () => {
  let skipped = 0;
  console.warn = () => skipped++;
  const junk = `: keep-alive\n\ndata: {"half":\n\ndata: null\n\ndata: {"no":"role"}\n\n`;
  assert.deepEqual(await all(body(junk + wire())), events);
  assert.equal(skipped, 3, "a comment is not worth a warning");
});

test("an event with a part missing or broken gets an empty one", () => {
  assert.deepEqual(toEvent({ role: "Tools", tool_results: [{ name: "list_titles", content: null }, null, { content: "x" }] }), {
    role: "Tools",
    tool_results: [{ name: "list_titles", content: "" }],
  });
  assert.deepEqual(toEvent({ role: "AI", content: null, tool_calls: [{ name: "list_titles", args: null }] }), {
    role: "AI",
    content: "",
    tool_calls: [{ name: "list_titles", args: {} }],
  });
  for (const junk of [null, [], "AI", {}, { role: "Stranger" }]) assert.equal(toEvent(junk), null);
});

test("a failure that the backend reports is an event", () => {
  assert.deepEqual(toEvent({ role: "System Error", content: "The rate limit was reached." }), { role: "System Error", content: "The rate limit was reached." });
});

test("an event may have an id in front of it, and no space after the colon", async () => {
  const text = events.map((event, i) => `id: ${i}\ndata:${JSON.stringify(event)}\n\n`).join("");
  assert.deepEqual(await all(body(text)), events);
});

test("an answer that came in while the page was drawing is not lost with the connection", async () => {
  console.warn = () => {};
  replyWith(() => new Response(body(wire(), 64, true)));
  const got: AgentEvent[] = [];
  await follow("?", { signal: new AbortController().signal, drawing: () => 20, onEvent: (event) => got.push(event) });
  assert.deepEqual(got, events);
});

test("a run hands over its events in order", async () => {
  replyWith(() => new Response(body(wire(), 7)));
  const got: AgentEvent[] = [];
  const problem = await follow("?", { signal: new AbortController().signal, onEvent: (event) => got.push(event) });
  assert.equal(problem, null);
  assert.deepEqual(got, events);
});

test("a lost connection keeps what had come in, and says so", async () => {
  console.warn = () => {};
  replyWith(() => new Response(body(wire(), 64, true)));
  const got: AgentEvent[] = [];
  const problem = await follow("?", { signal: new AbortController().signal, onEvent: (event) => got.push(event) });
  assert.equal(problem?.title, "The connection was lost before the answer came back.");
  assert.deepEqual(got, events);
});

test("a canceled run hands over nothing more, also not an event it already holds", async () => {
  replyWith(() => new Response(body(wire())));
  const request = new AbortController();
  const got: AgentEvent[] = [];
  const problem = await follow("?", {
    signal: request.signal,
    drawing: () => 5,
    onEvent: (event) => {
      got.push(event);
      request.abort();
    },
  });
  assert.equal(problem, null);
  assert.deepEqual(got, events.slice(0, 1));
});

test("no backend, a refusal and a crash are three different problems", async () => {
  console.warn = () => {};
  const ask = () => follow("?", { signal: new AbortController().signal, onEvent: () => assert.fail("no event was sent") });
  globalThis.fetch = async () => Promise.reject(new TypeError("fetch failed"));
  assert.equal((await ask())?.title, "The agent cannot be reached.");
  replyWith(() => new Response("{}", { status: 400 }));
  assert.equal((await ask())?.title, "The backend refused the question.");
  replyWith(() => new Response("{}", { status: 500 }));
  assert.equal((await ask())?.title, "The backend failed.");
});
