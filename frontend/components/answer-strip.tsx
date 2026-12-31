"use client";

import { useEffect, useRef, useState } from "react";
import { OUTCOME } from "./answer-sign";
import { JumpLink } from "./jump-link";

export function AnswerStrip({ claim }: { claim: string }) {
  const [away, setAway] = useState(false);
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sign = document.getElementById(OUTCOME);
    if (!sign) return;
    // Only while it covers all that can be seen of the sign, or the top edge of the sign would stand out over it
    const watch = new IntersectionObserver(([entry]) => setAway(!entry.isIntersecting && entry.boundingClientRect.top > 0), {
      rootMargin: `0px 0px -${strip.current?.offsetHeight ?? 0}px`,
    });
    watch.observe(sign);
    return () => watch.disconnect();
  }, []);

  return (
    <div ref={strip} className={`fixed inset-x-0 bottom-0 z-10 ${away ? "" : "invisible"}`}>
      <JumpLink to={OUTCOME} className="sign block py-3 map:py-4 focus-visible:-outline-offset-4">
        <span className="column flex items-center justify-between gap-6 map:gap-8">
          <b className="line-clamp-2 text-[1.0625rem] leading-tight font-bold map:line-clamp-1 map:text-[calc(20*var(--u))]">{claim}</b>
          <span className="text-link shrink-0 text-note">
            <span className="hidden map:inline">Back to the answer</span>
            <span className="map:hidden">Answer</span>
          </span>
        </span>
      </JumpLink>
    </div>
  );
}
