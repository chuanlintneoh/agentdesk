"use client";

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { FirstPage } from "@/components/first-page";
import { RunPage } from "@/components/run-page";
import { lessMotion } from "@/lib/focus";
import { useAgentRun, useConnected } from "@/lib/use-agent-run";

export default function Page() {
  const { id, prompt, run, ask, cancel } = useAgentRun();
  // The run is kept while the first page is shown, so that the browser's Forward button leads back to it
  const [away, setAway] = useState(false);
  const connected = useConnected(run?.phase === "running");

  // A run is a page of its own to the browser, so that its Back button leads to the questions and not off the site
  useEffect(() => {
    // After a reload there is no run to go forward to
    if (history.state?.run) history.replaceState({ ...history.state, run: false }, "");
    const onPop = () => {
      setAway(!history.state?.run);
      if (!history.state?.run) cancel();
    };
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, [cancel]);

  const askHere = (question: string) => {
    if (!history.state?.run) history.pushState({ run: true }, "");
    setAway(false);
    ask(question);
  };
  /** The marker and the words of the question go to their places on the next page. Everything else is simply there. */
  const setOut = (question: string, from?: HTMLElement | null) => {
    if (!from || !document.startViewTransition || lessMotion()) return askHere(question);
    from.dataset.moves = "question";
    document.startViewTransition(() => {
      flushSync(() => askHere(question));
      scrollTo(0, 0);
    });
  };

  if (!run || away) return <FirstPage connected={connected} returned={away} onAsk={setOut} />;
  return <RunPage key={id} prompt={prompt} run={run} connected={connected} onAsk={askHere} onCancel={cancel} onHome={() => history.back()} />;
}
