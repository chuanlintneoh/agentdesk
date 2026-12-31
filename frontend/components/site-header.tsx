"use client";

function toggleTheme() {
  const root = document.documentElement;
  const next = root.dataset.theme === "dark" ? "light" : "dark";
  root.dataset.theme = next;
  try {
    localStorage.setItem("theme", next);
  } catch {
    // Storage is blocked: the choice lasts until the page is closed
  }
}

interface Props {
  connected: boolean | null;
  onHome?: () => void;
}

export function SiteHeader({ connected, onHome }: Props) {
  return (
    <header className="flex items-center justify-between gap-5 whitespace-nowrap pt-5.5 text-note [@media(max-height:779px)]:pt-4">
      {onHome ? (
        <button type="button" onClick={onHome} className="text-[calc(20*var(--u))] font-bold" title="Ask a new question">
          AgentDesk
        </button>
      ) : (
        <span className="text-[calc(20*var(--u))] font-bold">AgentDesk</span>
      )}
      <div className="flex items-baseline gap-5 map:gap-6">
        {/* On a phone there is no room for it beside the links, and the sign says it as well */}
        <span role="status" className={`font-bold ${onHome ? "max-map:sr-only" : ""}`}>
          {connected === false && "Not connected"}
        </span>
        {onHome && (
          <button type="button" onClick={onHome} className="text-link">
            All questions
          </button>
        )}
        {/* Both words are in the page and CSS shows one, because the server cannot know which mode is on */}
        <button type="button" onClick={toggleTheme} className="text-link">
          <span className="dark:hidden">Dark</span>
          <span className="hidden dark:inline">Light</span>
          <span className="sr-only"> mode</span>
        </button>
      </div>
    </header>
  );
}
