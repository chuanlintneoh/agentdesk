"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CLOCK } from "./route";
import { type AgentEvent, type Problem, describeRun } from "./run";
import { backendUrl, follow } from "./stream";

const PAUSE = 30; // ms, so that one movement does not run into the next

/**
 * How long the map needs to draw an event, in ms. A local database replies faster than that. The next event then waits,
 * or nobody would see what was asked.
 */
const drawing = (event: AgentEvent) => {
  if (event.role === "Tools") return CLOCK.wait + CLOCK.back + PAUSE;
  return event.role === "AI" && event.tool_calls.length ? CLOCK.go + 200 : 0;
};

interface Asked {
  id: number;
  prompt: string;
  events: AgentEvent[];
  open: boolean;
  problem: Problem | null;
}

/** Asking again replaces the run on screen. A run that was left can still be shown again. */
export function useAgentRun() {
  const [asked, setAsked] = useState<Asked | null>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  const ask = useCallback(async (prompt: string) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setAsked((last) => ({ id: (last?.id ?? 0) + 1, prompt, events: [], open: true, problem: null }));
    const problem = await follow(prompt, {
      signal: controller.signal,
      drawing,
      onEvent: (event) => setAsked((run) => run && { ...run, events: [...run.events, event] }),
    });
    // The run may have been canceled, or replaced by another one
    if (!controller.signal.aborted) setAsked((run) => run && { ...run, open: false, problem });
  }, []);

  const cancel = useCallback(() => {
    request.current?.abort();
    setAsked((run) => run?.open ? { ...run, open: false, problem: { title: "You canceled this run.", canceled: true } } : run);
  }, []);

  const run = asked && describeRun(asked.events, asked.open, asked.problem);
  return { id: asked?.id ?? 0, prompt: asked?.prompt ?? "", run, ask, cancel };
}

/**
 * Whether the backend answers, or null while that is not known. Checked at once, then every 30 seconds, or every 5 while
 * nothing answers, and when the network or the tab comes back. Not during a run (`busy`): the stream itself shows it then,
 * and a backend at work may be slow to reply.
 */
export function useConnected(busy: boolean): boolean | null {
  const [connected, setConnected] = useState<boolean | null>(null);
  useEffect(() => {
    if (busy) return;
    let timer = 0;
    let latest = 0;
    const check = async () => {
      const mine = ++latest;
      clearTimeout(timer);
      const ok = await fetch(`${backendUrl}/health`, { signal: AbortSignal.timeout(8000) }).then((r) => r.ok, () => false);
      if (mine !== latest) return; // a newer check has started, or the page has moved on
      setConnected(ok);
      timer = window.setTimeout(check, ok ? 30_000 : 5_000);
    };
    const onVisible = () => document.visibilityState === "visible" && check();
    check();
    addEventListener("online", check);
    addEventListener("offline", check);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      latest = -1;
      clearTimeout(timer);
      removeEventListener("online", check);
      removeEventListener("offline", check);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [busy]);
  return busy && !connected ? null : connected;
}
