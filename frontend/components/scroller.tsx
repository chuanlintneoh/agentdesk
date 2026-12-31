"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

interface Props {
  label: string;
  className?: string;
  squeeze?: boolean;
  children: ReactNode;
}

const LITTLE = 60; // px

/**
 * A box that scrolls when its content is larger than it is. An edge fades while there is more that way
 * (globals.css), and it is a stop for the Tab key only while there is something to scroll.
 */
export function Scroller({ label, className = "", squeeze = false, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState("");
  const [scrolls, setScrolls] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let width = 0;
    const measure = () => {
      if (squeeze && el.clientWidth !== width) {
        width = el.clientWidth;
        delete el.dataset.squeezed;
        const over = el.scrollWidth - width;
        if (over > 0 && over <= LITTLE) el.dataset.squeezed = "true";
      }
      const right = el.scrollWidth - el.clientWidth;
      const down = el.scrollHeight - el.clientHeight;
      setScrolls(right > 1 || down > 1);
      setMore(`${el.scrollTop > 1 ? "up" : ""} ${right - el.scrollLeft > 1 ? "right" : ""} ${down - el.scrollTop > 1 ? "down" : ""}`.trim());
    };
    // Watches the content too: it can change while the box keeps its size
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    for (const child of el.children) observer.observe(child);
    el.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", measure);
    };
  }, [squeeze]);

  return (
    <div
      ref={box}
      className={`scroller ${className}`}
      data-more={more}
      data-scrolls={scrolls}
      {...(scrolls && { tabIndex: 0, role: "group", "aria-label": label })}
    >
      {children}
    </div>
  );
}
