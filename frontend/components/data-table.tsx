import { type ReactNode, isValidElement } from "react";
import { Scroller } from "./scroller";

const NUMBER = /^[~≈$€£]*\s?[-−–]?\s?[\d.,]*\d\s?(%|k|m|b|bn|t|pp|x)?$/i;
const NONE = /^[–—-]?$/;
const SHORT = 14; // characters
const LONG = 60;
const NAME = 36;

function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

interface Props {
  head: ReactNode[];
  rows: ReactNode[][];
}

/** A table the model wrote. It sometimes adds a column and then fills in none of it: that one is left out. */
export function DataTable({ head, rows }: Props) {
  const kept = head.map((_, i) => !rows.length || rows.some((row) => textOf(row[i]).trim() || row.length <= i));
  const keep = (line: ReactNode[]) => line.filter((_, i) => kept[i]);
  return (
    <Scroller label="Table" squeeze>
      <PlainTable head={keep(head)} rows={rows.map(keep)} />
    </Scroller>
  );
}

/** A table with numbers set to the right. A wide, short one is turned on its side: one line per measure. */
export function PlainTable(table: Props) {
  const wide = table.head.length > 7 && table.rows.length <= 6;
  const lines = [table.head, ...table.rows];
  const [head, ...rows] = wide ? table.head.map((_, i) => lines.map((line) => line[i])) : lines;
  const kinds = head.map((_, i) => {
    const cells = rows.map((row) => textOf(row[i]).trim()).filter((cell) => !NONE.test(cell));
    if (!cells.length) return undefined;
    if (cells.every((cell) => NUMBER.test(cell))) return "number";
    if (cells.every((cell) => cell.length <= SHORT)) return "whitespace-nowrap";
    return cells.some((cell) => cell.length > LONG) ? "sentences" : undefined;
  });

  // Not a first column of sentences: on a phone it would leave no room for the others
  const keepNames = head.length > 2 && [head, ...rows].every((row) => textOf(row[0]).length <= NAME);

  return (
    <table className="data-table" data-keep-names={keepNames}>
      <thead>
        <tr>
          {head.map((cell, i) => (
            <th key={i} scope="col" className={kinds[i]}>
              {cell}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, r) => (
          <tr key={r}>
            {row.map((cell, i) => (
              // The model sometimes leaves the last cells of a row out: the text before them takes the space
              <td key={i} className={kinds[i]} colSpan={i === row.length - 1 ? head.length - i : undefined}>
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
