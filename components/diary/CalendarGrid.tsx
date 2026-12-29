import Link from "next/link";
import { calendarWeeks, formatDateKey, shiftMonth } from "@/lib/diary";

/** A month of days; the ones with moments get a small pinned heart. */
export default function CalendarGrid({ month, withPosts, hrefForMonth, today }: { month: string; withPosts: Set<string>; hrefForMonth: (m: string) => string; today: string }) {
  const weeks = calendarWeeks(month);
  return (
    <section aria-label="Calendar" className="stationery mx-auto max-w-md rounded-sm p-4">
      <div className="mb-2 flex items-center justify-between text-burgundy">
        <Link href={hrefForMonth(shiftMonth(month, -1))} aria-label="Previous month" className="px-2 py-1 hover:text-rose">‹</Link>
        <h2 className="font-serif text-lg">{formatDateKey(`${month}-01`, { month: "long", year: "numeric" })}</h2>
        <Link href={hrefForMonth(shiftMonth(month, 1))} aria-label="Next month" className="px-2 py-1 hover:text-rose">›</Link>
      </div>
      <table className="w-full table-fixed text-center text-sm text-burgundy">
        <thead><tr>{["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <th key={i} scope="col" className="pb-1 text-xs font-normal opacity-60">{d}</th>)}</tr></thead>
        <tbody>
          {weeks.map((w, i) => (
            <tr key={i}>
              {w.map((d, j) => (
                <td key={j} className="p-0.5">
                  {d ? (
                    withPosts.has(d) ? (
                      <Link href={`/diary/day/${d}`} aria-label={`${formatDateKey(d)}, has moments`} className={`relative block rounded py-1.5 font-medium hover:bg-burgundy/10 ${d === today ? "ring-1 ring-burgundy/50" : ""}`}>
                        {Number(d.slice(8))}<span aria-hidden className="absolute bottom-0 left-1/2 -translate-x-1/2 text-[8px] leading-none text-rose">●</span>
                      </Link>
                    ) : (
                      <span className={`block py-1.5 opacity-50 ${d === today ? "rounded ring-1 ring-burgundy/30" : ""}`}>{Number(d.slice(8))}</span>
                    )
                  ) : null}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
