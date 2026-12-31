import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { closingWords, firstSentence, isDoubt, sentencesOf, splitAnswer, tidy } from "./answer.ts";
import { figuresIn, findWords, rowsFrom } from "./evidence.ts";
import { type AgentEvent, describeRun } from "./run.ts";
import { toEvent } from "./stream.ts";

const read = (n: number): { prompt: string; answer: string; events: AgentEvent[] } => {
  const { prompt, answer, events } = JSON.parse(readFileSync(new URL(`../../demo/replies/0${n}.json`, import.meta.url), "utf8"));
  return { prompt, answer, events: events.map(toEvent) };
};
const answerOf = (n: number) => read(n).answer;
/** The model puts no-break spaces in titles. They would only make the comparisons below hard to read. */
const recorded = (n: number) => splitAnswer(answerOf(n).replace(/[\u00A0\u202F]/g, " "), read(n).prompt);

test("a sentence does not end at a short form or an initial", () => {
  const whole = [
    "Apple Inc. had total revenue of $383.3 billion in fiscal year 2023.",
    "Dr. Strangelove has a metascore of 97.",
    "The U.S. release was in 1957.",
    "**Kramer vs. Kramer won.**",
    "The best-reviewed crime film of 1997 is L.A. Confidential, with a metascore of 91.",
    "Night of the Living Dead was directed by George A. Romero.",
    "Three films by M. Night Shyamalan are in the database.",
    "The U.S. Army appears in 14 screenplays.",
    "Samuel L. Jackson and J.J. Abrams never worked together.",
    "Warner Bros. Pictures released it.",
    "It was released in the U.S.",
  ];
  for (const sentence of whole) assert.deepEqual(firstSentence(`${sentence} The rest.`), [sentence, "The rest."]);
});

test("a plain answer leads with its first sentence", () => {
  const { title, lead, body } = splitAnswer("Apple Inc. had revenue of $383.3 billion in 2023. That is less than in 2022.");
  assert.equal(title, "");
  assert.equal(lead, "Apple Inc. had revenue of $383.3 billion in 2023.");
  assert.equal(body[0].body, "That is less than in 2022.");
  assert.equal(recorded(5).lead, "I’m unable to fulfill that request.");
});

test("a short table is the answer, and its heading only a name", () => {
  const { title, star, lead, head, body } = recorded(3);
  assert.equal(title, "Top 5 Movies by Metascore");
  assert.equal(star, "table");
  assert.equal(lead, "");
  assert.match(head[0].body, /Rear Window/);
  assert.match(body[0].body, /^All five movies/);
});

test("a quote that was asked for is the answer", () => {
  const { title, star, lead, head, body } = recorded(4);
  assert.match(title, /^Scene: The moment/);
  assert.equal(star, "quote");
  assert.equal(lead, "“I don’t think he’s guilty.”");
  assert.equal(head.at(-1)?.title, "Quoted line (short)");
  assert.match(body[0].body, /12 Angry Men screenplay/);
});

test("the first point of a conclusion leads, and the one with the bad news is on the sign too", () => {
  const { title, star, label, lead, points, claim, report } = recorded(2);
  assert.equal(title, "Bottom line");
  assert.equal(star, "points");
  assert.equal(label, "Empirical trend");
  assert.match(lead, /^Apple’s profitability and capital efficiency/);
  assert.deepEqual(points.map(({ name }) => name), ["Qualitative evidence"]);
  assert.match(points[0].text, /^No internal narrative was located/);
  assert.match(claim, /^Empirical trend: Apple’s profitability/);
  assert.equal(report[0].title, "Financial-performance snapshot (Apple Inc.)");
});

test("the point that the question names leads, and one that leans on a table above stays below that table", () => {
  const { title, star, label, lead, more, points, report } = recorded(1);
  assert.equal(title, "Quick audit summary");
  assert.equal(star, "points");
  assert.equal(label, "Cross-reference");
  assert.match(lead, /^For the Roxbury review we received three nearest-neighbor screenplay excerpts from unrelated movies/);
  assert.equal(more, "No cross-reference was performed for the “12 Monkeys” reviews.");
  assert.deepEqual(points.map(({ name }) => name), ["Vector side", "Sample data"]);
  const names = report.map((section) => section.title);
  assert.equal(names[names.indexOf("What could not be verified / was missing") + 1], "Relational side");
  assert.match(report[names.indexOf("Relational side")].body, /^All expected tables are present with the columns listed above\./);
});

const POINTS = ["Tables", "Texts", "Scores"].map((name) => `- **${name}**: ${name} were read in full. ${"There were many of them, from every year. ".repeat(3)}`).join("\n");

test("a point does not lead because the page likes it", () => {
  assert.equal(splitAnswer(POINTS, "What is in the database?").label, "Tables", "the first one, when the question names none");
  assert.equal(splitAnswer(POINTS, "Which texts are there?").label, "Texts", "the one that was asked for");
  assert.equal(splitAnswer(POINTS, "Compare the texts and the scores.").label, "Tables", "two were asked for");
  assert.equal(splitAnswer(POINTS, "What is the context of the data?").label, "Tables", "a part of another word is not the name");
  const leaning = splitAnswer(POINTS.replace("Tables were read in full.", "See the list above."), "What is in the database?");
  assert.equal(leaning.lead, "", "the first cannot lead, so all of them have the same size");
  assert.deepEqual(leaning.points.map(({ name }) => name), ["Tables", "Texts", "Scores"]);
});

test("what could not be confirmed is told from the rest", () => {
  const { points } = recorded(2);
  assert.ok(isDoubt(points[0].text));
  assert.ok(!isDoubt("Margins widened in every year, and none of them fell."));
});

test("the figures that came back are told from the ones the model worked out", () => {
  const { events, prompt, answer } = read(2);
  assert.deepEqual(figuresIn(splitAnswer(answer, prompt), describeRun(events, false).lookups), { all: 52, back: 28, stops: [3, 4, 6] });
});

test("a table is held against whole rows, so a wrong year or score shows", () => {
  const { events, answer } = read(3);
  const { lookups } = describeRun(events, false);
  assert.deepEqual(rowsFrom(splitAnswer(answer), lookups), { stop: 2, same: 5, of: 5 });
  assert.deepEqual(rowsFrom(splitAnswer(answer.replace("1972", "1973")), lookups), { stop: 2, same: 4, of: 5 });
  assert.equal(rowsFrom(splitAnswer(answer.replace(/\b100\b/g, "99")), lookups), null);
});

test("a list of equals never loses one to the headline", () => {
  const films = ["Sweet Smell of Success (1957): 100", "The Godfather (1972): 100", "Boyhood (2014): 100"];
  for (const mark of ["- ", "1. "]) {
    const list = films.map((film) => mark + film).join("\n");
    const { title, star, lead, head } = splitAnswer(`Here are the top three:\n\n${list}`);
    assert.equal(title, "Here are the top three:");
    assert.equal(star, "list");
    assert.equal(lead, "");
    assert.equal(head[0].body, list);
  }
});

test("the strip holds the answer itself, not the name of it", () => {
  assert.equal(recorded(4).claim, "“I don’t think he’s guilty.”");
  assert.equal(recorded(3).claim, "Sweet Smell of Success, The Godfather, Boyhood, Citizen Kane, Rear Window");
  assert.match(recorded(1).claim, /^Cross-reference: For the Roxbury review/);
});

test("no words are lost between the sign and the report", () => {
  const letters = (text: string) => (text.match(/[a-z0-9]/gi) ?? []).length;
  for (const n of [1, 2, 3, 4, 5]) {
    const answer = answerOf(n);
    const { title, label, lead, more, points, head, body, report } = splitAnswer(answer);
    const shown = [title, label, lead, more, ...points.flatMap(({ name, text }) => [name, text]), ...[...head, ...body, ...report].flatMap((s) => [s.title, s.body])].join(" ");
    assert.equal(letters(shown), letters(tidy(answer)), `recording ${n}`);
  }
});

test("of a model that thinks aloud, the decision at the end is shown", () => {
  assert.equal(
    closingWords("We need to audit the databases. The list_titles returned none with Roxbury. Could list all titles to see naming pattern."),
    "The list_titles returned none with Roxbury. Could list all titles to see naming pattern.",
  );
  assert.equal(closingWords("We have the list.Listing available titles to compare them with the films in the sample."), "We have the list. Listing available titles to compare them with the films in the sample.");
  assert.equal(closingWords(""), "");
  const text = "One. Two is by J.J. Abrams. Three.\n\nFour.";
  assert.equal(sentencesOf(text).join(""), text);
});

test("a quote is found where it was read, also when the model left out a pause", () => {
  const text = "7TH JUROR\nI -- don't think he's guilty.\n8TH JUROR";
  const found = findWords(text, ["“I don’t think he’s guilty.”"]);
  assert.equal(found && text.slice(...found), "I -- don't think he's guilty.");
  assert.equal(findWords(text, ["guilty"]), null, "too short to mean anything");
  assert.equal(findWords("7TH JUROR\nShe is guilty of it.", ["“He is guilty of it.”"]), null, "a part of another word");
});

// ---- answers the rules were not made for ------------------------------------------------------------

const table = (rows: number, name = "Film") =>
  `| Rank | Title | Metascore |\n|---|---|---|\n${Array.from({ length: rows }, (_, i) => `| ${i + 1} | ${name} ${"abcdefghijklmnopqrstuvwxyz"[i]} | ${99 - i} |`).join("\n")}`;
const filler = "The database holds films from 1920 to 2023, and most of them have a score, a plot and a list of writers. ".repeat(13);

/** What the answer is, what gets the large type, and the words that lead */
const answers: [what: string, markdown: string, star: string, claim: string][] = [
  ["a fact", "Rear Window was directed by Alfred Hitchcock.", "lead", "Rear Window was directed by Alfred Hitchcock."],
  ["a fact with an initial", "It was directed by Paul W.S. Anderson. He also wrote it.", "lead", "It was directed by Paul W.S. Anderson."],
  ["a number", "There are **5,412** films in the database.", "lead", "There are 5,412 films in the database."],
  ["a decimal", "The average is 57.3. That is over 5,412 films.", "lead", "The average is 57.3."],
  ["no full stop", "5,412 films", "lead", "5,412 films"],
  ["a note in a quote", "There are 5,412 films in the database.\n\n> Note: this includes films made for television.", "lead", "There are 5,412 films in the database."],
  ["a quote and its source", 'She says it at the end.\n\n> "After all, tomorrow is another day."\n\n*Source:* Gone with the Wind', "quote", '"After all, tomorrow is another day."'],
  ["a quote in italics", "**Line:**\n\n> *“Here’s looking at you, kid.”*", "quote", "“Here’s looking at you, kid.”"],
  ["a refusal", "I can’t change the database. It is read-only.", "lead", "I can’t change the database."],
  ["a question back", "Which company do you mean? The database only has Apple.", "lead", "Which company do you mean?"],
  ["nothing found", "No film matches “Roxbury 2”.", "lead", "No film matches “Roxbury 2”."],
  ["ten films", `**Top 10 Movies by Metascore**\n\n${table(10)}`, "table", "Film a, Film b"],
  ["ten films with an introduction", `## Top 10\n\nHere are the ten best:\n\n${table(10)}\n\nAll are from before 1980.`, "table", "Film a, Film b"],
  ["a sentence and then a table", `Film a leads by one point.\n\n${table(5)}`, "lead", "Film a leads by one point."],
  ["a table of long cells", `**Plots**\n\n| Title | Plot |\n|---|---|\n| Heat | ${"A thief and a detective. ".repeat(5)} |`, "lead", "Plots"],
  ["a bold sentence", "**Heat is the longest film.** It runs for 170 minutes.", "lead", "Heat is the longest film."],
  ["a warning", "**Not verified:** Heat cost about $60 million to make.", "lead", "Heat cost about $60 million to make."],
  ["a heading that is a sentence", "## Heat is the longest film.\n\nIt runs for 170 minutes.", "lead", "Heat is the longest film."],
  ["a heading that is a name", "## Longest film\n\nHeat is the longest film.", "lead", "Heat is the longest film."],
  ["a list of names", "The writers are:\n\n- Nora Ephron\n- Billy Wilder\n- Paddy Chayefsky", "list", "Nora Ephron, Billy Wilder, Paddy Chayefsky"],
  ["a numbered list", "**Steps**\n\n1. Load the data.\n2. Ask again.", "list", "Load the data. Ask again."],
  ["ticks in a list", "**Checks**\n\n- ✅ Movies table\n- ❌ Awards table", "list", "✓ Movies table, ✗ Awards table"],
  ["a long first sentence", `Revenue grew ${"in every year that the statements cover, ".repeat(6)}and margins grew with it.`, "lead", "Revenue grew in every year"],
  ["code", "Use this query:\n\n```sql\nSELECT 1\n```", "lead", "Use this query:"],
  ["a report and its conclusion", `## Data\n\n${filler}\n\n## Conclusion\n\nScores rose after 1990. Budgets did too.`, "lead", "Scores rose after 1990."],
  ["statistics that are called a summary", `Drama has the highest scores. ${filler}\n\n## Summary statistics\n\n${table(5)}\n\n## Method\n\nI queried every film.`, "lead", "Drama has the highest scores."],
  ["a summary in the middle", `Drama has the highest scores. ${filler}\n\n## Summary of the plots\n\nThey are short.\n\n## Data\n\nMore.\n\n## Method\n\nMore.`, "lead", "Drama has the highest scores."],
  ["key takeaways", `## Data\n\n${filler}\n\n**Key takeaways**\n\n- Drama scores highest.\n- Horror scores lowest.`, "lead", "Drama scores highest."],
  ["one inline conclusion", `## Data\n\n${filler}\n\n**Conclusion:** The U.S. Navy appears in four films. The Army appears in nine.`, "lead", "The U.S. Navy appears in four films."],
  ["a conclusion that points up", `## Data\n\n${filler}\n\n## Summary\n\n- **Tables**: They have the columns listed above, and ${"each of them was read in full. ".repeat(4)}\n- **Texts**: One collection was found, and ${"each of its titles was listed. ".repeat(4)}`, "points", "Texts: One collection was found"],
];

const films = "1. Sweet Smell of Success (1957), 100\n2. The Godfather (1972), 100\n3. Boyhood (2014), 100";
const others: typeof answers = [
  ["a table right under its introduction", `Here are the five best films:\n${table(5)}`, "table", "Film a, Film b"],
  ["a table right under a bold title", `**Top films**\n${table(5)}\nAll are from before 1980.`, "table", "Film a, Film b"],
  ["a list right under its introduction", `The five best films are:\n${films}`, "list", "Sweet Smell of Success (1957), 100, The Godfather"],
  ["a sentence that announces a table", `The following table shows the five best films.\n\n${table(5)}`, "table", "Film a, Film b"],
  ["a sentence that says here it is", `Here are the top films.\n\n${table(5)}`, "table", "Film a, Film b"],
  ["a table without bars at its sides", "Top films:\n\nTitle | Year\n---|---\nHeat | 1995\nAlien | 1979", "table", "Heat, Alien"],
  ["what it can do", "Here is what I can help with:\n\n### Films\n\nI can look up films.\n\n### Screenplays\n\nI can quote them.", "points", "Here is what I can help with:"],
  ["a bold number under a heading", "### Final answer\n\n**5,412**", "lead", "5,412"],
  ["forty films", `Here are the forty best films:\n\n${table(26)}\n${table(26).split("\n").slice(2).join("\n")}`, "lead", "Here are the forty best films:"],
  ["a table of long cells, and nothing else", `| Title | Plot |\n|---|---|\n| Heat | ${"A thief. ".repeat(12)} |`, "text", "Title Plot Heat"],
  ["one very long sentence", `Revenue grew ${"in every year that the statements cover, ".repeat(12)}too.`, "text", "Revenue grew"],
  ["code and nothing else", "```sql\nSELECT 1\n```", "text", "SELECT 1"],
  ["a side note and nothing else", "> Heat is not in the database.", "text", "Heat is not in the database."],
];

for (const [what, markdown, star, claim] of [...answers, ...others]) {
  test(`the largest words of ${what}`, () => {
    const answer = splitAnswer(markdown);
    assert.equal(answer.star, star);
    assert.ok(answer.claim.startsWith(claim), `the claim is: ${answer.claim}`);
    if (star === "lead") assert.ok(answer.lead.startsWith(claim), `the lead is: ${answer.lead}`);
  });
}
