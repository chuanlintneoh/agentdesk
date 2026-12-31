"use client";

import { useEffect, useState } from "react";
import type { Section } from "@/lib/answer";
import { JumpLink } from "./jump-link";
import styles from "./report-nav.module.css";

export function ReportNav({ answer, parts }: { answer: string; parts: Section[] }) {
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    const measure = () => {
      const passed = parts.filter(({ id }) => {
        const top = document.getElementById(id)?.getBoundingClientRect().top;
        return top !== undefined && top < innerHeight * 0.35;
      });
      const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
      setCurrent((atEnd ? parts.at(-1) : passed.at(-1))?.id ?? null);
    };
    addEventListener("scroll", measure, { passive: true });
    return () => removeEventListener("scroll", measure);
  }, [parts]);

  return (
    <nav
      aria-label="Parts of the report"
      className="top-0 mb-12 self-start text-note lg:sticky lg:-my-8 lg:max-h-dvh lg:overflow-y-auto lg:py-8 lg:pr-2 lg:-ml-1 lg:pl-1"
    >
      <ul className={styles.parts}>
        <li>
          <JumpLink to={answer}>The answer</JumpLink>
        </li>
        {parts.map(({ id, title }) => (
          <li key={id}>
            <JumpLink to={id} aria-current={current === id ? "location" : undefined}>
              {title}
            </JumpLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
