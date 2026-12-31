"use client";

// How the run page keeps its place while the route grows, folds and opens.

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { lessMotion, moveFocus } from "@/lib/focus";
import { CLOCK } from "@/lib/route";
import type { Run } from "@/lib/run";
import { HEADLINE } from "./answer-sign";

const MARGIN = 16; // px between something and the edge of the window
const GLIDE = { duration: 450, easing: "cubic-bezier(0.3, 0, 0.2, 1)" };

export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (changed) => {
      const media = matchMedia(query);
      media.addEventListener("change", changed);
      return () => media.removeEventListener("change", changed);
    },
    () => matchMedia(query).matches,
    () => true,
  );
}

export function useEscape(close: () => void, active: boolean) {
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.isComposing) close();
    };
    addEventListener("keydown", onKeyDown);
    return () => removeEventListener("keydown", onKeyDown);
  }, [close, active]);
}

/**
 * Folds the list of stops to a map and back, and keeps the sign from jumping while the height above it changes.
 * `glideFrom` is called before a change that pushes the sign down: it then slides there, over what has opened.
 * `fold` takes what to keep in view: the sign where it is, or its headline, which then moves there while it is uncovered.
 */
export function useFold() {
  const [folded, setFolded] = useState(false);
  const [folding, setFolding] = useState(false);
  const route = useRef<HTMLDivElement>(null);
  const sign = useRef<HTMLDivElement>(null);
  const before = useRef<number | null>(null);
  const list = useRef<{ height: number; top: number | null; land: boolean } | null>(null);

  const glideFrom = useCallback(() => {
    before.current = sign.current?.getBoundingClientRect().top ?? null;
  }, []);
  const unfold = useCallback(() => {
    glideFrom();
    setFolded(false);
  }, [glideFrom]);
  const fold = useCallback((keep: "sign" | "headline" | null) => {
    setFolded(true);
    if (!route.current) return; // the wide map, which has nothing to fold
    list.current = {
      height: route.current.offsetHeight,
      top: keep && (sign.current?.getBoundingClientRect().top ?? null),
      land: keep === "headline",
    };
    setFolding(true);
  }, []);

  useLayoutEffect(() => {
    const from = before.current;
    before.current = null;
    if (from === null || !sign.current || lessMotion()) return;
    const by = Math.max(-innerHeight, Math.min(innerHeight, from - sign.current.getBoundingClientRect().top));
    // Over the stop that has opened, whose circles and headings have layers of their own
    if (Math.abs(by) >= 1) sign.current.animate([{ translate: `0 ${by}px`, zIndex: 5 }, { translate: "0 0", zIndex: 5 }], GLIDE);
  });

  useLayoutEffect(() => {
    if (!folding || !route.current || !list.current) return;
    const { height, top: from, land } = list.current;
    const duration = lessMotion() ? 0 : GLIDE.duration;
    const since = performance.now();
    const hold = () => {
      if (from === null || !sign.current) return;
      const { top } = sign.current.getBoundingClientRect();
      let to = from;
      if (land) {
        // The headline whole, with as much of the route above it as fits
        const bottom = document.getElementById(HEADLINE)?.getBoundingClientRect().bottom ?? top;
        const goal = Math.max(2 * MARGIN, innerHeight - MARGIN - (bottom - top));
        const done = duration ? Math.min(1, (performance.now() - since) / duration) : 1;
        to = from + (goal - from) * done * done * (3 - 2 * done);
      }
      scrollBy({ top: top - to, behavior: "instant" });
    };
    const shrinking = route.current.animate([{ height: `${height}px` }, { height: `${route.current.offsetHeight}px` }], { ...GLIDE, duration });
    let frame = 0;
    const follow = () => {
      hold();
      frame = requestAnimationFrame(follow);
    };
    follow();
    shrinking.onfinish = () => {
      hold();
      setFolding(false);
    };
    return () => {
      cancelAnimationFrame(frame);
      shrinking.cancel();
    };
  }, [folding]);

  return { route, sign, folded, folding, fold, unfold, glideFrom };
}

const STRIP = 90; // px at the bottom of the window that the strip of the answer may cover
const LANES = 40; // px at the top of a narrow window that the names of the lanes cover

/** On a narrow screen the name of the pressed stop stays where the finger is, and then moves up as far as its content needs. */
export function useHeldStop(opened: number | null, sideways: boolean) {
  const pressed = useRef<number | null>(null);
  const nameOf = (number: number | null) => document.querySelector(`[data-stop="${number}"]`);
  useLayoutEffect(() => {
    const was = pressed.current;
    const name = nameOf(opened);
    pressed.current = null;
    if (sideways || was === null || !name) return;
    scrollBy({ top: name.getBoundingClientRect().top - was, behavior: "instant" });
    const bottom = name.parentElement?.getBoundingClientRect().bottom ?? 0;
    const hidden = Math.min(bottom + STRIP - innerHeight, name.getBoundingClientRect().top - MARGIN - LANES);
    if (hidden > 0) scrollBy({ top: hidden, behavior: lessMotion() ? "instant" : "smooth" });
  }, [opened, sideways]);
  return (number: number) => {
    pressed.current = nameOf(number)?.getBoundingClientRect().top ?? null;
  };
}

/** Brings a stop that was opened from the sign into view, and gives it the focus */
export function showStop(number: number, sideways: boolean) {
  const name = document.querySelector<HTMLElement>(`[data-stop="${number}"]`);
  if (!name) return;
  moveFocus(name);
  const shown = sideways ? (name.closest("ol")?.parentElement ?? name) : name;
  const above = shown.getBoundingClientRect().top - MARGIN - (sideways ? 0 : LANES);
  if (above < 0 || !sideways) scrollBy({ top: above, behavior: lessMotion() ? "instant" : "smooth" });
}

const NEAR = 120; // px from the bottom that still counts as reading along

const ROUTE = 96; // px of the route that stay above the sign on a phone, so that the line is seen to run into it

/**
 * Keeps the end of a route that runs downwards in view while it grows, unless the reader has scrolled away or opened a
 * stop. When the run is over and the list of stops `folds`, the headline of the sign lands with it (useFold). Otherwise the
 * headline comes into view here, with as much above it as fits. Where the route runs to the right, the question then
 * stands at the top of the window, and never leaves it.
 */
export function useFollow(run: Run, wide: boolean, folds: boolean, reading: boolean) {
  const end = useRef<HTMLDivElement>(null);
  const following = useRef(true);

  useEffect(() => {
    let last = scrollY;
    const onScroll = () => {
      // Only the reader scrolls up. Being far from the end is not enough: the page may just have grown.
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - NEAR) following.current = true;
      else if (scrollY < last) following.current = false;
      last = scrollY;
    };
    addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, []);

  const { phase, events } = run;
  const stops = run.lookups.length;
  useEffect(() => {
    if (wide || reading || phase !== "running") return;
    // Along with the new piece of the route, which grows for as long (route-list.tsx)
    const lasts = lessMotion() ? 0 : CLOCK.go;
    const since = performance.now();
    let missing: number | null = null; // px that were out of view before
    let frame = 0;
    const follow = () => {
      if (!following.current || !end.current) return;
      const done = lasts ? Math.min(1, (performance.now() - since) / lasts) : 1;
      const below = end.current.getBoundingClientRect().bottom + parseFloat(getComputedStyle(end.current).scrollMarginBottom) - innerHeight;
      missing ??= below;
      const by = below - missing * (1 - done);
      if (below > 0 && by > 0) scrollBy({ top: by, behavior: "instant" });
      if (done < 1) frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [phase, events, wide, reading]);

  const place = useRef({ wide, folds, reading });
  useEffect(() => {
    place.current = { wide, folds, reading };
  }, [wide, folds, reading]);

  useEffect(() => {
    if (phase === "running" || !following.current || place.current.reading) return;
    if (place.current.folds && stops) return;
    if (!place.current.wide && stops) {
      // A phone: all of the sign, as far as the end of the route leaves room for it
      const sign = document.getElementById(HEADLINE)?.closest(".sign")?.getBoundingClientRect();
      if (sign) scrollBy({ top: Math.min(sign.top - ROUTE, sign.bottom + MARGIN - innerHeight), behavior: lessMotion() ? "auto" : "smooth" });
      return;
    }
    const box = document.getElementById(HEADLINE)?.getBoundingClientRect();
    if (!box) return;
    const missing = box.bottom + MARGIN - innerHeight;
    const question = document.querySelector("h1")?.getBoundingClientRect().top ?? 0;
    const wide = place.current.wide && missing > 0;
    const top = scrollY + (wide ? question - MARGIN + 2 : Math.min(box.top - 2 * MARGIN, Math.max(missing, -scrollY)));
    scrollTo({ top, behavior: lessMotion() ? "auto" : "smooth" });
  }, [phase, stops]);

  return { end, following };
}
