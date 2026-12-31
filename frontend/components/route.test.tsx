// The drawings of a run: every stop is there, in its lane, and says what became of it. The sizes and the motion are in CSS.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { questions } from "../lib/questions.ts";
import { legsOf } from "../lib/route.ts";
import { type AgentEvent, describeRun, shortName } from "../lib/run.ts";
import { toEvent } from "../lib/stream.ts";
import { FirstPage } from "./first-page.tsx";
import { RouteGlyph } from "./route-glyph.tsx";
import { RouteList } from "./route-list.tsx";
import { RouteMap } from "./route-map.tsx";
import { RunPage } from "./run-page.tsx";

const nothing = () => {};
const read = (path: string): { prompt: string; events: AgentEvent[] } => {
  const { prompt, events } = JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"));
  return { prompt, events: events.map(toEvent) };
};
const recordings = [1, 2, 3, 4, 5].map((n) => read(`demo/replies/0${n}.json`));
/** Hand-written, because no recording has calls made together. For tests only. */
const parallel = read("frontend/test/parallel.json");

const count = (html: string, what: RegExp) => [...html.matchAll(what)].length;
const mapOf = (events: AgentEvent[], open = false) =>
  renderToStaticMarkup(<RouteMap run={describeRun(events, open)} opened={null} onToggle={nothing} low={false} still={false} />);
const listOf = (events: AgentEvent[], open = false) =>
  renderToStaticMarkup(
    <RouteList run={describeRun(events, open)} opened={null} closing={null} onToggle={nothing} onClosed={nothing} evidence={[]} arriving={false} />,
  );

for (const { prompt, events } of [...recordings, parallel]) {
  test(`both drawings show every stop once: ${prompt.slice(0, 40)}`, () => {
    const { lookups } = describeRun(events, false);
    for (const html of [mapOf(events), listOf(events)]) {
      assert.deepEqual([...html.matchAll(/data-stop="(\d+)"/g)].map((m) => +m[1]).sort((a, b) => a - b), lookups.map((l) => l.number));
      for (const state of ["done", "empty", "skipped"])
        assert.equal(count(html, new RegExp(`data-state="${state}"`, "g")), lookups.filter((l) => l.state === state).length, state);
      const letters = (text: string) => text.replace(/&#x27;/g, "'").replace(/[^\p{L}\p{N}]/gu, "");
      for (const lookup of lookups) assert.ok(letters(html).includes(letters(shortName(lookup).name)), lookup.title);
    }
  });
}

test("a line forks only where calls were made together", () => {
  for (const { events } of recordings) assert.doesNotMatch(mapOf(events), /--out:[1-9]|--late:[1-9]/);
  const { rounds } = describeRun(parallel.events, false);
  assert.equal(count(mapOf(parallel.events), /class="round /g), rounds.length, "one column for each round, with all its stops in it");
});

test("only a finished run reaches the sign", () => {
  const { events } = recordings[2];
  assert.match(mapOf(events), /line turn/);
  assert.doesNotMatch(mapOf(events), /buffer/);
  const broken = mapOf([...events.slice(0, 2), { role: "System Error", content: "x" }]);
  assert.match(broken, /buffer/);
  assert.doesNotMatch(broken, /line turn/);
});

test("the marker is where the agent is, and nowhere else", () => {
  const { events } = recordings[2];
  for (let n = 0; n < events.length - 1; n++) {
    assert.equal(count(mapOf(events.slice(0, n), true), /class="marker"/g), 1, `map, ${n} events`);
    assert.equal(count(listOf(events.slice(0, n), true), /class="marker"/g), 1, `list, ${n} events`);
  }
});

test("the small map has a circle for every stop", () => {
  for (const { events } of recordings) {
    const run = describeRun(events, false);
    assert.equal(count(renderToStaticMarkup(<RouteGlyph route={legsOf(run)} />), /<circle/g), run.lookups.length);
  }
});

test("the signs on the first page have the words of the recorded answers", () => {
  const html = renderToStaticMarkup(<FirstPage connected returned={false} onAsk={nothing} />);
  const signed = questions.filter(({ sign }) => sign);
  assert.equal(signed.length, 2);
  for (const { sign, prompt } of signed) {
    const answer = describeRun(recordings.find((r) => r.prompt === prompt)?.events ?? [], false).answer;
    assert.ok(answer.replace(/\s/g, " ").includes(sign ?? "–"));
    assert.ok(html.includes(sign ?? "–"));
  }
});

const pageOf = (events: AgentEvent[], open: boolean, problem: Parameters<typeof describeRun>[2] = null) =>
  renderToStaticMarkup(
    <RunPage prompt="Which films?" run={describeRun(events, open, problem)} connected onAsk={nothing} onCancel={nothing} onHome={nothing} />,
  );

test("the run page has a state for every way a run can go", () => {
  const { events } = recordings[2];
  assert.match(pageOf([], true), /Working out where to look/);
  const working = pageOf(events.slice(0, 3), true);
  assert.match(working, /Querying movies/);
  assert.match(working, /1 stop so far/);
  assert.match(working, />Cancel</);
  const answered = pageOf(events, false);
  assert.match(answered, /Skip to the answer/);
  assert.match(answered, /All 5 rows match <button[^>]*>stop 2</);
  assert.doesNotMatch(answered, />Cancel</);
  assert.match(pageOf(events.slice(0, 2), false, { title: "The connection was lost." }), /data-failed="true"/);
  const canceled = pageOf(events.slice(0, 2), false, { title: "You canceled this run.", canceled: true });
  assert.match(canceled, /You canceled this run\.[\s\S]*Ask again/);
  assert.doesNotMatch(canceled, /class="sign/, "nothing went wrong, so there is no sign");
});
