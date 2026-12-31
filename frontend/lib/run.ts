// Turns the backend's event stream (backend/api.py) into what the page shows: rounds of lookups in plain words.

interface ToolCall {
  name: string;
  args: Record<string, unknown>;
}
interface ToolResult {
  name: string;
  content: string;
}

export type AgentEvent =
  | { role: "AI"; node_name?: string; content: string; tool_calls: ToolCall[] }
  | { role: "Tools" | "Distill"; tool_results: ToolResult[] }
  | { role: "System Error"; content: string };

/** A tool that belongs to neither source is used on the agent’s own lane */
export type Place = "database" | "documents" | "agent";

export type LookupState =
  | "running"
  | "done"
  | "empty" // it ran, and found nothing
  | "failed"
  | "skipped" // asked for, but never sent: the agent was at its limit
  | "unanswered"; // sent, but the run ended before a reply came

export interface Table {
  name: string;
  columns: { name: string; type: string }[];
}

export interface Passage {
  title: string;
  chunk: string;
  distance: string;
  text: string;
}

export type Row = Record<string, string | number | null>;

export type Result =
  | { kind: "tables"; tables: Table[] }
  | { kind: "rows"; rows: Row[] }
  /** `plain` are the same names in plain words, where the page has them */
  | { kind: "names"; names: string[]; plain?: string[] }
  | { kind: "passages"; passages: Passage[] }
  /** `told` is the reply as the model got it, `text` says the same in plain words */
  | { kind: "nothing"; text: string; told: string }
  | { kind: "text"; text: string };

export interface Lookup {
  number: number;
  tool: string;
  place: Place;
  state: LookupState;
  title: string;
  doing: string;
  did: string;
  sql: string | null;
  search: string;
  /** What the tool was called with, name by name, as sent */
  args: [name: string, value: string][];
  got: string;
  result: Result | null;
  /** Set when the backend passed on a shorter version for the model to read. `before` and `after` are characters. */
  shortened: { how: "summarized" | "cut"; text: string; before: number; after: number } | null;
}

/** One turn of the agent. More than one lookup means the model asked for them together. */
export interface Round {
  why: string;
  lookups: Lookup[];
}

export interface Problem {
  title: string;
  detail?: string;
  /** Somebody pressed Cancel. Nothing went wrong, so the page does not say it like a failure. */
  canceled?: boolean;
}

export interface Run {
  events: number;
  phase: "running" | "answered" | "failed";
  rounds: Round[];
  lookups: Lookup[];
  answer: string;
  problem: Problem | null;
  /** Which request the backend stopped the agent at, when it did. That one is never carried out. */
  limit: number | null;
}

export const wasMade = (lookup: Lookup) => lookup.state !== "skipped";

/** On the map a search goes by its words, and the place it searched stands under them */
export function shortName({ title, search }: Lookup): { name: string; source: string } {
  const [, source, name] = (search && title.match(/^Search (?:the )?(.+?) for (“.+)$/)) || [];
  return name ? { name, source: sentenceCase(source) } : { name: title, source: "" };
}

export const plural = (n: number, one: string) => `${n.toLocaleString("en")} ${one}${n === 1 ? "" : "s"}`;

const ordinal = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th"));

export const listed = (items: string[]) =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

const sentenceCase = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

const COLLECTION: Record<string, string> = {
  aapl_10k: "the annual report",
  movie_screenplays: "the screenplays",
};

/** The part after __ says how the text was split. Other collections keep their own name. */
const collectionName = (name: string) => {
  const [short] = name.split("__");
  return COLLECTION[short] ?? short.replace(/_/g, " ").trim();
};

const text = (value: unknown) => (typeof value === "string" ? value : "");

/**
 * Without what is in quotes, because a film title may have "from" in it. The model also puts titles in double quotes.
 * Right after FROM or JOIN those hold the name of a table.
 */
const unquoted = (sql: string) =>
  sql.replace(/'(?:[^']|'')*'|(\b(?:from|join)\s+)?"[^"]*"/gi, (quoted, table?: string) => (table ? quoted : "''"));

function queriedTables(sql: string): string[] {
  const words = unquoted(sql);
  const steps = new Set([...words.matchAll(/(?:\bwith(?:\s+recursive)?|,)\s+(\w+)\s+as\s*\(/gi)].map((m) => m[1]));
  const found = [...words.matchAll(/\b(?:from|join)\s+(?:"([^"]+)"|(\w+))/gi)].map((m) => m[1] ?? m[2]);
  return [...new Set(found)].filter((name) => !steps.has(name));
}

/** An empty text is shown as "", or it would look as if the page had lost it */
const shown = (value: unknown): string => {
  if (typeof value === "string") return value || '""';
  if (Array.isArray(value) && value.length) return value.map(shown).join("\n");
  return JSON.stringify(value) ?? "";
};

const FIRST_WORDS = 24; // characters

function firstWords(search: string): string {
  const line = search.replace(/\s+/g, " ").replace(/'/g, "’").trim();
  if (line.length <= FIRST_WORDS) return `“${line}”`;
  const cut = line.slice(0, FIRST_WORDS + 1).replace(/\s+\S*$/, "").replace(/[\s,.;:–-]+$/, "");
  return `“${cut}…”`;
}

type Wording = Pick<Lookup, "place" | "title" | "doing" | "did">;

const wording = (place: Place, [title, doing, did]: [string, string, string], what: string): Wording => ({
  place,
  title: `${title} ${what}`,
  doing: `${doing} ${what}`,
  did: `${did} ${what}`,
});

function describeCall(tool: string, args: Record<string, unknown>): Wording {
  switch (tool) {
    case "get_database_blueprint":
      return wording("database", ["Read", "Reading", "Read"], "the table layout");
    case "execute_sql_query":
      return wording("database", ["Query", "Querying", "Queried"], listed(queriedTables(text(args.query))).replace(/_/g, " ") || "the database");
    case "list_vector_collections":
      return wording("documents", ["List", "Listing", "Listed"], "the collections");
    case "list_titles": {
      const word = text(args.contains).trim();
      return word
        ? wording("documents", ["Find", "Finding", "Looked for"], `the title “${word}”`)
        : wording("documents", ["List", "Listing", "Listed"], "every title");
    }
    case "retrieve_text_context": {
      const collection = text(args.collection_name);
      const titles = Array.isArray(args.titles) ? args.titles.map(String) : [];
      // Apple's report is one document, so its title would only repeat the collection
      const only = titles.length > 0 && !collection.startsWith("aapl_10k") && (titles.length > 2 ? plural(titles.length, "title") : listed(titles));
      const search = text(args.semantic_query).trim();
      const where = only || collectionName(collection) || "the documents";
      return wording("documents", ["Search", "Searching", "Searched"], where + (search ? ` for ${firstWords(search)}` : ""));
    }
    default: {
      const name = tool.replace(/_/g, " ");
      const title = sentenceCase(name);
      return { place: "agent", title, doing: title, did: title };
    }
  }
}

type Reply = Pick<Lookup, "state" | "got" | "result">;

const FAILURE = /^(error|failed|sql runtime failure|security restriction|unknown title|collection '.*' has no titles)/i;

function readFailure(content: string): Reply {
  let got = "Failed";
  if (/^security/i.test(content)) got = "Refused";
  else if (/^sql/i.test(content)) got = "The query failed";
  else if (/^unknown title/i.test(content)) got = "No such title";
  return { state: "failed", got, result: { kind: "text", text: content } };
}

function readRows(content: string): Row[] | null {
  try {
    const rows: unknown = JSON.parse(content);
    return Array.isArray(rows) && rows.every((row) => row && typeof row === "object") ? rows : null;
  } catch {
    return null;
  }
}

function readTables(content: string): Table[] {
  return [...content.matchAll(/^Table: (.+)\n?((?:  - .+\n?)*)/gm)].map((m) => ({
    name: m[1].trim(),
    columns: [...m[2].matchAll(/^  - (.+?) \(((?:[^()]|\([^()]*\))*)\)( \[PRIMARY KEY\])?$/gm)].map(([, name, type, key]) => ({
      name,
      type: type + (key ?? ""),
    })),
  }));
}

function readPassages(content: string): Passage[] {
  return content
    .split(/^--- Context Block /m)
    .slice(1)
    .map((block) => {
      const head = block.match(/\[Source: (.+?) \| Chunk ID: (.+?) \| Distance: (.+?)\]/);
      const title = (head?.[1] ?? "Unknown source").replace(/(_\d+)?\.txt$/, "");
      const body = block.slice(block.indexOf("---\n") + 4).trim();
      return {
        title,
        chunk: head?.[2] ?? "",
        distance: head?.[3] ?? "",
        text: (body.startsWith(title) ? body.slice(title.length) : body)
          .replace(/[\0-\x08\x0B-\x1F\x7F]/g, "") // left over from the scanned pages
          .trim()
          .replace(/\n(\s*\n)+/g, "\n\n"),
      };
    });
}

function readReply(tool: string, content: string): Reply {
  const nothing = (got: string, sentence: string): Reply => ({ state: "empty", got, result: { kind: "nothing", text: sentence, told: content } });
  const done = (got: string, result: Result): Reply => ({ state: "done", got, result });

  if (FAILURE.test(content)) return readFailure(content);
  switch (tool) {
    case "get_database_blueprint": {
      const tables = readTables(content);
      if (!tables.length) return nothing("No tables", "The database has no tables.");
      return done(plural(tables.length, "table"), { kind: "tables", tables });
    }
    case "execute_sql_query": {
      const rows = readRows(content);
      if (rows?.length) return done(plural(rows.length, "row"), { kind: "rows", rows });
      if (rows || /result set is empty/i.test(content)) return nothing("No rows", "The query ran, and no row matched it.");
      return done("Replied", { kind: "text", text: content });
    }
    case "list_vector_collections": {
      const names = (content.split(": ")[1] ?? "").split(", ").filter((name) => name && !name.startsWith("None"));
      if (!names.length) return nothing("None", "There are no text collections.");
      return done(plural(names.length, "collection"), { kind: "names", names, plain: names.map((name) => sentenceCase(collectionName(name))) });
    }
    case "list_titles": {
      if (/^No title/.test(content)) return nothing("No match", "No title has that word in it.");
      const names = content.trim().split("\n");
      return done(plural(names.length, "title"), { kind: "names", names });
    }
    case "retrieve_text_context": {
      const passages = readPassages(content);
      if (!passages.length) return nothing("Nothing found", "No passage was close enough to this search.");
      return done(plural(passages.length, "passage"), { kind: "passages", passages });
    }
    default:
      return done("Replied", { kind: "text", text: content });
  }
}

/** What the backend sends in place of an answer when the agent is at its limit and the closing request fails too */
const GAVE_UP = /^\W*Execution Threshold Reached/i;

function selectedColumns(sql: string): string[] {
  const list = sql.match(/^\s*select\s+(?:distinct\s+)?([\s\S]+?)\sfrom\s/i)?.[1] ?? "";
  return (list.match(/(?:"[^"]*"|\([^()]*\)|[^,"()])+/g) ?? []).map((column) => column.trim().replace(/^\w+\.(?=[\w"])|"/g, ""));
}

/** What a query narrows down to: "6 titles" for `title IN (…)`, "year 1994", or the one text it names */
function wantedValues(sql: string): string {
  // "for Heat" would say the opposite of `title != 'Heat'`
  const bare = sql.replace(/'(?:[^']|'')*'|"[^"]*"/g, "''").replace(/\bis\s+not\s+null\b/gi, "");
  if (/!=|<>|\bnot\b/i.test(bare)) return "";
  // One of two conditions is not what the query is about
  const where = bare.replace(/\bbetween\s+\S+\s+and\b/gi, "").match(/\bwhere\b([\s\S]*)/i)?.[1] ?? "";
  if (/\bor\b|\band\b/i.test(where)) return "";
  const [, column, values] = sql.match(/(\w+)"?\s+in\s*\(((?:\s*(?:"[^"]*"|'[^']*'|[\d.]+)\s*,?)+)\)/i) ?? [];
  const several = values?.match(/"[^"]*"|'[^']*'|[\d.]+/g) ?? [];
  if (several.length > 1) return plural(several.length, column.toLowerCase());
  const one = several[0] ?? sql.match(/(?:=|\blike)\s*('[^']+'|"[^"]+")/i)?.[1];
  if (one) return one.replace(/^['"%]+|['"%]+$/g, "");
  const range = sql.match(/(\w+)"?\s+between\s+([\d.]+)\s+and\s+([\d.]+)/i);
  if (range) return `${range[1]} ${range[2]} to ${range[3]}`;
  const number = sql.match(/(\w+)"?\s*=\s*([\d.]+)/);
  return number ? `${number[1]} ${number[2]}` : "";
}

function difference(sql: string, earlier: string[]): string {
  const known = new Set(earlier.flatMap(selectedColumns));
  const columns = selectedColumns(sql).filter((column) => !known.has(column));
  if (columns.length && columns.length <= 2) return `: ${listed(columns)}`;
  const values = wantedValues(sql);
  return values && !earlier.some((other) => wantedValues(other) === values) ? ` for ${values}` : "";
}

/** Two stops never share a name: a later one says what is different about it, or gets a number */
function setApart(call: Wording, sql: string | null, before: Lookup[]): Wording {
  const taken = (end: string) => before.some((lookup) => lookup.title === call.title + end);
  if (!taken("")) return call;
  const earlier = before.flatMap((lookup) => (lookup.sql && lookup.title.startsWith(call.title) ? [lookup.sql] : []));
  let end = sql ? difference(sql, earlier) : "";
  for (let n = 2; taken(end); n++) end = ` (${n})`;
  return { ...call, title: call.title + end, doing: call.doing + end, did: call.did + end };
}

/**
 * The run as far as `events` goes.
 * `open` is whether more events can still come; `problem` is a failure the page saw itself, such as a lost connection.
 */
export function describeRun(events: AgentEvent[], open: boolean, problem: Problem | null = null): Run {
  const rounds: Round[] = [];
  const lookups: Lookup[] = [];
  let answer = "";
  let limit: number | null = null;
  const raw = new Map<Lookup, number>(); // the length of each reply, in characters

  for (const event of events) {
    if (event.role === "System Error") {
      problem = { title: (event.content || "The agent failed to run.").replace(/'/g, "’") };
    } else if (event.role === "AI" && event.tool_calls.length) {
      const first = lookups.length;
      for (const { name, args } of event.tool_calls) {
        const sql = name === "execute_sql_query" && typeof args.query === "string" ? args.query : null;
        lookups.push({
          number: lookups.length + 1,
          tool: name,
          state: "running",
          got: "",
          result: null,
          shortened: null,
          sql,
          search: name === "retrieve_text_context" ? text(args.semantic_query).trim() : "",
          args: Object.entries(args).map(([key, value]) => [key, shown(value)]),
          ...setApart(describeCall(name, args), sql, lookups),
        });
      }
      rounds.push({ why: event.content, lookups: lookups.slice(first) });
    } else if (event.role === "Tools") {
      // Results carry the tool's name but no call id. They arrive in the order the calls were made.
      const waiting = rounds.at(-1)?.lookups ?? [];
      for (const reply of event.tool_results) {
        const lookup = waiting.find((l) => l.tool === reply.name && l.state === "running");
        if (!lookup) continue;
        Object.assign(lookup, readReply(lookup.tool, reply.content));
        raw.set(lookup, reply.content.length);
      }
    } else if (event.role === "Distill") {
      const reply = event.tool_results[0];
      const lookup = lookups.findLast((l) => l.tool === reply?.name && l.state !== "running");
      if (reply && lookup) {
        const how = reply.content.startsWith("[TRUNCATED") ? "cut" : "summarized";
        lookup.shortened = {
          how,
          text: reply.content.replace(/^\[(DISTILLED|TRUNCATED)[^\]]*\]:\s*/, ""),
          before: raw.get(lookup) ?? 0,
          after: reply.content.length,
        };
      }
    } else if (event.role === "AI" && event.content.trim()) {
      // At the limit the backend closes the run without making the stops it was asked for last
      if (event.node_name === "circuit_breaker") limit = rounds.length;
      if (limit && GAVE_UP.test(event.content)) {
        problem = {
          title: "The agent reached its limit before it had an answer.",
          detail: `It was stopped at its ${ordinal(limit)} request. Ask for less at once, or try again.`,
        };
      } else answer = event.content;
    }
  }

  // An answer that has arrived stays, whatever happens to the connection after it
  if (answer) problem = null;
  else if (!problem && !open) problem = { title: "The run ended without an answer.", detail: "Ask again, or ask for less at once." };
  const phase = problem ? "failed" : answer ? "answered" : "running";
  if (phase !== "running") {
    for (const lookup of lookups) {
      if (lookup.state !== "running") continue;
      Object.assign(lookup, limit ? { state: "skipped", got: `Not sent: limit of ${limit} reached` } : { state: "unanswered", got: "No reply" });
    }
  }
  return { events: events.length, phase, rounds, lookups, answer, problem, limit };
}

/** What the reader has to know before believing the answer: that the run was cut short, or that nothing came back */
export function limitNote(limit: number | null, lookups: Lookup[]): string {
  const made = lookups.filter(wasMade).length;
  const back = lookups.filter(({ state }) => state === "done").length;
  if (!made || (limit === null && back)) return "";
  const stopped = limit === null ? "" : `The agent was stopped at its ${ordinal(limit)} request. `;
  if (made === 1) return `${stopped}Its one stop brought ${back ? "something" : "nothing"} back.`;
  return stopped + (back === made ? `All ${made} stops brought something back.` : `${back || "None"}\u00A0of its ${made}\u00A0stops brought ${back ? "something" : "anything"} back.`);
}
