// Splits the model's markdown answer into what goes on the sign, largest words first, and the full report.
// The wording is never changed. answer.test.ts has answers to try the rules on.

export interface Section {
  id: string;
  title: string;
  /** A bold line ending in a colon introduces the next few lines. It is not a heading. */
  isLabel: boolean;
  body: string;
}

export interface Answer {
  /** What the model called its answer. A name, not the answer, so it is set small. */
  title: string;
  /** The bold words in front of the first sentence: "Empirical trend", or "Not verified" */
  label: string;
  /** The largest words, when they are one sentence or a quote */
  lead: string;
  star: "lead" | "quote" | "table" | "list" | "points" | "text";
  /** The rest of the point that leads */
  more: string;
  /** Points that each have a name. One of them may be the lead. These are the others. */
  points: { name: string; text: string }[];
  /** What else goes on the sign: the words that lead up to a quote, or the table, list or text itself */
  head: Section[];
  /** What follows the largest words */
  body: Section[];
  report: Section[];
  /** Whether the sign shows a conclusion from the end of the report */
  moved: boolean;
  /** The answer in a line or two, to hold a stop against */
  claim: string;
  /** Words of the answer that a stop may have brought back as they are: the quote, or the names in a table */
  evidence: string[];
  /** The table that is the answer, without its heads */
  rows: string[][];
}

const SHORT_ANSWER = 1200; // characters: about one screen on the sign
const LONGEST_QUOTE = 160;
const LONGEST_LEAD = 320; // characters: anything longer is a paragraph, not a headline
const LONG_POINT = 90;
const MOST_ROWS = 25;
const CONCLUSION = /\b(summary|bottom line|conclusions?|key take-?aways?|in short)\b/i;

const YES = /[✅✔]\uFE0F?/gu;
const NO = /[❌✖]\uFE0F?/gu;

/** Tick emoji. Alone in a cell of a table they say yes or no. A heading does without them. Elsewhere they become plain marks. */
function untick(line: string): string {
  if (/^\s*\|/.test(line)) {
    const cell = (mark: RegExp, word: string) => (text: string) =>
      text.replace(new RegExp(`(\\|\\s*)(?:${mark.source})(?=\\s*(?:\\||\\())`, "gu"), `$1${word}`);
    line = cell(NO, "No")(cell(YES, "Yes")(line));
  }
  if (/^\s*(#|\*\*[^*]+\*\*:?\s*$)/.test(line)) return line.replace(YES, "").replace(NO, "").replace(/^(\s*(?:#+|\*\*))\s+/, (_, mark) => (mark.includes("#") ? `${mark} ` : mark));
  return line.replace(YES, "✓").replace(NO, "✗");
}

const UNDER_HEAD = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const startsTable = (line: string, next = "") => line.includes("|") && next.includes("|") && UNDER_HEAD.test(next);

/** Markdown allows a table without the bars at its sides. With them, a line of a table can be told from a sentence. */
function closeRows(lines: string[]): string[] {
  let inTable = false;
  return lines.map((line, i) => {
    inTable = startsTable(line, lines[i + 1]) || (inTable && line.includes("|"));
    if (!inTable) return line;
    const row = line.trim();
    return `${row.startsWith("|") ? "" : "| "}${row}${row.endsWith("|") ? "" : " |"}`;
  });
}

/** Overpass has no non-breaking hyphen, and a narrow space closes up in a headline */
export const tidy = (markdown: string) =>
  closeRows(
    markdown
      .replace(/\r\n/g, "\n")
      .replace(/\u2011/g, "-")
      .replace(/\u202F/g, "\u00A0")
      .replace(/<br\s*\/?>/gi, " ")
      .split("\n"),
  )
    .map(untick)
    .join("\n");

const plain = (markdown: string) =>
  markdown
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\*\*|`/g, "")
    .replace(/\*(\S[^*]*)\*/g, "$1")
    .trim();

type Kind = "table" | "list" | "quote" | "heading" | "code" | "text";
const kindOf = (line: string): Kind => {
  if (/^\s*\|/.test(line)) return "table";
  if (/^\s*([-*+]|\d+[.)])\s/.test(line)) return "list";
  if (/^\s*>/.test(line)) return "quote";
  if (/^#{1,6}\s/.test(line)) return "heading";
  return line.trimStart().startsWith("```") ? "code" : "text";
};

/**
 * Whether a line begins a block without a blank line in front of it. The model often writes "Here they are:" and the
 * table on the next line. Plain text after a list or a quote still belongs to it.
 */
function opensBlock(kind: Kind, before: Kind): boolean {
  if (kind === before) return kind === "heading";
  if (before === "table" || before === "heading") return true;
  return kind !== "text" && before === "text";
}

function blocksOf(markdown: string): string[] {
  const blocks: string[][] = [];
  let before: Kind | null = null; // null: a blank line
  let fenced = false;
  for (const line of markdown.split("\n")) {
    const kind = fenced ? "code" : kindOf(line);
    if (!line.trim() && !fenced) before = null;
    else {
      if (before === null || (!fenced && opensBlock(kind, before))) blocks.push([]);
      blocks[blocks.length - 1].push(line);
      before = kind === "text" && (before === "list" || before === "quote") ? before : kind;
    }
    if (line.trimStart().startsWith("```")) {
      fenced = !fenced;
      if (!fenced) before = null;
    }
  }
  return blocks.map((lines) => lines.join("\n"));
}
const joined = (blocks: string[]) => blocks.filter(Boolean).join("\n\n");

/** The title a block carries, if it is a heading, a bold line on its own, or "**Conclusion:** text" */
function headingOf(block: string): { title: string; isLabel: boolean; rest: string } | null {
  const [first, ...others] = block.split("\n");
  const rest = others.join("\n");
  const hash = first.match(/^#{1,6}\s+(.+?)\s*#*\s*$/);
  if (hash) return { title: plain(hash[1]), isLabel: false, rest };
  const bold = first.match(/^\*\*([^*]+)\*\*:?\s*$/);
  if (bold) return { title: plain(bold[1]).replace(/:$/, ""), isLabel: /:\**:?\s*$/.test(first), rest };
  const inline = first.match(/^\*\*([^*]+?):?\*\*:?\s+(.+)$/);
  if (inline && CONCLUSION.test(inline[1])) return { title: inline[1], isLabel: false, rest: `${inline[2]}\n${rest}` };
  return null;
}

function sectionsOf(markdown: string): Section[] {
  const sections: Section[] = [];
  const add = (title: string, isLabel: boolean, body: string) =>
    sections.push({ id: `part-${sections.length + 1}`, title, isLabel, body });
  for (const block of blocksOf(markdown)) {
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(block)) continue; // a horizontal rule: space does that job here
    const heading = headingOf(block);
    if (heading) add(heading.title, heading.isLabel, heading.rest);
    else if (sections.length) sections[sections.length - 1].body += `\n\n${block}`;
    else add("", false, block);
  }
  // "**5,412**" at the very end is not a heading with nothing under it. It is what the heading before it announced.
  const [last, before] = [sections.at(-1), sections.at(-2)];
  if (last && before && /^\*\*/.test(blocksOf(markdown).at(-1) ?? "") && !last.isLabel && !last.body.trim()) {
    sections.pop();
    before.body = joined([before.body, `**${last.title}**`]);
  }
  return sections;
}

const segmenter = new Intl.Segmenter("en", { granularity: "sentence" });
/** The browser takes these for the end of a sentence when a name follows */
const SHORT_FORM =
  /(^|[\s(“"*])(Dr|Mr|Mrs|Ms|Prof|St|Jr|Sr|Gen|Col|Capt|Sgt|Lt|Mt|Ft|Vol|No|vs|approx|Inc|Corp|Ltd|Co|Bros|e\.g|i\.e)\.\s*$/;
/** "Samuel L.", "J.J.", "L.A.", "the U.S." */
const INITIALS = /(^|[^\p{L}\p{N}])(\p{Lu}\.)+\s*$/u;
/** After initials these begin a new sentence. A name does not start with them. */
const OPENER = /^(The|This|That|These|Those|It|Its|In|He|She|They|We|You|However|But|There|All|Both)\b/;

export function sentencesOf(text: string): string[] {
  const found: string[] = [];
  let open = "";
  // The model sometimes forgets the space: "…in the collection.Listing the titles"
  const parts = text.split(/(?<=\p{Ll}{2}[.!?])(?=\p{Lu}\p{Ll})/u).flatMap((part) => [...segmenter.segment(part)].map((s) => s.segment));
  for (const [i, part] of parts.entries()) {
    open += part;
    const next = parts[i + 1] ?? "";
    if (next && (SHORT_FORM.test(open) || (INITIALS.test(open) && !OPENER.test(next)))) continue;
    found.push(open);
    open = "";
  }
  return open ? [...found, open] : found;
}

export function firstSentence(paragraph: string): [string, string] {
  const line = paragraph.replace(/\s*\n\s*/g, " ").trim();
  let end = sentencesOf(line)[0]?.length ?? 0;
  end += line.slice(end).match(/^[*_”"’)]+/)?.[0].length ?? 0;
  return [line.slice(0, end).trim(), line.slice(end).trim()];
}

const CLOSING = { least: 60, most: 280 }; // characters

/** The last two sentences or so. A model that thinks aloud repeats the task first, and decides at the end. */
export function closingWords(text: string): string {
  let closing = "";
  for (const [n, sentence] of sentencesOf(text.trim()).reverse().entries()) {
    const longer = `${sentence.trim()} ${closing}`.trim();
    if (closing && (longer.length > CLOSING.most || (n >= 2 && closing.length >= CLOSING.least))) break;
    closing = longer;
  }
  return closing.replace(/\s+/g, " ");
}

const isTable = (block: string) => block.trimStart().startsWith("|");
const isList = (block: string) => /^\s*([-*+]|\d+[.)])\s/.test(block);
const isParagraph = (block: string) => !/^\s*(\||>|```|[-*+]\s|\d+[.)]\s)/.test(block);
/** A quote in quotation marks was asked for. Without them it is a side note. */
const isQuote = (block: string) => /^\s*>\s*[*_]*[“"„«‘]/.test(block) && block.length <= LONGEST_QUOTE;
/** "The columns listed above" says nothing on its own */
const POINTS_ELSEWHERE =
  /\b(listed|shown|described|mentioned|given|outlined|summari[sz]ed|see|as) (above|below)\b|\b(table|list|columns|figures|numbers) (above|below)\b|\b(above|following) (table|list|columns|figures|numbers)\b/i;
const hasWords = (text: string) => /[\p{L}\p{N}]/u.test(text);
const canLead = (sentence: string) => hasWords(sentence) && sentence.length <= LONGEST_LEAD && !POINTS_ELSEWHERE.test(sentence) && !sentence.endsWith(":");

const INTRODUCES = /^(here|below|these are|the (following|table)|see)\b/i;
/** "Here they are:" or "The table below shows the top five." It announces the block after it, and is not the answer. */
function introduces(block: string, next = ""): boolean {
  if (!isParagraph(block) || headingOf(block)) return false;
  if (block.trimEnd().endsWith(":")) return next !== "";
  const [sentence, more] = firstSentence(block);
  return !more && (isTable(next) || isList(next)) && (INTRODUCES.test(sentence) || POINTS_ELSEWHERE.test(sentence));
}

function isGlance(block: string): boolean {
  const lines = block.trim().split("\n");
  const cells = lines[0].split("|").length - 2;
  return cells <= 5 && lines.length <= MOST_ROWS + 2 && lines.every((line) => line.replace(/[\s|-]+/g, " ").length <= 70);
}

/** Near the end, and in sentences. "Summary statistics" is a table with a name. */
function isConclusion(sections: Section[], i: number): boolean {
  const { title, body } = sections[i];
  const after = sections.slice(i + 1).filter((s) => s.title && !s.isLabel).length;
  const blocks = blocksOf(body);
  return i > 0 && after <= 1 && CONCLUSION.test(title) && blocks.length > 0 && !isTable(blocks[0]) && /[.!?][*_”"’)]*\s*$/m.test(blocks[0]);
}

/**
 * Takes the first sentence, if it can stand alone. Of a list, only the first point of the model's own conclusion can:
 * anywhere else the points are equals, and making one of them the headline would be the page's choice.
 */
function takeLead(body: string, concludes: boolean): Pick<Answer, "label" | "lead"> & { body: string } | null {
  const [block, ...others] = blocksOf(body);
  if (!block) return null;
  let text = block;
  let list = "";
  if (!isParagraph(block)) {
    const [first, ...items] = block.split(/\n(?=[-*+]\s)/);
    if (!concludes || !/^[-*+]\s/.test(first) || /\n\s*([-*+]|\d+[.)])\s/.test(first)) return null;
    text = first.replace(/^[-*+]\s+/, "");
    list = items.length === 1 ? items[0].replace(/^[-*+]\s+/, "") : items.join("\n"); // one point alone is not a list
  }
  const [sentence, after] = firstSentence(text);
  if (!canLead(sentence)) return null;
  const [, label = "", news = sentence] = sentence.match(/^\*\*([^*]+?)(?::\*\*|\*\*:)\s+(.+)$/) ?? [];
  return { label: plain(label), lead: plain(news), body: joined([after, list, ...others]) };
}

const itemsOf = (list: string) => list.split(/\n+(?=(?:[-*+]|\d+[.)])\s)/).map((item) => item.replace(/^\s*([-*+]|\d+[.)])\s+/, "").trim());

type Point = Answer["points"][number];

function pointsOf(list: string): Point[] {
  const items = itemsOf(list);
  if (items.length < 2 || list.length / items.length <= LONG_POINT) return [];
  const points = items.map((item) => item.match(/^\*\*([^*]+?):?\*\*:?\s+([\s\S]+)$/)).map((m) => ({ name: plain(m?.[1] ?? ""), text: m?.[2] ?? "" }));
  return points.every(({ name }) => name) ? points : [];
}

/** Whether the question has these words in it: "Cross-reference" in "…and cross-reference their themes" */
function isNamedIn(question: string, name: string): boolean {
  const words = (text: string) => ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()}`;
  return hasWords(name) && words(question).includes(words(name));
}

/**
 * The point that the question names leads, if there is exactly one. Otherwise the first does, if it can stand alone.
 * Without either, all points stay equal: choosing a later one would be the page's choice.
 */
function leadingPoint(points: Point[], question: string): { label: string; lead: string; more: string; others: Point[] } | null {
  const named = points.filter(({ name }) => isNamedIn(question, name));
  for (const point of [...(named.length === 1 ? named : []), points[0]]) {
    const [block = "", ...rest] = blocksOf(point?.text ?? "");
    const [sentence, more] = isParagraph(block) ? firstSentence(block) : ["", ""];
    if (canLead(sentence)) return { label: point.name, lead: plain(sentence), more: joined([more, ...rest]), others: points.filter((p) => p !== point) };
  }
  return null;
}

/** "We cannot confirm whether…" The reader needs this beside the news, on every screen. */
export const isDoubt = (text: string) =>
  /\b(cannot|can’t|can't|could not|couldn’t|couldn't|unable to|not possible to|was not|were not|is not|not) (be )?(confirm|verif|corroborat|establish|determin|contrast|compar)/i.test(text);

const standsAlone = (items: string[]) => items.map((item) => firstSentence(item)[0]).find(canLead);

const cellsOf = (table: string) => table.trim().split("\n").slice(2).map((row) => row.split("|").slice(1, -1).map(plain));

/** The rows of every table in these parts of the answer */
export const tablesIn = (sections: Section[]) => sections.flatMap(({ body }) => blocksOf(body).filter(isTable).map(cellsOf));

/** The first column of a table that is not made of numbers: the films of a top five */
function namesIn(rows: string[][]): string[] {
  const column = rows[0]?.findIndex((_, i) => rows.every((row) => /\p{L}/u.test(row[i] ?? ""))) ?? -1;
  return column < 0 ? [] : rows.map((row) => row[column]);
}

interface Report {
  parts: Section[];
  /** Where the conclusion stood in it */
  at: number;
}

function compose(title: string, sections: Section[], concludes: boolean, { parts: report, at: place }: Report, question: string): Answer {
  const [first, ...others] = sections;
  const blocks = blocksOf(first.body);
  const claim = title || plain(firstSentence(blocks.find(isParagraph) ?? "")[0]);
  const none = { title, report, claim, label: "", lead: "", more: "", points: [], evidence: [], rows: [], moved: concludes };
  const after = (section: Section, rest: string[]) => ({ ...section, id: `${section.id}-rest`, title: "", body: joined(rest) });

  const at = sections.findIndex((s) => blocksOf(s.body).some(isQuote));
  if (at >= 0) {
    const around = blocksOf(sections[at].body);
    const quote = around.findIndex(isQuote);
    const words = plain(around[quote].replace(/^\s*>\s?/gm, "").replace(/\s+/g, " "));
    return {
      ...none,
      star: "quote",
      lead: words,
      claim: words,
      evidence: [words],
      head: [...sections.slice(0, at), { ...sections[at], body: joined(around.slice(0, quote)) }].filter((s) => s.title || s.body.trim()),
      body: [after(sections[at], around.slice(quote + 1)), ...sections.slice(at + 1)],
    };
  }

  // "Here they are:" may stand in front of a table or a list
  const start = blocks.length > 1 && introduces(blocks[0], blocks[1]) ? 1 : 0;
  if (!first.title && blocks[start] && isTable(blocks[start]) && isGlance(blocks[start])) {
    const rows = cellsOf(blocks[start]);
    const names = namesIn(rows);
    return {
      ...none,
      star: "table",
      claim: names.join(", ") || claim || plain(blocks[start].split("\n")[2] ?? "").split("|").map((cell) => cell.trim()).filter(Boolean).join(", "),
      evidence: names,
      rows,
      head: [{ ...first, body: joined(blocks.slice(0, start + 1)) }],
      body: [after(first, blocks.slice(start + 1)), ...others],
    };
  }

  // A list whose first point cannot speak for the rest stays whole, in its order
  const end = blocks.findIndex((block, i) => i >= start && !isList(block));
  const list = joined(blocks.slice(start, end < 0 ? undefined : end));
  const all = !first.title && !start && list.length <= SHORT_ANSWER ? pointsOf(list) : [];
  // The conclusion moves up to the sign. "The columns listed above" would then be below it, so that point stays behind.
  const leaning = concludes ? all.filter(({ text }) => POINTS_ELSEWHERE.test(text)) : [];
  const stays = leaning.length < all.length ? leaning : [];
  const named = all.filter((point) => !stays.includes(point));
  if (stays.length) {
    const left = stays.map((point, i): Section => ({ id: `${first.id}-stays-${i + 1}`, title: point.name, isLabel: false, body: point.text }));
    none.report = [...report.slice(0, place), ...left, ...report.slice(place)];
  }

  const leading = leadingPoint(named, question);
  if (leading) {
    const { label, lead, more, others: points } = leading;
    const body = [after(first, end < 0 ? [] : blocks.slice(end)), ...others];
    return { ...none, star: "points", label, lead, more, points, claim: `${label}: ${lead}`, head: [], body };
  }

  const taken = first.title || named.length ? null : takeLead(first.body, concludes);
  if (taken) {
    const { label, lead, body } = taken;
    return { ...none, star: "lead", label, lead, claim: lead, head: [], body: [{ ...first, body }, ...others] };
  }

  if (!first.title && list && list.length <= SHORT_ANSWER) {
    const items = itemsOf(list);
    const long = list.length / items.length > LONG_POINT;
    return {
      ...none,
      star: named.length ? "points" : "list",
      points: named,
      claim: plain((long && standsAlone(items)) || items.join(/[.!?]$/.test(items[0]) ? " " : ", ")),
      head: named.length ? [] : [{ ...first, body: joined([...blocks.slice(0, start), list]) }],
      body: [after(first, end < 0 ? [] : blocks.slice(end)), ...others],
    };
  }

  // "Here is what I can help with:" and then a few short parts, each under its own heading
  const parts = first.title || !first.body.trim() ? sections : others;
  const spare = parts === others ? blocks : [];
  if (spare.length <= 1 && parts.length > 1 && parts.every((s) => s.title && s.body.trim()) && lengthOf(parts) <= SHORT_ANSWER) {
    const intro = plain(spare[0] ?? "");
    return {
      ...none,
      title: title && intro ? title : "",
      lead: intro || title,
      claim: title || intro || parts[0].title,
      star: "points",
      points: parts.map((s) => ({ name: s.title, text: s.body })),
      head: [],
      body: [],
    };
  }

  // Nothing here was made to be a headline. The sign is never empty, so what stands first goes on it.
  if (title) return { ...none, title: "", lead: title, star: "lead", head: [], body: sections };
  const opening = joined([first.title && `**${first.title}**`, blocks[0]]);
  const [sentence, more] = firstSentence(blocks[0] ?? "");
  if (blocks[0] && isParagraph(blocks[0]) && !first.title && hasWords(sentence) && sentence.length <= LONGEST_LEAD)
    return { ...none, star: "lead", lead: plain(sentence), claim: plain(sentence), head: [], body: [after(first, [more, ...blocks.slice(1)]), ...others] };
  return {
    ...none,
    star: "text",
    claim: claim || first.title || plain(opening.replace(/```\w*/g, "")).replace(/[|>#\s-]+/g, " ").trim(),
    head: [{ ...first, title: "", body: opening }],
    body: [after(first, blocks.slice(1)), ...others],
  };
}

const lengthOf = (sections: Section[]) => sections.reduce((sum, { title, body }) => sum + title.length + body.length, 0);

/** `question` is what was asked, as it was sent */
export function splitAnswer(markdown: string, question = ""): Answer {
  const sections = sectionsOf(tidy(markdown).trim());
  const nothing: Answer = { title: "", label: "", lead: "", star: "lead", more: "", points: [], claim: "", evidence: [], rows: [], head: [], body: [], report: [], moved: false };
  if (!sections.length) return nothing;
  const [opening] = sections;

  // Short: all of it goes on the sign
  if (markdown.length <= SHORT_ANSWER) {
    let title = opening.title;
    let introduced = false;
    if (title) opening.title = "";
    else {
      // "Here are the top five:" and a sentence before a quote introduce the answer
      const [block, ...rest] = blocksOf(opening.body);
      const [sentence, after] = firstSentence(block);
      const quoted = sections.some((s) => blocksOf(s.body).some(isQuote));
      if (isParagraph(block) && sentence.length <= LONGEST_LEAD && (quoted || (!after && introduces(block, rest[0])))) {
        introduced = true;
        title = plain(sentence);
        opening.body = joined([after, ...rest]);
      }
    }
    if (!introduced && /[.!?]$/.test(title) && !sections.some((s) => blocksOf(s.body).some(isQuote)))
      return { ...nothing, lead: title, claim: title, body: sections };
    return compose(title, sections, false, { parts: [], at: 0 }, question);
  }

  // Long, with a conclusion of its own: that goes on the sign. The report keeps everything else, in its order.
  const conclusion = sections.findLast((_, i) => isConclusion(sections, i));
  if (conclusion) {
    const isShown = (s: Section) => s !== conclusion && Boolean(s.title || s.body.trim());
    const at = sections.slice(0, sections.indexOf(conclusion)).filter(isShown).length;
    return compose(conclusion.title, [{ ...conclusion, title: "" }], true, { parts: sections.filter(isShown), at }, question);
  }

  // Long, without one: the opening goes on the sign, up to its first table
  const blocks = blocksOf(opening.body);
  const table = blocks.findIndex(isTable);
  const cut = table >= 0 && table < 3 ? table + 1 : 3;
  const rest = joined(blocks.slice(cut));
  const report = sections.slice(1);
  if (rest) report.unshift({ ...opening, id: `${opening.id}-rest`, title: "", body: rest });
  return compose(opening.title, [{ ...opening, title: "", body: joined(blocks.slice(0, cut)) }], false, { parts: report, at: 0 }, question);
}
