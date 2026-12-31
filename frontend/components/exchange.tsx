import type { ReactNode } from "react";
import { sameWords } from "@/lib/evidence";
import { type Lookup, type Result, type Row, plural } from "@/lib/run";
import { Passages } from "./passages";
import { PlainTable } from "./data-table";
import styles from "./live.module.css";
import { Scroller } from "./scroller";

export function Asked({ lookup: { sql, args } }: { lookup: Lookup }) {
  if (sql) return <Sql query={sql} />;
  if (!args.length) return <p>Called without arguments.</p>;
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-1">
      {args.map(([name, value]) => (
        <div key={name} className="contents">
          <dt className="text-quiet">{name}</dt>
          <dd className="break-words whitespace-pre-line">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

// Quoted text comes first, so that a title with "from" in it stays on its line
const CLAUSE = /("[^"]*"|'[^']*')|\s+(?=(?:from|where|(?:left |right |inner |outer |cross )*join|group by|having|order by|limit|union)\b)/gi;
const TOKEN =
  /("[^"]*"|'[^']*')|\b(select|distinct|from|where|left|right|inner|outer|cross|join|on|and|or|not|in|is|null|like|between|as|group|order|by|having|limit|offset|union|all|asc|desc|case|when|then|else|end)\b/gi;

/** SQL with its keywords in bold. A query written on one line gets a line per clause. */
function Sql({ query }: { query: string }) {
  const lines = query.includes("\n") ? query : query.replace(CLAUSE, (_, quoted?: string) => quoted ?? "\n");
  const parts: ReactNode[] = [];
  let from = 0;
  for (const match of lines.matchAll(TOKEN)) {
    if (!match[2]) continue; // quoted text: a column may be named "Order"
    parts.push(lines.slice(from, match.index), <b key={match.index}>{match[2]}</b>);
    from = match.index + match[2].length;
  }
  return (
    <p className="break-words whitespace-pre-wrap">
      {parts}
      {lines.slice(from)}
    </p>
  );
}

const MOST_ROWS = 50;

export function Reply({ result, evidence }: { result: Result; evidence: string[] }) {
  switch (result.kind) {
    case "rows":
      return (
        <>
          <RowsTable rows={result.rows.slice(0, MOST_ROWS)} evidence={evidence} />
          <More count={result.rows.length - MOST_ROWS} of="row" />
        </>
      );
    case "tables":
      return (
        <dl>
          {result.tables.map((table) => (
            <div key={table.name} className="mb-4">
              <dt className="font-bold">
                {table.name} <span className="font-normal text-quiet">{plural(table.columns.length, "column")}</span>
              </dt>
              <dd>
                {table.columns.map(({ name, type }, i) => (
                  <span key={name}>
                    {i > 0 && ", "}
                    {name} <span className="text-quiet">{type.toLowerCase()}</span>
                  </span>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      );
    case "names":
      return <Names names={result.names} />;
    case "passages":
      return <Passages passages={result.passages} evidence={evidence} />;
    case "nothing":
      return (
        <div className="max-w-[34em]">
          <p>{result.text}</p>
          <p className="mt-3 text-quiet">The model was told: {result.told}</p>
        </div>
      );
    case "text":
      return <p className="max-w-[34em] whitespace-pre-wrap">{result.text}</p>;
  }
}

/** The documents were cut into passages in the middle of words. At a glance, "llot. We agreed" would look like a fault of the page. */
function fromWholeWord(text: string): string {
  const line = text.replace(/\s+/g, " ").trim();
  return /^\p{Ll}/u.test(line) ? `…${line.replace(/^\S+ [.,;:!?] |^\S+ /, "")}` : line;
}

const GLIMPSE = { rows: 5, columns: 5, tables: 4, names: 12, passages: 3 };

export function Glimpse({ result }: { result: Result }) {
  switch (result.kind) {
    case "rows": {
      const all = Object.keys(result.rows[0]);
      const columns = all.slice(0, GLIMPSE.columns);
      const rows = result.rows.slice(0, GLIMPSE.rows).map((row) => Object.fromEntries(columns.map((c) => [c, row[c]])));
      return (
        <div className={styles.lines}>
          <Scroller label="Start of the result">
            <RowsTable rows={rows} />
          </Scroller>
          <More count={result.rows.length - GLIMPSE.rows} of="row" />
          <More count={all.length - GLIMPSE.columns} of="column" />
        </div>
      );
    }
    case "tables":
      return (
        <>
          <dl>
            {result.tables.slice(0, GLIMPSE.tables).map((table) => (
              <div key={table.name} className="mb-3">
                <dt className="font-bold">
                  {table.name} <span className="font-normal text-quiet">{plural(table.columns.length, "column")}</span>
                </dt>
                <dd className="line-clamp-1 text-quiet">{table.columns.map(({ name }) => name).join(", ")}</dd>
              </div>
            ))}
          </dl>
          <More count={result.tables.length - GLIMPSE.tables} of="table" />
        </>
      );
    case "names":
      return (
        <>
          <Names names={(result.plain ?? result.names).slice(0, GLIMPSE.names)} />
          <More count={result.names.length - GLIMPSE.names} of="title" />
        </>
      );
    case "passages":
      return (
        <>
          {result.passages.slice(0, GLIMPSE.passages).map((passage, i) => (
            <figure key={i} className="mb-3">
              <figcaption className="font-bold">{passage.title}</figcaption>
              <p className="line-clamp-2 max-w-[34em] text-quiet">{fromWholeWord(passage.text)}</p>
            </figure>
          ))}
          <More count={result.passages.length - GLIMPSE.passages} of="passage" />
        </>
      );
    case "nothing":
    case "text":
      return <p className="line-clamp-4 max-w-[34em] text-quiet">{result.text}</p>;
  }
}

function More({ count, of }: { count: number; of: string }) {
  return count > 0 ? <p className="mt-2 text-quiet">And {plural(count, `more ${of}`)}</p> : null;
}

function Names({ names }: { names: string[] }) {
  return (
    <ul className={names.length > 8 ? "columns-2 gap-8 sm:columns-3" : ""}>
      {names.map((name) => (
        <li key={name} className="break-inside-avoid break-words">
          {name}
        </li>
      ))}
    </ul>
  );
}

function RowsTable({ rows, evidence = [] }: { rows: Row[]; evidence?: string[] }) {
  const columns = Object.keys(rows[0]);
  const show = (value: unknown, column: string) => {
    if (value === null || value === undefined) return "–";
    // An id is a name made of digits, not an amount
    if (typeof value === "number" && !/(^|_|imdb)id$/i.test(column) && Number.isInteger(value) && Math.abs(value) > 9999) return value.toLocaleString("en");
    const words = String(value);
    return typeof value === "string" && evidence.some((phrase) => sameWords(phrase, words)) ? <mark>{words}</mark> : words;
  };
  return <PlainTable head={columns} rows={rows.map((row) => columns.map((column) => show(row[column], column)))} />;
}
