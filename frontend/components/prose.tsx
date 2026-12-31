import Markdown, { type MarkdownToJSX, RuleType } from "markdown-to-jsx/react";
import { DataTable } from "./data-table";

const options: MarkdownToJSX.Options = {
  disableParsingRawHTML: true,
  forceBlock: true,
  wrapper: "div",
  forceWrapper: true,
  renderRule(next, node, renderChildren, state) {
    // An image is described, never fetched. A document could make the model write a link that carries data to a stranger.
    if (node.type === RuleType.image) return <em key={state.key}>Image: {node.alt || "no description"}</em>;
    if (node.type !== RuleType.table) return next();
    const cells = (row: MarkdownToJSX.ASTNode[][]) => row.map((cell) => renderChildren(cell, state));
    return <DataTable key={state.key} head={cells(node.header)} rows={node.cells.map(cells)} />;
  },
};

export function Prose({ children }: { children: string }) {
  return (
    <Markdown options={options} className="prose">
      {children}
    </Markdown>
  );
}
