"use client";

import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";

interface Props {
  label: string;
  onAsk: (prompt: string) => void;
  initial?: string;
  focused?: boolean;
  large?: boolean;
}

export function QuestionBox({ label, onAsk, initial = "", focused = false, large = false }: Props) {
  const [value, setValue] = useState(initial);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!focused || !box.current) return;
    box.current.focus();
    box.current.setSelectionRange(box.current.value.length, box.current.value.length);
    box.current.scrollTop = box.current.scrollHeight;
  }, [focused]);
  const empty = !value.trim();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (empty) return box.current?.focus();
    onAsk(value.trim());
    setValue("");
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
  };

  const type = large ? "text-[clamp(20px,2.4vw,32*var(--u))] leading-[1.3] font-medium" : "text-body";
  return (
    // All of the row takes a tap, also beside the words
    <form
      onSubmit={submit}
      onClick={({ target }) => {
        if (!(target as Element).closest("button, textarea")) box.current?.focus();
      }}
      className={`flex items-end gap-5 pointer-coarse:min-h-11 ${large ? "" : "border-b-2 border-ink pb-2 has-[textarea:focus-visible]:border-b-4 has-[textarea:focus-visible]:pb-1.5"}`}
    >
      {/* The hidden copy of the text makes the box as tall as what is typed */}
      <div
        data-value={value || label}
        className={`grid min-w-0 flex-1 after:invisible after:col-start-1 after:row-start-1 ${large ? "after:max-h-[8lh]" : "after:max-h-[4lh]"} after:overflow-hidden after:whitespace-pre-wrap after:break-words after:content-[attr(data-value)_'_'] ${type} ${large && !value ? "relative before:absolute before:top-[0.12em] before:-left-1.5 before:h-[1.02em] before:w-[3px] before:bg-ink focus-within:before:hidden" : ""}`}
      >
        <textarea
          ref={box}
          rows={1}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={onKeyDown}
          aria-label={label}
          placeholder={label}
          enterKeyHint="send"
          className="col-start-1 row-start-1 h-full w-full resize-none overflow-y-auto bg-transparent outline-none placeholder:text-quiet placeholder:opacity-100"
        />
      </div>
      <button
        type="submit"
        className={
          large
            ? "bg-ink px-6 pt-3 pb-2.5 text-[calc(19*var(--u))] leading-none font-bold text-page hover:underline hover:underline-offset-4"
            : `font-bold pointer-coarse:-m-3 pointer-coarse:p-3 ${empty ? "text-quiet" : "text-link"}`
        }
      >
        Ask
      </button>
    </form>
  );
}
