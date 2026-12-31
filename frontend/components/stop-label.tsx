import { type Lookup, shortName } from "@/lib/run";

interface Props {
  lookup: Lookup;
  open: boolean;
  hot?: boolean;
  /** While the agent works, the names are only faintly underlined. When it is done, they are the links to its evidence. */
  working: boolean;
  onHot?: (number: number | null) => void;
  onToggle: (number: number) => void;
}

export function StopLabel({ lookup, open, hot = false, working, onHot, onToggle }: Props) {
  const { name, source } = shortName(lookup);
  const got = lookup.state === "running" ? "Asking" : lookup.got;
  return (
    <button
      type="button"
      data-stop={lookup.number}
      aria-expanded={open}
      onClick={() => onToggle(lookup.number)}
      onPointerEnter={() => onHot?.(lookup.number)}
      onPointerLeave={() => onHot?.(null)}
      className="group relative text-left text-note leading-[1.25]"
    >
      <b
        className={`block font-bold text-balance break-words underline underline-offset-3 group-hover:decoration-ink group-hover:decoration-[3px] group-focus-visible:decoration-ink ${open || hot ? "decoration-ink decoration-[3px]" : `${working ? "decoration-rail" : "decoration-ink"} decoration-1`}`}
      >
        {source && <span className="sr-only">Search for </span>}
        {name}
      </b>
      <span className="block text-balance text-quiet">{source && lookup.state !== "skipped" ? `${source}: ${got.charAt(0).toLowerCase()}${got.slice(1)}` : got}</span>
    </button>
  );
}
