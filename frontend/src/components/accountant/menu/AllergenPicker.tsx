import type { UseQueryResult } from "@tanstack/react-query";
import type { UseFormRegisterReturn } from "react-hook-form";
import { Button } from "@/components/ui/Button";
import type { ApiError } from "@/lib/axios";
import type { Allergen } from "@/types/menu";

interface AllergenPickerProps {
  query: UseQueryResult<Allergen[], ApiError>;
  dayLabel: string;
  selectedCount: number;
  disabled: boolean;
  registration: UseFormRegisterReturn;
}

/** Ô chọn nhiều dị nguyên của một ngày thực đơn (FR-MENU-03). */
export function AllergenPicker({ query, dayLabel, selectedCount, disabled, registration }: AllergenPickerProps) {
  // Không hiện được ô chọn thì mã đã gắn vẫn nằm trong form và được gửi lại khi lưu.
  const kept = selectedCount > 0 ? ` ${selectedCount} dị nguyên đã gắn cho ngày này vẫn được giữ khi lưu.` : "";

  return (
    <fieldset className="min-w-0 rounded-xl border border-border bg-background/30 p-3 sm:p-4">
      {/* float đưa legend vào trong khung thay vì nằm đè lên viền. */}
      <legend className="float-left mb-2 flex w-full flex-wrap items-center justify-between gap-2 text-sm font-semibold text-foreground">
        <span>Dị nguyên trong món<span className="sr-only"> {dayLabel}</span></span>
        <span className="rounded-full border border-brand-border bg-brand-subtle px-2.5 py-0.5 text-xs font-medium tabular-nums text-brand-text">Đã chọn {selectedCount}</span>
      </legend>
      <div className="clear-both">
        {query.data?.length ? (
          <>
            <p className="mb-3 text-xs leading-relaxed text-muted">
              Chọn mọi dị nguyên có trong các món của ngày. Nếu trùng dị ứng của trẻ, phụ huynh và nhân viên y tế sẽ nhận thông báo sau khi lưu.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {query.data.map((allergen) => (
                <label key={allergen.code} className="flex min-h-11 min-w-0 cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground transition-colors hover:border-brand-border has-checked:border-brand has-checked:bg-brand-subtle has-disabled:cursor-not-allowed has-disabled:opacity-50">
                  <input type="checkbox" {...registration} value={allergen.code} disabled={disabled}
                    className="h-4 w-4 shrink-0 cursor-pointer accent-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed" />
                  <span className="min-w-0 wrap-anywhere">{allergen.name}</span>
                </label>
              ))}
            </div>
          </>
        ) : query.isLoading ? (
          <p role="status" className="py-3 text-center text-sm text-muted">Đang tải danh mục dị nguyên…</p>
        ) : query.isError ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning-border bg-warning-bg px-3 py-2 text-sm text-foreground">
            <p className="min-w-0 flex-1 basis-48">Chưa tải được danh mục dị nguyên. {query.error.message}{kept}</p>
            <Button size="sm" variant="secondary" disabled={query.isFetching} onClick={() => { void query.refetch(); }}>Thử lại</Button>
          </div>
        ) : (
          <p className="py-3 text-center text-sm text-muted">Danh mục dị nguyên đang trống.{kept}</p>
        )}
      </div>
    </fieldset>
  );
}
