import { formatMenuDate, MENU_DAYS, MENU_MEALS, parseMenuMeals, shiftMenuDate } from "@/lib/menu";
import { cn } from "@/lib/utils";
import type { MenuEntryResponse } from "@/types/menu";

interface WeeklyMenuViewProps {
  week: string;
  entries: MenuEntryResponse[];
  /** Tên con đang chọn; không có thì chỉ hiện thực đơn, không đối chiếu dị ứng. */
  childName?: string;
  /** Mã → tên thành phần gây dị ứng; thiếu mã thì hiện chính mã đó. */
  allergenNames: ReadonlyMap<string, string>;
}

const WarningIcon = () => (
  <svg aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3m0 4h.01M10.29 3.86 1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
  </svg>
);

export function WeeklyMenuView({ week, entries, childName, allergenNames }: WeeklyMenuViewProps) {
  const nameOf = (code: string) => allergenNames.get(code) ?? code;
  // matchedAllergenCodes null/thiếu: API không đối chiếu (không có childId) nên không kết luận gì.
  const compared = !!childName && entries.every((entry) => Array.isArray(entry.matchedAllergenCodes));
  const matchedDays = compared
    ? MENU_DAYS.filter((day) => entries.some((entry) => entry.dayOfWeek === day.value && entry.matchedAllergenCodes?.length))
    : [];

  return (
    <div className="space-y-4">
      {compared && (
        matchedDays.length > 0 ? (
          <div role="status" className="flex items-start gap-3 rounded-xl border border-danger-border bg-danger-bg px-4 py-3 text-sm text-red-700">
            <WarningIcon />
            <p className="min-w-0 [overflow-wrap:anywhere]">
              <strong className="font-semibold">Có {matchedDays.length} ngày trùng thành phần gây dị ứng của {childName}:</strong>{" "}
              {matchedDays.map((day) => day.label).join(", ")}. Các ngày này được đánh dấu đỏ bên dưới.
            </p>
          </div>
        ) : (
          <div role="status" className="flex items-start gap-3 rounded-xl border border-brand-border bg-brand-subtle px-4 py-3 text-sm text-brand-text">
            <svg aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75}>
              <circle cx="12" cy="12" r="9" /><path strokeLinecap="round" strokeLinejoin="round" d="m8.5 12.5 2.5 2.5 4.5-5" />
            </svg>
            <p className="min-w-0 [overflow-wrap:anywhere]">Tuần này không có ngày nào trùng thành phần gây dị ứng của {childName}.</p>
          </div>
        )
      )}
      <section aria-label="Thực đơn các ngày trong tuần" className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
        <div aria-hidden="true" className="hidden grid-cols-[8rem_repeat(3,minmax(0,1fr))] gap-5 border-b border-brand-border bg-brand-subtle px-5 py-4 text-center text-sm font-semibold text-brand-text md:grid">
          <span>Ngày</span>
          {MENU_MEALS.map((meal) => <span key={meal.key}>{meal.label}</span>)}
        </div>
        <div className="divide-y divide-border">
          {MENU_DAYS.map((day, index) => {
            const date = shiftMenuDate(week, index);
            const entry = entries.find((item) => item.dayOfWeek === day.value);
            const meals = entry ? parseMenuMeals(entry.description) : null;
            const contained = entry?.allergenCodes ?? [];
            const matched = entry?.matchedAllergenCodes ?? [];
            const isMatched = matched.length > 0;

            return (
              <article key={day.value} aria-labelledby={`parent-menu-day-${day.value}`}
                className={cn("grid items-center gap-4 px-4 py-5 md:grid-cols-[8rem_repeat(3,minmax(0,1fr))] md:gap-5 md:px-5",
                  isMatched && "border-l-4 border-l-danger bg-danger-bg/40")}>
                <div className="flex flex-col items-center gap-1 text-center">
                  <h2 id={`parent-menu-day-${day.value}`} className="font-semibold text-foreground">{day.label}</h2>
                  <time dateTime={date} className="text-sm tabular-nums text-muted">{formatMenuDate(date)}</time>
                </div>
                {!entry || !entry.description.trim() ? (
                  <p className="rounded-lg bg-background/60 px-3 py-2 text-center text-sm text-muted md:col-span-3">Chưa có thực đơn</p>
                ) : meals?.legacyDescription ? (
                  // Văn bản cũ chưa chia bữa: giữ nguyên, không tự gán thành Bữa sáng.
                  <p className="min-w-0 text-center whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed text-foreground md:col-span-3">{entry.description}</p>
                ) : (
                  MENU_MEALS.map((meal) => (
                    <div key={meal.key} className="min-w-0 rounded-xl bg-background/40 p-3 text-center md:rounded-none md:bg-transparent md:p-0">
                      <h3 className="mb-1 text-xs font-semibold text-brand-text md:sr-only">{meal.label}</h3>
                      <p className={`whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed ${meals?.[meal.key].trim() ? "text-foreground" : "text-muted"}`}>
                        {meals?.[meal.key].trim() || "Chưa có thực đơn"}
                      </p>
                    </div>
                  ))
                )}
                {contained.length > 0 && (
                  <div className="min-w-0 md:col-span-4">
                    {isMatched && (
                      <p className="mb-2 flex items-start gap-2 rounded-lg border border-danger-border bg-danger-bg px-3 py-2 text-sm font-medium text-red-700 [overflow-wrap:anywhere]">
                        <WarningIcon />
                        <span>Trùng thành phần gây dị ứng của {childName}: {matched.map(nameOf).join(", ")}</span>
                      </p>
                    )}
                    <ul aria-label={`Thành phần gây dị ứng trong món ${day.label}`} className="flex flex-wrap items-center justify-center gap-1.5">
                      <li aria-hidden="true" className="text-xs text-muted">Món có chứa:</li>
                      {contained.map((code) => {
                        const hit = matched.includes(code);
                        return (
                          <li key={code} className={cn("max-w-full rounded-full border px-2.5 py-0.5 text-xs font-medium [overflow-wrap:anywhere]",
                            hit ? "border-danger bg-danger-bg text-red-700" : "border-border bg-background text-muted")}>
                            {hit && <span className="sr-only">Trùng: </span>}{nameOf(code)}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
