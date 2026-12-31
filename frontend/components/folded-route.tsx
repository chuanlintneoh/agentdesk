import { endOf, legsOf } from "@/lib/route";
import type { Run } from "@/lib/run";
import { LaneNames, Lanes, RouteGlyph } from "./route-glyph";
import styles from "./folded-route.module.css";

export function FoldedRoute({ run, onUnfold }: { run: Run; onUnfold: () => void }) {
  const answered = run.phase === "answered";
  const end = endOf(run);
  const map = (
    <>
      <span className="flex gap-3">
        <LaneNames className={styles.names} />
        <RouteGlyph route={legsOf(run)} end={end === "sign" || end === "open" ? "on" : end} className={styles.glyph} />
      </span>
      {answered && (
        <span className={styles.onward} aria-hidden="true">
          <svg className={styles.lanes} viewBox="0 0 1 48" preserveAspectRatio="none">
            <Lanes width={1} />
          </svg>
          <svg className={styles.corner}>
            <path d="M0 0H3984L3998 14V1000" fill="none" stroke="var(--ink)" strokeWidth={4} strokeLinejoin="round" />
          </svg>
        </span>
      )}
    </>
  );
  if (!run.lookups.length)
    return (
      <div className={`${styles.map} relative pb-6`}>
        {map}
        <p className="mt-3 text-note text-quiet">{answered ? "Answered without looking anything up" : "No stops were made"}</p>
      </div>
    );
  return (
    <button type="button" aria-expanded={false} onClick={onUnfold} className={`${styles.map} relative block w-full pb-6 text-left text-note`}>
      {map}
      <span className="text-link mt-3 inline-block">Show the stops</span>
    </button>
  );
}
