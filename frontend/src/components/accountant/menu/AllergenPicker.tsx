import { useId, useRef, useState, type KeyboardEvent } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import type { UseFormRegisterReturn } from "react-hook-form";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { allergenNameKey, useCreateAllergen } from "@/hooks/useWeeklyMenu";
import type { ApiError } from "@/lib/axios";
import type { Allergen } from "@/types/menu";

const MAX_NAME_LENGTH = 100;

interface AllergenPickerProps {
  query: UseQueryResult<Allergen[], ApiError>;
  dayLabel: string;
  selectedCodes: string[];
  disabled: boolean;
  registration: UseFormRegisterReturn;
  /** Chọn thêm một mã cho ngày này: mục "Khác" vừa thêm, hoặc mục đã có trùng tên với tên vừa gõ. */
  onSelect: (code: string) => void;
}

/** Ô chọn nhiều thành phần gây dị ứng của một ngày thực đơn, kèm mục "Khác" để thêm thành phần chưa có (FR-MENU-03). */
export function AllergenPicker({ query, dayLabel, selectedCodes, disabled, registration, onSelect }: AllergenPickerProps) {
  const selectedCount = selectedCodes.length;
  // Không hiện được ô chọn thì mã đã gắn vẫn nằm trong form và được gửi lại khi lưu.
  const kept = selectedCount > 0 ? ` ${selectedCount} thành phần đã gắn cho ngày này vẫn được giữ khi lưu.` : "";

  return (
    <fieldset className="min-w-0 rounded-xl border border-border bg-background/30 p-3 sm:p-4">
      {/* float đưa legend vào trong khung thay vì nằm đè lên viền. */}
      <legend className="float-left mb-2 flex w-full flex-wrap items-center justify-between gap-2 text-sm font-semibold text-foreground">
        <span>Thành phần gây dị ứng trong món<span className="sr-only"> {dayLabel}</span></span>
        <span className="rounded-full border border-brand-border bg-brand-subtle px-2.5 py-0.5 text-xs font-medium tabular-nums text-brand-text">Đã chọn {selectedCount}</span>
      </legend>
      <div className="clear-both">
        {query.data?.length ? (
          <>
            <p className="mb-3 text-xs leading-relaxed text-muted">
              Chọn mọi thành phần gây dị ứng có trong các món của ngày. Nếu trùng dị ứng của trẻ, phụ huynh và nhân viên y tế sẽ nhận thông báo sau khi lưu.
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
            <OtherAllergen allergens={query.data} dayLabel={dayLabel} selectedCodes={selectedCodes}
              disabled={disabled} onSelect={onSelect} />
          </>
        ) : query.isLoading ? (
          <p role="status" className="py-3 text-center text-sm text-muted">Đang tải danh mục thành phần gây dị ứng…</p>
        ) : query.isError ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning-border bg-warning-bg px-3 py-2 text-sm text-foreground">
            <p className="min-w-0 flex-1 basis-48">Chưa tải được danh mục thành phần gây dị ứng. {query.error.message}{kept}</p>
            <Button size="sm" variant="secondary" disabled={query.isFetching} onClick={() => { void query.refetch(); }}>Thử lại</Button>
          </div>
        ) : (
          <p className="py-3 text-center text-sm text-muted">Danh mục thành phần gây dị ứng đang trống.{kept}</p>
        )}
      </div>
    </fieldset>
  );
}

interface OtherAllergenProps {
  allergens: Allergen[];
  dayLabel: string;
  selectedCodes: string[];
  disabled: boolean;
  onSelect: (code: string) => void;
}

/**
 * Mục "Khác": gõ tên thành phần chưa có trong danh mục. Tên đã có (không phân biệt hoa thường) thì chọn luôn mục đó,
 * chưa có thì thêm vào danh mục chung để lần sau chọn lại được và cảnh báo vẫn so khớp với dị ứng của trẻ (D39 mục 19).
 * Ô này nằm trong form thực đơn nên không thể là một form riêng; chỉ một ô nhập nên giữ bằng useState thay vì React Hook Form.
 */
function OtherAllergen({ allergens, dayLabel, selectedCodes, disabled, onSelect }: OtherAllergenProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const createAllergen = useCreateAllergen();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function close() {
    setOpen(false);
    setName("");
    setError("");
    createAllergen.reset();
    requestAnimationFrame(() => toggleRef.current?.focus());
  }

  function select(allergen: Allergen, message: string) {
    if (!selectedCodes.includes(allergen.code)) onSelect(allergen.code);
    setNotice(message);
    setOpen(false);
    setName("");
    setError("");
    requestAnimationFrame(() => toggleRef.current?.focus());
  }

  function add() {
    if (createAllergen.isPending) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Nhập tên thành phần gây dị ứng.");
      inputRef.current?.focus();
      return;
    }
    if (trimmed.length > MAX_NAME_LENGTH) {
      setError(`Tên thành phần gây dị ứng không được dài quá ${MAX_NAME_LENGTH} ký tự.`);
      inputRef.current?.focus();
      return;
    }
    setError("");
    const existing = allergens.find((item) => allergenNameKey(item.name) === allergenNameKey(trimmed));
    if (existing) {
      select(existing, `“${existing.name}” đã có trong danh mục và đã được chọn cho ${dayLabel}.`);
      return;
    }
    createAllergen.mutate(trimmed, {
      onSuccess: ({ allergen, created }) => select(allergen, created
        ? `Đã thêm “${allergen.name}” vào danh mục và chọn cho ${dayLabel}.`
        : `“${allergen.name}” đã có trong danh mục và đã được chọn cho ${dayLabel}.`),
      onError: (apiError) => {
        setError(apiError.message);
        inputRef.current?.focus();
      },
    });
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // Enter trong ô này không được gửi cả form thực đơn.
    if (event.key === "Enter") {
      event.preventDefault();
      add();
    } else if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
  }

  return (
    <div className="mt-3 border-t border-border pt-3">
      {/* Vùng live phải có sẵn trước khi đổi nội dung thì trình đọc màn hình mới đọc thông báo. */}
      <p role="status" className={notice ? "mb-2 text-xs text-brand-text" : "sr-only"}>{notice}</p>
      {open ? (
        <div className="space-y-2">
          <label htmlFor={inputId} className="block text-sm font-medium text-foreground">
            Khác<span className="font-normal text-muted"> — thành phần chưa có trong danh mục</span>
          </label>
          <div className="flex flex-wrap items-start gap-2">
            <div className="min-w-0 flex-1 basis-56">
              <Input ref={inputRef} id={inputId} value={name} maxLength={MAX_NAME_LENGTH} autoFocus
                disabled={disabled || createAllergen.isPending} error={error || undefined}
                aria-invalid={!!error} aria-describedby={error ? `${inputId}-error` : undefined}
                placeholder="Ví dụ: Đậu Hà Lan" onKeyDown={handleKeyDown}
                onChange={(event) => { setName(event.target.value); setError(""); setNotice(""); }} />
            </div>
            <Button size="sm" disabled={disabled} isLoading={createAllergen.isPending} onClick={add}>Thêm</Button>
            <Button size="sm" variant="secondary" disabled={createAllergen.isPending} onClick={close}>Hủy</Button>
          </div>
          {error && <p id={`${inputId}-error`} role="alert" className="text-xs text-danger">{error}</p>}
          <p className="text-xs text-muted">Thành phần thêm vào danh mục dùng chung cho mọi ngày và cho hồ sơ dị ứng của trẻ.</p>
        </div>
      ) : (
        <Button ref={toggleRef} size="sm" variant="outline" disabled={disabled}
          onClick={() => { setOpen(true); setNotice(""); }}>
          + Khác (thêm thành phần chưa có)
        </Button>
      )}
    </div>
  );
}
