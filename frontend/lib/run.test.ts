// Replays the recordings in demo/replies/ through the code that reads them, and adds the replies that the backend can
// send but no recording holds. Run with: npm test
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { questions } from "./questions.ts";
import { endOf, legsOf } from "./route.ts";
import { type AgentEvent, describeRun, limitNote, shortName, wasMade } from "./run.ts";
import { toEvent } from "./stream.ts";

interface Recording {
  prompt: string;
  events: AgentEvent[];
  answer: string;
}

/** As the page gets it: every event goes through the check in stream.ts */
const read = (file: URL): Recording => {
  const { prompt, answer, events } = JSON.parse(readFileSync(file, "utf8"));
  return { prompt, answer, events: events.map(toEvent) };
};
const folder = new URL("../../demo/replies/", import.meta.url);
const recordings = readdirSync(folder)
  .sort()
  .map((file) => read(new URL(file, folder)));
const [audit, apple, top5, quote] = recordings;
/** Hand-written, because no recording has calls made together. For tests only. */
const parallel = read(new URL("../test/parallel.json", import.meta.url));

const GAVE_UP =
  "**Execution Threshold Reached (8 iterations):**\n\nThe agent reached its maximum allowable tool iterations before completing the retrieval loop.";

const call = (name: string, args: Record<string, unknown> = {}): AgentEvent => ({
  role: "AI",
  node_name: "agent",
  content: "",
  tool_calls: [{ name, args }],
});
const reply = (name: string, content: string): AgentEvent => ({ role: "Tools", tool_results: [{ name, content }] });
const only = (...events: AgentEvent[]) => describeRun(events, true).lookups[0];

for (const { prompt, events, answer } of recordings) {
  test(`recording: ${prompt.slice(0, 40)}`, () => {
    const run = describeRun(events, false);
    assert.equal(run.phase, "answered");
    assert.equal(run.answer, answer);
    assert.deepEqual(legsOf(run), questions.find((q) => q.prompt === prompt)?.route, "the first page shows this route");
  });
}

test("the backend's text for a run that gave up is a failure, not an answer", () => {
  const events: AgentEvent[] = [...apple.events.slice(0, -1), { role: "AI", node_name: "circuit_breaker", content: GAVE_UP, tool_calls: [] }];
  const run = describeRun(events, false);
  assert.equal(run.phase, "failed");
  assert.equal(run.problem?.title, "The agent reached its limit before it had an answer.");
  assert.match(run.problem?.detail ?? "", /stopped at its 8th request/);
  assert.equal(run.lookups.at(-1)?.got, "Not sent: limit of 8 reached");
});

test("an answer that has arrived survives a lost connection", () => {
  const run = describeRun(top5.events, false, { title: "The connection was lost before the answer came back." });
  assert.equal(run.phase, "answered");
  assert.equal(run.problem, null);
});

test("a stop that was sent and one that was not are told apart", () => {
  const canceled = describeRun(top5.events.slice(0, 3), false, { title: "You canceled this run." });
  assert.equal(canceled.lookups.at(-1)?.state, "unanswered");
  assert.equal(canceled.lookups.filter(wasMade).length, 2, "it was sent, so it counts");
  assert.equal(endOf(canceled), "nowhere", "the line ends at that stop");
  assert.deepEqual(legsOf(canceled).at(-1), [{ place: "database", state: "lost" }]);
  assert.equal(describeRun(audit.events, false).lookups.at(-1)?.state, "skipped");
});

/** Without the no-break spaces, which only make comparisons hard to read */
const noteOf = (...run: Parameters<typeof limitNote>) => limitNote(...run).replace(/\u00A0/g, " ");

test("the limit is explained with the request it stopped, and the stops that were made", () => {
  for (const { events } of [audit, apple]) {
    const { limit, lookups } = describeRun(events, false);
    assert.equal(limit, 8);
    assert.equal(noteOf(limit, lookups), "The agent was stopped at its 8th request. 6 of its 7 stops brought something back.");
  }
});

test("an answer that nothing stands behind says so", () => {
  const lost = [1, 2].flatMap((n) => [call("execute_sql_query", { query: `SELECT ${n}` }), reply("execute_sql_query", "SQL Runtime failure: x")]);
  assert.equal(noteOf(null, describeRun(lost, true).lookups), "None of its 2 stops brought anything back.");
  assert.equal(noteOf(null, describeRun(lost.slice(0, 2), true).lookups), "Its one stop brought nothing back.");
  assert.equal(noteOf(null, describeRun(top5.events, false).lookups), "", "nothing to warn of");
  assert.equal(noteOf(null, []), "");
});

test("no two stops of a run share a name", () => {
  for (const { events } of [...recordings, parallel]) {
    const titles = describeRun(events, false).lookups.map((l) => l.title);
    assert.equal(new Set(titles).size, titles.length, titles.join(", "));
  }
  const titlesOf = ({ events }: Recording) => describeRun(events, false).lookups.map((l) => l.title);
  assert.equal(titlesOf(apple)[5], "Query income statements: Tax Rate For Calcs");
  assert.equal(titlesOf(apple)[7], "Search the annual report for “operational performance”");
  assert.equal(titlesOf(audit)[6], "Query reviews and movies for 6 titles");
});

test("what is different about a stop is in its name", () => {
  const titles = (...events: AgentEvent[]) => describeRun(events, true).lookups.map((l) => l.title);
  const search = (words: string) => call("retrieve_text_context", { collection_name: "movie_screenplays__x", semantic_query: words });
  assert.deepEqual(titles(search("a storm at sea"), search("a duel at dawn"), search("a duel at dawn")), [
    "Search the screenplays for “a storm at sea”",
    "Search the screenplays for “a duel at dawn”",
    "Search the screenplays for “a duel at dawn” (2)",
  ]);
  const query = (where: string) => call("execute_sql_query", { query: `SELECT COUNT(*) FROM movies ${where}` });
  assert.deepEqual(
    titles(query("WHERE year BETWEEN 1950 AND 1959"), query("WHERE year BETWEEN 1960 AND 1969"), query("WHERE year = 1994"), query("WHERE title = 'Heat'"), query("ORDER BY 1"), query("ORDER BY 2")),
    ["Query movies", "Query movies for year 1960 to 1969", "Query movies for year 1994", "Query movies for Heat", "Query movies (2)", "Query movies (3)"],
  );
});

test("a name never says the opposite of its query", () => {
  for (const where of ["title != 'Heat'", "title <> 'Heat'", "title NOT LIKE '%Heat%'", "title NOT IN ('Heat', 'Alien')"]) {
    const query = (end: string) => call("execute_sql_query", { query: `SELECT title FROM movies ${end}` });
    assert.equal(describeRun([query(""), query(`WHERE ${where}`)], true).lookups[1].title, "Query movies (2)");
  }
});

test("on the map a search goes by its words, and says where it looked", () => {
  assert.deepEqual(shortName(describeRun(quote.events, false).lookups[2]), { name: "“juror changes vote scene…”", source: "Screenplays" });
  assert.deepEqual(shortName(describeRun(top5.events, false).lookups[1]), { name: "Query movies", source: "" });
});

test("two tools that were called together get their own replies, in any order", () => {
  const together: AgentEvent = { role: "AI", content: "", tool_calls: [{ name: "list_titles", args: {} }, { name: "list_vector_collections", args: {} }] };
  const replies: AgentEvent = {
    role: "Tools",
    tool_results: [
      { name: "list_vector_collections", content: "Available vector collections: a" },
      { name: "list_titles", content: "Heat\nAlien" },
    ],
  };
  assert.deepEqual(describeRun([together, replies], true).lookups.map((l) => l.got), ["2 titles", "1 collection"]);
});

test("an answer without words is no answer", () => {
  assert.equal(describeRun([{ role: "AI", content: " \n", tool_calls: [] }], false).phase, "failed");
});

test("a film title in double quotes is not a table, and one of two conditions is not the name of a query", () => {
  const titles = (...queries: string[]) => describeRun(queries.map((query) => call("execute_sql_query", { query })), true).lookups.map((l) => l.title);
  assert.deepEqual(titles('SELECT * FROM movies WHERE title = "From Here to Eternity"'), ["Query movies"]);
  assert.deepEqual(titles('SELECT * FROM "box office" JOIN "movies" ON 1 = 1'), ["Query box office and movies"]);
  assert.deepEqual(
    titles("SELECT title FROM movies", 'SELECT title FROM movies WHERE title = "Heat"', "SELECT title FROM movies WHERE year = 1994 OR year = 1995", "SELECT title FROM movies WHERE year = 1994 AND score > 5"),
    ["Query movies", "Query movies for Heat", "Query movies (2)", "Query movies (3)"],
  );
});

test("a step of a query is not a table", () => {
  const query = "WITH ranked AS (SELECT * FROM movies), best AS (SELECT * FROM ranked) SELECT * FROM best JOIN awards ON 1 = 1";
  assert.equal(only(call("execute_sql_query", { query })).title, "Query movies and awards");
});

test("what was asked is what was sent", () => {
  for (const { events } of recordings) {
    const sent = events.flatMap((e) => (e.role === "AI" ? e.tool_calls : []));
    for (const [i, { args, sql }] of describeRun(events, false).lookups.entries()) {
      assert.deepEqual(args.map(([name]) => name), Object.keys(sent[i].args));
      assert.equal(sql, sent[i].args.query ?? null);
    }
  }
  assert.deepEqual(describeRun(quote.events, false).lookups[0].args, [["collection_name", '""']]);
});

test("calls made together share a round, and each gets its own reply", () => {
  const { rounds, lookups } = describeRun(parallel.events, false);
  assert.deepEqual(rounds.map((round) => round.lookups.length), [2, 2]);
  assert.deepEqual(lookups.map((l) => l.number), [1, 2, 3, 4]);
  assert.ok(lookups.every((l) => l.state === "done"));
  assert.deepEqual(lookups.map((l) => l.got), ["4 tables", "1 collection", "5 rows", "50 titles"]);
});

test("a tool the page does not know stays on the agent’s own lane", () => {
  const lookup = only(call("web_search", { query: "weather", limit: null }), reply("web_search", "Rain"));
  assert.equal(lookup.place, "agent");
  assert.equal(lookup.title, "Web search");
  assert.deepEqual(lookup.args, [["query", "weather"], ["limit", "null"]]);
  assert.deepEqual(lookup.result, { kind: "text", text: "Rain" });
});

test("an error from the backend ends the run as a failure", () => {
  const run = describeRun([...top5.events.slice(0, 2), { role: "System Error", content: "The model's rate limit was reached." }], false);
  assert.equal(run.phase, "failed");
  assert.equal(run.problem?.title, "The model’s rate limit was reached.");
});

test("a summary that saved nothing keeps both lengths", () => {
  const { shortened } = describeRun(apple.events, false).lookups[0];
  assert.deepEqual([shortened?.before, shortened?.after], [5785, 5806]);
});

test("quoted text in a query is not read as SQL", () => {
  assert.equal(only(call("execute_sql_query", { query: "SELECT * FROM movies WHERE title = 'Escape from New York'" })).title, "Query movies");
});

test("a column type may have brackets", () => {
  const layout = "Table: people\n  - id (INTEGER) [PRIMARY KEY]\n  - name (VARCHAR(255))\n  - Pay (USD) (REAL)\n";
  const { result } = only(call("get_database_blueprint"), reply("get_database_blueprint", layout));
  assert.deepEqual(result, { kind: "tables", tables: [{ name: "people", columns: [
    { name: "id", type: "INTEGER [PRIMARY KEY]" },
    { name: "name", type: "VARCHAR(255)" },
    { name: "Pay (USD)", type: "REAL" },
  ] }] });
});

test("an empty result is told in plain words and in the backend's, a failure in the backend's", () => {
  const search = call("retrieve_text_context", { collection_name: "movie_screenplays__x", semantic_query: "love" });
  const told = "Search execution succeeded, but no matching context chunks were found inside 'x'.";
  const empty = only(search, reply("retrieve_text_context", told));
  assert.equal(empty.state, "empty");
  assert.deepEqual(empty.result, { kind: "nothing", text: "No passage was close enough to this search.", told });
  const failed = only(call("execute_sql_query", { query: "x" }), reply("execute_sql_query", "SQL Runtime failure: near \"x\""));
  assert.equal(failed.state, "failed");
  assert.deepEqual(failed.result, { kind: "text", text: "SQL Runtime failure: near \"x\"" });
});
