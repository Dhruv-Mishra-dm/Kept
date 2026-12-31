import { PART_LABELS, type ScorePart, type ScoreResult } from "@/domain/scoring";

const round = (n: number) => Math.round(n);

/**
 * The signature element. Each segment is as wide as what that part can earn,
 * and filled by what it did earn, so a glance shows where the marks went.
 */
export function ScoreStrip({ parts, compact }: { parts: ScorePart[]; compact?: boolean }) {
  const shown = parts.filter((p) => p.available > 0);
  if (!shown.length) return null;
  return (
    <div className="flex gap-1" role="list" aria-label="Where the marks came from">
      {shown.map((p) => (
        <div
          key={p.key}
          role="listitem"
          aria-label={`${PART_LABELS[p.key]}: ${round(p.points)} of ${round(p.available)}`}
          title={`${PART_LABELS[p.key]}: ${round(p.points)} of ${round(p.available)}`}
          className={compact ? "min-w-1" : "min-w-0 sm:min-w-20"}
          style={{ flex: `${p.available} 1 0` }}
        >
          <div className={`overflow-hidden rounded-[3px] bg-sunk ${compact ? "h-1.5" : "h-3 shadow-[inset_0_0_0_1px_var(--line)]"}`}>
            <div
              className="h-full origin-left bg-mark-fill transition-transform duration-300 ease-(--ease-out)"
              style={{ transform: `scaleX(${p.value ?? 0})` }}
            />
          </div>
          {!compact && (
            <p className="mt-1.5 hidden gap-2 text-[0.8125rem] sm:flex">
              <span className="truncate text-soft">{PART_LABELS[p.key]}</span>
              <span className="nums whitespace-nowrap">
                <b className="font-semibold text-mark">{round(p.points)}</b>
                <span className="text-soft">/{round(p.available)}</span>
              </span>
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

/** The same information as a list, for narrow screens and for a day's receipt. */
export function MarksList({ parts, className = "" }: { parts: ScorePart[]; className?: string }) {
  return (
    <dl className={className}>
      {parts.map((p) => (
        <div key={p.key} className="flex justify-between gap-4 py-1">
          <dt className={p.available ? "" : "text-soft"}>{PART_LABELS[p.key]}</dt>
          <dd className="nums">
            {p.available ? (
              <><b className="font-semibold text-mark">{round(p.points)}</b><span className="text-soft">/{round(p.available)}</span></>
            ) : (
              <span className="text-soft">not counted</span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** One sentence on what is holding the score back, if the ceiling is. */
export function CeilingNote({ result }: { result: ScoreResult }) {
  if (result.kind !== "scored" || result.base === null || result.ceiling >= 100) return null;
  if (result.ceiling === 70) return <>Nothing important is planned, so the day can reach 70 at most.</>;
  const held = result.base > result.ceiling + 0.5;
  return <>{held ? "Held at" : "Can reach"} {round(result.ceiling)} until more of the top three is done.</>;
}

