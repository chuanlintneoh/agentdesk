// What reaches the page, not only what the rules decide: every word the model wrote is on it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { splitAnswer, tidy } from "../lib/answer.ts";
import { type AgentEvent, describeRun } from "../lib/run.ts";
import { toEvent } from "../lib/stream.ts";
import { AnswerSign } from "./answer-sign.tsx";
import { StopDetail } from "./stop-detail.tsx";

const nothing = () => {};
const eventsOf = (n: number): AgentEvent[] =>
  JSON.parse(readFileSync(new URL(`../../demo/replies/0${n}.json`, import.meta.url), "utf8")).events.map(toEvent);
const says = (content: string): AgentEvent[] => [{ role: "AI", node_name: "agent", content, tool_calls: [] }];

const textOf = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

function sign(events: AgentEvent[]) {
  const run = describeRun(events, false);
  const html = renderToStaticMarkup(
    <AnswerSign run={run} answer={splitAnswer(run.answer)} from="right" arrow="large" roomy onOpen={nothing} onAskAgain={nothing} onChange={nothing} onNext={nothing} onHome={nothing} />,
  );
  return { html, text: textOf(html) };
}

test("a warning in front of the answer is on the sign", () => {
  assert.match(sign(says("**Not verified:** Heat cost about $60 million to make.")).text, /Not verified Heat cost about \$60 million to make\./);
});

test("every word of a recorded answer is on the page", () => {
  const wordsOf = (text: string) => text.match(/[\p{L}\p{N}]+/gu) ?? [];
  for (const n of [1, 2, 3, 4, 5]) {
    const events = eventsOf(n);
    const shown = new Set(wordsOf(sign(events).text));
    const missing = wordsOf(tidy(describeRun(events, false).answer)).filter((word) => !shown.has(word));
    // The model filled in nothing under this heading, so the column is left out (data-table.tsx)
    assert.deepEqual(missing, n === 1 ? ["Explanation"] : [], `recording ${n}`);
  }
});

const FILMS = "| Rank | Title |\n|---|---|\n| 1 | Heat |\n| 2 | Alien |";
/** What stands on the yellow, without the report under it */
const yellow = (events: AgentEvent[]) => {
  const { html } = sign(events);
  return textOf(html.slice(html.indexOf('class="sign"'), html.indexOf("Copy answer")));
};

test("the sign is never empty, and never shows markdown", () => {
  const openings = ["Here are the films:", "The films are:", "The following table shows the films.", "Here are the top films.", "The table below lists them.", "**Films**", "## Films", "Sure!", "I found two films.", "See below:", ""];
  for (const opening of openings) {
    for (const gap of ["\n", "\n\n"]) {
      const text = yellow(says(opening + gap + FILMS));
      assert.match(text, /Heat/, opening);
      assert.doesNotMatch(text, /\|/, opening);
    }
  }
  for (const answer of ["Here is what I can help with:\n\n## Films\n\n## Apple", "```\nx\n```", "![a chart](http://x/y.png)", "> a note", `${"word ".repeat(200)}.`])
    assert.match(yellow(says(answer)).replace(/^[^>]*>/, ""), /\p{L}/u, answer.slice(0, 40));
});

test("a run that was cut short says so on the sign, and so does a conclusion from the end", () => {
  for (const n of [1, 2]) {
    assert.match(yellow(eventsOf(n)), /The agent was stopped at its 8th request\. 6 of its 7 stops brought something back\./);
    assert.match(yellow(eventsOf(n)), /In the model’s own words, from “(Quick audit summary|Bottom line)” at the end of its report\./);
  }
  const early = eventsOf(1).filter((_, i) => i < 2 || i >= eventsOf(1).length - 2); // the limit comes from the run, not from this page
  assert.match(yellow(early), /stopped at its 2nd request\. Its one stop brought something back\./);
});

test("the sign says which stop its words came from, or that they came from none", () => {
  assert.match(yellow(eventsOf(4)), /Found word for word at stop 3 \./);
  assert.match(sign(eventsOf(3)).text, /All 5 rows match stop 2 \./);
  assert.match(yellow(eventsOf(2)), /28 of the 52 figures in the table below came back at stops 3 , 4 and 6 \. The other 24 are in no stop/);
  const changed = eventsOf(3).map((event): AgentEvent => (event.role === "AI" && !event.tool_calls.length ? { ...event, content: event.content.replace("1972", "1973") } : event));
  assert.match(sign(changed).text, /All 5 names came back at stop 2 , but only 4 of the 5 rows match it in full\./);
  const invented = eventsOf(4).map((event): AgentEvent => (event.role === "AI" && !event.tool_calls.length ? { ...event, content: "**Line:**\n\n> “He did it, and I saw him.”" } : event));
  assert.match(yellow(invented), /These exact words are in nothing that came back\./);
  assert.doesNotMatch(yellow(eventsOf(5)), /own words|came back/, "no stops, so there is nothing to compare");
});

test("on a phone the doubt stays on the sign", () => {
  const run = describeRun(eventsOf(2), false);
  const html = renderToStaticMarkup(
    <AnswerSign run={run} answer={splitAnswer(run.answer)} from="above" arrow={60} roomy={false} onOpen={nothing} onAskAgain={nothing} onChange={nothing} onNext={nothing} onHome={nothing} />,
  );
  assert.match(html.slice(0, html.indexOf("Copy answer")), /we cannot confirm whether[\s\S]*In the model’s own words/);
});

test("the remark about a table stands over its rows", () => {
  assert.match(yellow(eventsOf(3)), /Top 5 Movies by Metascore All five movies share .* Rank Title/);
});

test("passages out of the order of their distance name what sorted them", () => {
  const { lookups } = describeRun(eventsOf(4), false);
  const detail = (n: number, events: AgentEvent[]) => textOf(renderToStaticMarkup(<StopDetail lookup={describeRun(events, false).lookups[n]} why="" evidence={[]} />));
  assert.match(detail(lookups.length - 1, eventsOf(4)), /the reranker, put them in this order/);
  assert.doesNotMatch(detail(4, eventsOf(2)), /reranker/);
});

test("an image in an answer is described and never fetched", () => {
  const { html, text } = sign(says("Heat is the longest film.\n\n![the ledger](https://example.com/leak?x=1)"));
  assert.doesNotMatch(html, /<img|example\.com/);
  assert.match(text, /Image: the ledger/);
});

test("the passages say which one of how many they are", () => {
  const { lookups } = describeRun(eventsOf(4), false);
  const text = textOf(renderToStaticMarkup(<StopDetail lookup={lookups[2]} why="" evidence={[]} />));
  assert.match(text, /1 of 3, 12 Angry Men , passage 71, distance 0\.62.*2 of 3.*3 of 3/);
});

test("a tick is a word in a cell, and does not break a sentence", () => {
  const { text } = sign(says("## ✅ What was found\n\n- ❌ 12 Monkeys was not searched\n\n| Item | Found |\n|---|---|\n| Heat | ✅ |\n| Alien | ❌ (no text) |"));
  assert.match(text, /What was found/);
  assert.doesNotMatch(text, /Yes What|No 12 Monkeys/);
  assert.match(text, /✗ 12 Monkeys was not searched/);
  assert.match(text, /Heat Yes Alien No \(no text\)/);
});

test("links to parts of the page have a part to go to", () => {
  for (const n of [1, 2]) {
    const { html } = sign(eventsOf(n));
    const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
    for (const [, to] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.has(to), `#${to}`);
  }
});

test("a stop shows every column that came back, also an empty one", () => {
  const { lookups } = describeRun(
    [
      { role: "AI", content: "", tool_calls: [{ name: "execute_sql_query", args: { query: "SELECT title, budget FROM movies" } }] },
      { role: "Tools", tool_results: [{ name: "execute_sql_query", content: '[{"title":"Heat","budget":""}]' }] },
    ],
    true,
  );
  assert.match(textOf(renderToStaticMarkup(<StopDetail lookup={lookups[0]} why="" evidence={[]} />)), /title budget Heat/);
});

test("the quoted line is marked in the passage it came from", () => {
  const run = describeRun(eventsOf(4), false);
  const html = renderToStaticMarkup(<StopDetail lookup={run.lookups[2]} why="" evidence={splitAnswer(run.answer).evidence} />);
  assert.equal([...html.matchAll(/<mark>/g)].length, 1);
  assert.match(html, /<mark>I -- don’t think he’s guilty\.<\/mark>/);
  assert.equal([...html.matchAll(/aria-expanded="true"/g)].length, 1, "that passage is open, and the others are one line each");
});
