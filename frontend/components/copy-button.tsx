"use client";

import { useEffect, useState } from "react";

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [said, setSaid] = useState("");
  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(""), 2000);
    return () => clearTimeout(timer);
  }, [said]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text); // over plain http there is no clipboard, and this throws
      setSaid("Copied");
    } catch {
      setSaid("The browser did not allow copying");
    }
  };
  return (
    <button type="button" onClick={copy} className="text-link text-note">
      <span aria-live="polite">{said || label}</span>
    </button>
  );
}
