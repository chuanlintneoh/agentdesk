import type { Metadata, Viewport } from "next";
import { InlineScript } from "@/components/inline-script";
import "@fontsource-variable/overpass/wght.css";
import "@fontsource-variable/overpass/wght-italic.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "AgentDesk",
  description:
    "Ask a question about a SQL database and a library of documents, and watch where the agent looks for the answer.",
};

export const viewport: Viewport = { colorScheme: "light dark" };

// Runs before the first paint, so the page never flashes in the wrong mode. Follows the system until the user picks.
const applyTheme = `{
  const root = document.documentElement, dark = matchMedia("(prefers-color-scheme: dark)");
  const picked = () => { try { return localStorage.getItem("theme") } catch { return null } };
  const apply = () => { root.dataset.theme = picked() || (dark.matches ? "dark" : "light") };
  apply();
  dark.addEventListener("change", apply);
}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <InlineScript code={applyTheme} />
      </head>
      <body>{children}</body>
    </html>
  );
}
