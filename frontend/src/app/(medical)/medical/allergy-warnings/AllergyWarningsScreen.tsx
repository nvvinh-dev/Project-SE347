"use client";

import { useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { LinkButton } from "@/components/ui/LinkButton";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { StatusMessage } from "@/components/ui/StatusMessage";
import { useAllergens } from "@/hooks/useWeeklyMenu";
import { currentMenuWeek, formatMenuDate, getWeekStart, MENU_DAYS, shiftMenuDate } from "@/lib/menu";
import { useAllergyWarnings } from "../_lib/useMedicalAllergies";

function warningWeekStart(value: string) {
  const start = getWeekStart(value);
  // Cả bảy ngày phải nằm trong miền ngày hợp lệ của máy chủ.
  return start && shiftMenuDate(start, 6) !== start ? start : null;
}

export function AllergyWarningsScreen() {
  const editingByKeyboard = useRef(false);
  // ?week=yyyy-MM-dd (từ thông báo thực đơn trùng dị ứng) chọn tuần ban đầu; thiếu hoặc sai thì về tuần này.
  const weekParam = useSearchParams().get("week");
  const [week, setWeek] = useState(() => (weekParam && warningWeekStart(weekParam)) || currentMenuWeek());
  const query = useAllergyWarnings(week);
  const catalog = useAllergens();
  const { register, setValue, handleSubmit, formState: { errors } } = useForm<{ date: string }>({ defaultValues: { date: week }, mode: "onChange" });
  const dateField = register("date", { required: "Chọn một ngày trong tuần.", validate: (value) => Boolean(warningWeekStart(value)) || "Chọn ngày thuộc một tuần có đủ bảy ngày hợp lệ." });
  function selectWeek(value: string) {
    const start = warningWeekStart(value);
    if (!start) return;
    editingByKeyboard.current = false;
    setWeek(start);
    setValue("date", start, { shouldValidate: true });
  }
  const allergenName = (code: string) => catalog.data?.find((item) => item.code === code)?.name ?? code;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return <div className="w-full min-w-0 space-y-4 sm:space-y-5">
    <PageHeader title="Cảnh báo dị ứng tuần" description="Xem trẻ có thành phần gây dị ứng trùng thực đơn theo từng ngày trong tuần của toàn trường">
      <LinkButton href="/medical/health-notes" variant="primary">Lưu ý sức khỏe và thành phần gây dị ứng</LinkButton>
    </PageHeader>
    <section aria-label="Chọn tuần cảnh báo" className="space-y-3 rounded-xl border border-border bg-card p-4 sm:p-5">
      <form onSubmit={(event) => { void handleSubmit(({ date }) => selectWeek(date))(event); }} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
        <FormField id="allergy-week" label="Chọn ngày trong tuần" error={errors.date?.message} className="min-w-0">
          <Input id="allergy-week" type="date" min="0001-01-01" max="9999-12-26" {...dateField} className="min-h-11"
            onChange={(event) => { void dateField.onChange(event); if (!editingByKeyboard.current) selectWeek(event.currentTarget.value); }}
            onPointerDown={() => { editingByKeyboard.current = false; }}
            onBlur={(event) => { void dateField.onBlur(event); selectWeek(event.currentTarget.value); }}
            onKeyDown={(event) => {
              if (event.key === "Enter") { event.preventDefault(); selectWeek(event.currentTarget.value); }
              else if (event.key === "Escape") { editingByKeyboard.current = false; setValue("date", week, { shouldValidate: true }); }
              else if (event.key !== "Tab" && !event.ctrlKey && !event.metaKey && !event.altKey) editingByKeyboard.current = true;
            }} />
        </FormField>
        <div role="group" aria-label="Chuyển tuần" className="col-span-2 row-start-2 flex min-w-0 flex-wrap justify-between gap-1 sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:justify-start sm:gap-2">
          <Button variant="secondary" size="sm" className="min-h-11" disabled={shiftMenuDate(week, -7) === week} onClick={() => selectWeek(shiftMenuDate(week, -7))}>Tuần trước</Button>
          <Button variant="secondary" size="sm" className="min-h-11" onClick={() => selectWeek(currentMenuWeek())}>Tuần này</Button>
          <Button variant="secondary" size="sm" className="min-h-11" disabled={!warningWeekStart(shiftMenuDate(week, 7)) || shiftMenuDate(week, 7) === week} onClick={() => selectWeek(shiftMenuDate(week, 7))}>Tuần sau</Button>
        </div>
        <Button variant="secondary" size="sm" className="col-start-2 row-start-1 h-11 w-11 shrink-0 p-0 sm:col-start-3 sm:w-auto sm:px-3" disabled={query.isFetching || catalog.isFetching}
          aria-label="Tải lại" title="Tải lại" aria-busy={query.isFetching || catalog.isFetching} onClick={() => { void query.refetch(); void catalog.refetch(); }}>
          <svg aria-hidden="true" className={`h-4 w-4 shrink-0 ${query.isFetching || catalog.isFetching ? "animate-spin" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M20 7v5h-5M4 17v-5h5M6.1 7a7 7 0 0 1 11.55-1.3L20 8M4 16l2.35 2.3A7 7 0 0 0 17.9 17" />
          </svg>
          <span className="hidden sm:inline">Tải lại</span>
        </Button>
      </form>
      <p className="text-xs leading-relaxed text-muted">Trạng thái xác nhận được tính từ dữ liệu hiện tại. Khi thực đơn hoặc thành phần gây dị ứng của trẻ thay đổi, tải lại để xem cảnh báo mới nhất.</p>
    </section>
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-foreground">Cảnh báo theo ngày</p>
        <p aria-live="polite" className="ml-auto inline-flex flex-wrap items-center justify-end gap-x-2 gap-y-1 rounded-lg border border-brand-border bg-brand-subtle px-3 py-2 text-xs">
          <span className="font-semibold text-brand-text tabular-nums">{formatMenuDate(week)} – {formatMenuDate(shiftMenuDate(week, 6))}</span>
        </p>
      </div>
    {catalog.isError && <StatusMessage status="error" title="Không thể tải tên thành phần gây dị ứng" message={catalog.error.message} onRetry={() => { void catalog.refetch(); }} />}
    {query.isPending ? <StatusMessage status="loading" title="Đang tải cảnh báo dị ứng tuần..." />
      : query.isError ? <StatusMessage status="error" title="Không thể tải cảnh báo tuần" message={query.error.message} onRetry={() => { void query.refetch(); }} />
      : !query.data?.length ? <StatusMessage status="empty" title="Tuần đã chọn chưa có thực đơn" message="Chọn tuần khác để xem cảnh báo dị ứng." />
      : <div aria-busy={query.isFetching} className="space-y-4">
        {MENU_DAYS.map((day) => {
          const date = shiftMenuDate(week, day.value - 1);
          const entry = query.data.find((item) => item.date === date);
          return <section key={date} aria-label={`${day.label} ${formatMenuDate(date)}`} className="min-w-0 space-y-3 rounded-xl border border-border bg-card p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-foreground">{day.label} · {formatMenuDate(date)}</h2>
              {entry && entry.children.length > 0 && <p className="text-xs text-muted">{entry.children.length} trẻ có cảnh báo</p>}
            </div>
            {!entry || entry.children.length === 0 ? <p className="rounded-lg bg-background px-3 py-2 text-sm text-muted">
              {entry ? "Không có cảnh báo dị ứng trong ngày." : "Chưa có thực đơn cho ngày này."}
            </p>
              : <ul className={`grid min-w-0 gap-3 ${entry.children.length > 1 ? "md:grid-cols-2" : ""}`}>
                {entry.children.map((child) => <li key={child.childId} className={`min-w-0 space-y-2 rounded-xl border p-3 sm:p-4 ${child.isAcknowledged || date > today ? "border-border bg-background/30" : "border-danger-border bg-danger-bg"}`}>
                  <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                    <h3 className="min-w-0 flex-1 basis-40 break-words text-sm font-semibold text-foreground [overflow-wrap:anywhere]">{child.childFullName}</h3>
                    <span className={`text-xs font-semibold ${child.isAcknowledged ? "text-success" : date > today ? "text-muted" : "text-danger"}`}>{child.isAcknowledged ? "Đã xác nhận" : "Chưa xác nhận"}</span>
                  </div>
                  <p className="break-words text-sm leading-relaxed text-foreground [overflow-wrap:anywhere]">Thành phần gây dị ứng trùng: {child.matchedAllergenCodes.map(allergenName).join(", ")}</p>
                </li>)}
              </ul>}
          </section>;
        })}
      </div>}
    </div>
  </div>;
}
