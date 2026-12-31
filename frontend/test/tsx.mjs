// Lets `node --test` load components: TSX is compiled with TypeScript, and a CSS module becomes its class names.
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const root = new URL("../", import.meta.url);
const classNames = "export default new Proxy({}, { get: (_, name) => name });";

registerHooks({
  resolve(name, context, next) {
    const here = context.parentURL ?? root;
    const path = name.startsWith("@/") ? new URL(name.slice(2), root) : name.startsWith(".") ? new URL(name, here) : null;
    if (!path) return next(name, context);
    const file = ["", ".ts", ".tsx"].map((end) => fileURLToPath(path) + end).find(existsSync);
    return file ? { url: pathToFileURL(file).href, shortCircuit: true } : next(name, context);
  },
  load(url, context, next) {
    if (url.endsWith(".css")) return { format: "module", source: classNames, shortCircuit: true };
    if (!/\.tsx?$/.test(url) || url.includes("/node_modules/")) return next(url, context);
    const compilerOptions = { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2023, jsx: ts.JsxEmit.ReactJSX, verbatimModuleSyntax: false };
    return { format: "module", source: ts.transpileModule(readFileSync(fileURLToPath(url), "utf8"), { compilerOptions }).outputText, shortCircuit: true };
  },
});
