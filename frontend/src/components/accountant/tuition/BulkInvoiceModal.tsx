"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { StatusMessage } from "@/components/ui/StatusMessage";
import { Textarea } from "@/components/ui/Textarea";
import { useClasses } from "@/hooks/useClasses";
import { useCreateBulkInvoices, usePreviewBulkInvoices } from "@/hooks/useTuition";
import {
  defaultInvoiceDescription,
  formatAmountInput,
  formatCurrency,
  INVOICE_DESCRIPTION_MAX,
  parseAmountInput,
  validateAmountInput,
  validateInvoiceDescription,
} from "@/lib/tuition";
import { cn } from "@/lib/utils";
import type { ApiError } from "@/lib/axios";
import type {
  BulkInvoiceRequest,
  BulkInvoiceScopeType,
  BulkInvoiceSkippedChild,
  TuitionFeeResponse,
} from "@/types/tuition";
import { TuitionModal } from "./TuitionModal";

interface BulkFormValues {
  tuitionFeeId: string;
  scopeType: BulkInvoiceScopeType | "";
  classId?: string;
  gradeLevelId?: string;
  amount: string;
  description: string;
}

const SCOPES: { value: BulkInvoiceScopeType; label: string }[] = [
  { value: "class", label: "Một lớp" },
  { value: "gradeLevel", label: "Một khối" },
  { value: "school", label: "Toàn trường" },
];

const SKIP_REASONS: Record<BulkInvoiceSkippedChild["reason"], string> = {
  DuplicateDescription: "Đã có hóa đơn cùng mô tả",
};

/** null khi form chưa đủ dữ liệu hợp lệ để gửi. */
function toRequest(values: Partial<BulkFormValues>): BulkInvoiceRequest | null {
  const { tuitionFeeId, scopeType: type } = values;
  const amount = parseAmountInput(values.amount ?? "");
  const description = values.description?.trim();
  const id = type === "class" ? values.classId : type === "gradeLevel" ? values.gradeLevelId : undefined;
  if (!tuitionFeeId || !type || amount === null || !description || (type !== "school" && !id)) return null;
  return { tuitionFeeId, amount, description, scope: id ? { type, id } : { type } };
}

function ServerError({ error, note }: { error: ApiError; note?: string }) {
  const lines = error.errors?.length ? error.errors : [error.message];
  return (
    <div className="space-y-1 rounded-lg border border-danger-border bg-danger-bg p-3 text-sm text-danger [overflow-wrap:anywhere]">
      {lines.length > 1
        ? <ul className="list-disc space-y-1 pl-4">{lines.map((line, index) => <li key={index}>{line}</li>)}</ul>
        : <p>{lines[0]}</p>}
      {note && <p className="text-xs text-foreground">{note}</p>}
    </div>
  );
}

function CountTile({ label, value, tone }: { label: string; value: number; tone: "brand" | "warning" | "muted" }) {
  return (
    <div className={cn(
      "rounded-xl border p-3",
      tone === "brand" && "border-brand-border bg-brand-subtle text-brand-text",
      tone === "warning" && "border-warning-border bg-warning-bg text-amber-800",
      tone === "muted" && "border-border bg-background text-muted",
    )}>
      <dt className="text-xs font-medium">{label}</dt>
      <dd className="mt-0.5 text-2xl font-semibold tabular-nums">{value} <span className="text-sm font-medium">trẻ</span></dd>
    </div>
  );
}

function SkippedList({ skipped }: { skipped: BulkInvoiceSkippedChild[] }) {
  const titleId = useId();
  if (skipped.length === 0) return null;
  return (
    <div>
      <h4 id={titleId} className="mb-1.5 text-xs font-semibold text-foreground">Danh sách trẻ bị bỏ qua</h4>
      {/* tabIndex để bàn phím cuộn được danh sách dài (toàn trường). */}
      <ul tabIndex={0} aria-labelledby={titleId}
        className="max-h-48 divide-y divide-border overflow-y-auto rounded-xl border border-border text-sm outline-none focus-visible:ring-2 focus-visible:ring-brand/30">
        {skipped.map((child) => (
          <li key={child.childId} className="flex flex-col gap-0.5 px-3 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <span className="min-w-0 font-medium text-foreground [overflow-wrap:anywhere]">{child.childFullName}</span>
            <span className="shrink-0 text-xs text-muted">{SKIP_REASONS[child.reason] ?? "Bị bỏ qua"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface BulkInvoiceModalProps {
  fee: TuitionFeeResponse;
  onClose: () => void;
}

/** FR-TUITION-10: chọn phạm vi → xem trước số trẻ sẽ lập và bị bỏ qua → xác nhận → lập. */
export function BulkInvoiceModal({ fee, onClose }: BulkInvoiceModalProps) {
  const formId = useId();
  const preview = usePreviewBulkInvoices();
  const create = useCreateBulkInvoices();
  const [confirming, setConfirming] = useState(false);
  const previewRef = useRef<HTMLElement>(null);
  const outcomeRef = useRef<HTMLDivElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const refocusRef = useRef(false);

  const { register, handleSubmit, setValue, control, formState: { errors } } = useForm<BulkFormValues>({
    defaultValues: {
      tuitionFeeId: fee.id,
      // Không chọn sẵn phạm vi để không lỡ lập cho toàn trường.
      scopeType: "",
      amount: formatAmountInput(fee.amount),
      description: defaultInvoiceDescription(fee.description),
    },
    shouldUnregister: true,
  });
  const values = useWatch({ control });
  const needsClasses = values.scopeType === "class" || values.scopeType === "gradeLevel";
  const classes = useClasses(needsClasses);
  const classReady = !!classes.data?.length;
  // Khối lấy từ danh sách lớp (GET /api/grade-levels chỉ cho Quản lý); khối không có lớp thì không có trẻ để lập.
  const gradeOptions = Array.from(
    new Map(classes.data?.map(({ gradeLevel }) => [String(gradeLevel.id), `Khối ${gradeLevel.name}`])),
    ([value, label]) => ({ value, label }),
  );

  // Kết quả xem trước chỉ còn giá trị khi form vẫn đúng như lúc gửi.
  const request = toRequest(values);
  const isCurrent = !!request && JSON.stringify(request) === JSON.stringify(preview.variables);
  const previewData = isCurrent ? preview.data : undefined;
  const canCreate = !!previewData && previewData.creatableCount > 0;
  const confirmOpen = confirming && !create.isError && !create.isSuccess;
  const busy = preview.isPending || create.isPending;
  // Nội dung đã xem trước, cũng là đúng nội dung được gửi khi xác nhận.
  const sent = preview.variables;
  const scopeLabel = !sent ? ""
    : sent.scope.type === "school" ? "Toàn trường"
      : sent.scope.type === "gradeLevel"
        ? gradeOptions.find((option) => option.value === sent.scope.id)?.label ?? "Một khối"
        : `Lớp ${classes.data?.find((item) => item.id === sent.scope.id)?.name ?? "đã chọn"}`;

  // Đưa focus (và vùng nhìn trên điện thoại) tới kết quả vừa trả về.
  useEffect(() => { if (preview.data) previewRef.current?.focus(); }, [preview.data]);
  useEffect(() => { if (create.data || create.error) outcomeRef.current?.focus(); }, [create.data, create.error]);
  useEffect(() => {
    if (confirmOpen || !refocusRef.current) return;
    refocusRef.current = false;
    continueRef.current?.focus();
  }, [confirmOpen]);

  const runPreview = (formValues: BulkFormValues) => {
    const next = toRequest(formValues);
    if (!next || busy) return;
    create.reset();
    preview.mutate(next);
  };

  const backToForm = () => {
    refocusRef.current = true;
    setConfirming(false);
  };

  const confirm = () => {
    if (!sent || create.isPending) return;
    create.mutate(sent, {
      // Lỗi thì bỏ kết quả xem trước cũ, bắt xem lại trước khi lập tiếp.
      onError: () => { setConfirming(false); preview.reset(); },
    });
  };

  const amountField = register("amount", { validate: validateAmountInput });

  return (
    <TuitionModal
      title="Lập hóa đơn hàng loạt"
      description={create.data ? undefined : "Lập cùng một hóa đơn cho trẻ đang ở lớp. Xem trước rồi mới lập."}
      isBusy={create.isPending}
      nestedOpen={confirmOpen}
      onNestedEscape={() => { if (!create.isPending) backToForm(); }}
      onClose={onClose}
      footer={create.data ? (
        <Button key="close" className="min-w-24" onClick={onClose}>Đóng</Button>
      ) : (
        <>
          <Button variant="secondary" className="min-w-20" disabled={create.isPending} onClick={onClose}>Hủy</Button>
          {canCreate ? (
            <Button key="create" ref={continueRef} className="min-w-32" disabled={create.isPending} onClick={() => setConfirming(true)}>
              Lập {previewData.creatableCount} hóa đơn
            </Button>
          ) : (
            <Button
              key="preview" type="submit" form={formId} className="min-w-32" isLoading={preview.isPending}
              disabled={needsClasses && !classReady}
            >
              Xem trước
            </Button>
          )}
        </>
      )}
      overlay={(
        <ConfirmDialog
          isOpen={confirmOpen}
          title="Xác nhận lập hóa đơn?"
          layout="stacked"
          confirmText="Xác nhận lập"
          cancelText="Quay lại"
          isLoading={create.isPending}
          onConfirm={confirm}
          onClose={backToForm}
          description={sent && previewData && (
            // ConfirmDialog không tự cuộn: giới hạn nội dung để nút xác nhận luôn nằm trong màn hình nhỏ.
            <div className="max-h-[calc(100dvh-14rem)] space-y-4 overflow-y-auto overscroll-contain">
              <p className="rounded-lg border border-warning-border bg-warning-bg p-3 text-xs leading-relaxed text-amber-800">
                <strong className="font-semibold">Hóa đơn đã lập không xóa được.</strong>{" "}
                Phụ huynh của từng trẻ sẽ nhận thông báo ngay.
              </p>
              <dl className="divide-y divide-border rounded-xl border border-border text-sm">
                {[
                  ["Biểu phí", fee.description],
                  ["Phạm vi", scopeLabel],
                  ["Mô tả", sent.description],
                  ["Mỗi hóa đơn", formatCurrency(sent.amount)],
                  ["Số hóa đơn", previewData.skipped.length > 0
                    ? `${previewData.creatableCount} (bỏ qua ${previewData.skipped.length} trẻ)`
                    : String(previewData.creatableCount)],
                  ["Tổng cộng", formatCurrency(sent.amount * previewData.creatableCount)],
                ].map(([label, value]) => (
                  <div key={label} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 px-3 py-2">
                    <dt className="text-muted">{label}</dt>
                    <dd className="font-medium tabular-nums text-foreground [overflow-wrap:anywhere]">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        />
      )}
    >
      {create.data && sent ? (
        <div ref={outcomeRef} tabIndex={-1} role="status" className="space-y-4 outline-none">
          <div className="rounded-xl border border-brand-border bg-brand-subtle p-4 text-center text-brand-text">
            <p className="text-lg font-semibold">Đã lập {create.data.createdCount} hóa đơn</p>
            <p className="mt-1 text-sm leading-relaxed text-foreground [overflow-wrap:anywhere]">
              {scopeLabel} · {sent.description} · {formatCurrency(sent.amount)} mỗi hóa đơn.
              Phụ huynh đã liên kết với trẻ sẽ nhận được thông báo.
            </p>
          </div>
          {create.data.skipped.length > 0 && (
            <p className="text-sm text-muted">Bỏ qua {create.data.skipped.length} trẻ.</p>
          )}
          <SkippedList skipped={create.data.skipped} />
        </div>
      ) : (
        <div className="space-y-5">
          <form id={formId} noValidate onSubmit={handleSubmit(runPreview)} className="space-y-5">
            <FormField id="bulk-fee" label="Biểu phí" required error={errors.tuitionFeeId?.message}>
              {/* D39 mục 4: trường chỉ có một biểu phí. */}
              <Select
                id="bulk-fee"
                autoFocus
                options={[{ value: fee.id, label: `${fee.description} · ${formatCurrency(fee.amount)}` }]}
                disabled={busy}
                {...register("tuitionFeeId", { required: "Hãy chọn biểu phí." })}
              />
            </FormField>

            <fieldset>
              <legend className="mb-1.5 text-xs font-semibold text-foreground">
                Phạm vi<span className="ml-1 text-danger">*</span>
              </legend>
              <div className="grid grid-cols-3 gap-2">
                {SCOPES.map(({ value, label }) => (
                  <label
                    key={value}
                    className={cn(
                      "flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border px-1 py-2.5 text-center text-xs font-medium text-foreground transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand/30 sm:flex-row sm:text-sm",
                      values.scopeType === value
                        ? "border-brand bg-brand-subtle"
                        : "border-border hover:border-border-hover hover:bg-background/50",
                    )}
                  >
                    <input
                      type="radio"
                      value={value}
                      disabled={busy}
                      className="h-4 w-4 shrink-0 accent-brand"
                      {...register("scopeType", { required: "Hãy chọn phạm vi lập hóa đơn." })}
                    />
                    {label}
                  </label>
                ))}
              </div>
              {errors.scopeType?.message && (
                <p role="alert" className="mt-1.5 text-xs text-danger">{errors.scopeType.message}</p>
              )}
            </fieldset>

            {needsClasses && !classReady && (
              classes.isLoading ? (
                <div role="status"><StatusMessage status="loading" title="Đang tải danh sách lớp…" className="p-4" /></div>
              ) : classes.isError ? (
                <div role="alert">
                  <StatusMessage
                    status="error" className="p-4" title="Không thể tải danh sách lớp"
                    message={classes.error.message}
                    onRetry={() => { void classes.refetch(); }}
                  />
                </div>
              ) : (
                <StatusMessage status="empty" className="p-4" title="Chưa có lớp đang hoạt động"
                  message="Cần có lớp đang hoạt động để lập theo lớp hoặc khối. Hãy nhờ Quản lý tạo lớp." />
              )
            )}

            {values.scopeType === "class" && classReady && (
              <FormField id="bulk-class" label="Lớp" required error={errors.classId?.message}>
                <Select
                  id="bulk-class"
                  placeholder="Chọn lớp"
                  options={classes.data!.map((item) => ({
                    value: item.id,
                    label: `${item.name} · Khối ${item.gradeLevel.name} · ${item.childCount} trẻ`,
                  }))}
                  disabled={busy}
                  error={errors.classId?.message}
                  aria-invalid={!!errors.classId}
                  {...register("classId", { required: "Hãy chọn lớp." })}
                />
              </FormField>
            )}

            {values.scopeType === "gradeLevel" && classReady && (
              <FormField id="bulk-grade" label="Khối" required error={errors.gradeLevelId?.message}>
                <Select
                  id="bulk-grade"
                  placeholder="Chọn khối"
                  options={gradeOptions}
                  disabled={busy}
                  error={errors.gradeLevelId?.message}
                  aria-invalid={!!errors.gradeLevelId}
                  {...register("gradeLevelId", { required: "Hãy chọn khối." })}
                />
              </FormField>
            )}

            <FormField
              id="bulk-amount" label="Số tiền mỗi hóa đơn (đồng)" required error={errors.amount?.message}
              hint={request ? formatCurrency(request.amount) : undefined}
            >
              <Input
                id="bulk-amount"
                inputMode="numeric"
                autoComplete="off"
                className="tabular-nums"
                disabled={busy}
                error={errors.amount?.message}
                aria-invalid={!!errors.amount}
                {...amountField}
                onBlur={(event) => {
                  void amountField.onBlur(event);
                  const amount = parseAmountInput(event.currentTarget.value);
                  if (amount !== null) setValue("amount", formatAmountInput(amount));
                }}
              />
            </FormField>

            <div>
              <FormField id="bulk-description" label="Mô tả kỳ thu" required error={errors.description?.message}>
                <Textarea
                  id="bulk-description"
                  rows={2}
                  placeholder="Ví dụ: Học phí tháng 12/2026"
                  disabled={busy}
                  maxLength={INVOICE_DESCRIPTION_MAX}
                  showCount
                  currentLength={values.description?.length ?? 0}
                  error={errors.description?.message}
                  aria-invalid={!!errors.description}
                  {...register("description", { validate: validateInvoiceDescription })}
                />
              </FormField>
              <p className="mt-1 text-xs text-muted">
                Trẻ đã có hóa đơn cùng mô tả sẽ được bỏ qua. So sánh phân biệt chữ hoa, chữ thường;
                khoảng trắng ở đầu và cuối được bỏ qua.
              </p>
            </div>
          </form>

          {create.error && (
            <div ref={outcomeRef} tabIndex={-1} role="alert" className="outline-none">
              <ServerError
                error={create.error}
                note={create.error.status === null || create.error.status >= 500
                  ? "Một số hóa đơn có thể đã được lưu. Bấm Xem trước để kiểm tra trước khi lập lại."
                  : undefined}
              />
            </div>
          )}
          {isCurrent && preview.error && <div role="alert"><ServerError error={preview.error} /></div>}

          {previewData && (
            <section ref={previewRef} tabIndex={-1} aria-label="Kết quả xem trước"
              className="space-y-3 border-t border-border pt-5 outline-none">
              <h3 className="text-sm font-semibold text-foreground">Kết quả xem trước</h3>
              <dl className="grid grid-cols-2 gap-3">
                <CountTile label="Sẽ lập hóa đơn" value={previewData.creatableCount} tone="brand" />
                <CountTile label="Bị bỏ qua" value={previewData.skipped.length}
                  tone={previewData.skipped.length > 0 ? "warning" : "muted"} />
              </dl>
              {previewData.creatableCount > 0 ? (
                <p className="text-sm text-muted">
                  Tổng cộng{" "}
                  <strong className="font-semibold tabular-nums text-foreground">
                    {formatCurrency(sent!.amount * previewData.creatableCount)}
                  </strong>.
                </p>
              ) : (
                <p role="status" className="rounded-lg border border-warning-border bg-warning-bg p-3 text-sm text-amber-800">
                  Không còn trẻ nào để lập: {previewData.skipped.length > 0
                    ? "mọi trẻ trong phạm vi đã có hóa đơn cùng mô tả."
                    : "phạm vi đã chọn chưa có trẻ."}
                </p>
              )}
              <SkippedList skipped={previewData.skipped} />
            </section>
          )}
        </div>
      )}
    </TuitionModal>
  );
}
