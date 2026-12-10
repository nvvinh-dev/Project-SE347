"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { StatusMessage } from "@/components/ui/StatusMessage";
import { Textarea } from "@/components/ui/Textarea";
import { useAllergens } from "@/hooks/useWeeklyMenu";
import { toApiError } from "@/lib/axios";
import type { SchoolChild } from "@/types/health";
import { useChildAllergens, useSaveChildAllergens } from "../_lib/useMedicalAllergies";
import { saveHealthProfileChanges } from "./_lib/saveHealthProfileChanges";
import { useSaveHealthNotes } from "./_lib/useSaveHealthNotes";

interface ProfileValues { healthNotes: string; allergenCodes: string[] }
interface Props {
  child: SchoolChild;
  notesReadFailed: boolean;
  reloadChild: () => Promise<SchoolChild | undefined>;
  onDirtyChange: (dirty: boolean) => void;
  onBusyChange: (busy: boolean) => void;
}

export function HealthProfileEditor({ child, notesReadFailed, reloadChild, onDirtyChange, onBusyChange }: Props) {
  const id = useId();
  const allergensQuery = useChildAllergens(child.id);
  const catalog = useAllergens();
  const notesMutation = useSaveHealthNotes();
  const allergensMutation = useSaveChildAllergens(child.id);
  const lock = useRef(false);
  const focusSummary = useRef(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [feedback, setFeedback] = useState<{ success: string[]; errors: string[] } | null>(null);
  const { register, control, reset, resetField, setValue, getFieldState, handleSubmit, formState: { errors, dirtyFields } } = useForm<ProfileValues>({
    defaultValues: { healthNotes: child.healthNotes ?? "", allergenCodes: allergensQuery.data?.map((item) => item.code) ?? [] },
    mode: "onChange",
  });
  const rawNotes = useWatch({ control, name: "healthNotes" }) ?? "";
  const selected = useWatch({ control, name: "allergenCodes" }) ?? [];
  const notesChanged = Boolean(dirtyFields.healthNotes) && rawNotes.trim() !== (child.healthNotes ?? "");
  const allergensChanged = Boolean(dirtyFields.allergenCodes && allergensQuery.data) && (selected.length !== allergensQuery.data!.length ||
    allergensQuery.data!.some((item) => !selected.includes(item.code)));
  const changed = notesChanged || allergensChanged;
  const overLimit = rawNotes.trim().length > 1000;
  const allergensReady = Boolean(allergensQuery.data && catalog.data?.length) && !allergensQuery.isError && !catalog.isError;
  const canSave = changed && !overLimit && (!notesChanged || !notesReadFailed) && (!allergensChanged || allergensReady);
  const matchesAfterReload = Boolean(feedback?.errors.length) && !changed && !notesReadFailed && allergensQuery.isSuccess;

  // Giữ được danh sách đã lưu ngay cả khi danh mục checkbox chưa tải xong.
  useEffect(() => { register("allergenCodes"); }, [register]);
  useEffect(() => { onDirtyChange(editing && changed); }, [editing, changed, onDirtyChange]);
  useEffect(() => { onBusyChange(saving); }, [saving, onBusyChange]);
  useEffect(() => {
    if (!getFieldState("healthNotes").isDirty) resetField("healthNotes", { defaultValue: child.healthNotes ?? "" });
  }, [child.healthNotes, getFieldState, resetField]);
  useEffect(() => {
    if (allergensQuery.data && !getFieldState("allergenCodes").isDirty) {
      resetField("allergenCodes", { defaultValue: allergensQuery.data.map((item) => item.code) });
    }
  }, [allergensQuery.data, getFieldState, resetField]);

  async function save(values: ProfileValues) {
    if (lock.current || !canSave) return;
    lock.current = true;
    setSaving(true);
    setFeedback(null);
    try {
      let [notesResult, allergensResult] = await saveHealthProfileChanges({
        ...(notesChanged ? { healthNotes: values.healthNotes.trim() } : {}),
        ...(allergensChanged ? { allergenCodes: values.allergenCodes } : {}),
      }, (healthNotes) => notesMutation.mutateAsync({ childId: child.id, healthNotes }),
      (codes) => allergensMutation.mutateAsync(codes));
      let reconciled = false;
      // Chỉ xác nhận sau khi đọc lại thành công và khớp đúng nội dung vừa gửi.
      const [notesRead, allergensRead] = await Promise.allSettled([
        notesResult.status === "rejected" && toApiError(notesResult.reason).status === null ? reloadChild() : Promise.resolve(undefined),
        allergensResult.status === "rejected" && toApiError(allergensResult.reason).status === null ? allergensQuery.refetch() : Promise.resolve(undefined),
      ]);
      if (notesRead.status === "fulfilled" && notesRead.value && (notesRead.value.healthNotes ?? "") === values.healthNotes.trim()) {
        notesResult = { status: "fulfilled", value: notesRead.value };
        reconciled = true;
      }
      if (allergensRead.status === "fulfilled" && allergensRead.value?.isSuccess &&
        allergensRead.value.data.length === values.allergenCodes.length && allergensRead.value.data.every((item) => values.allergenCodes.includes(item.code))) {
        allergensResult = { status: "fulfilled", value: allergensRead.value.data };
        reconciled = true;
      }
      const success: string[] = [];
      const failures: string[] = [];
      if (notesResult.status === "fulfilled" && notesResult.value) {
        resetField("healthNotes", { defaultValue: notesResult.value.healthNotes ?? "" });
        success.push("Đã lưu lưu ý sức khỏe.");
      } else if (notesResult.status === "rejected") {
        const error = toApiError(notesResult.reason);
        failures.push(`${error.status === null ? "Chưa xác minh được máy chủ đã lưu lưu ý sức khỏe" : "Lưu ý sức khỏe chưa lưu"}: ${error.message}`);
      }
      if (allergensResult.status === "fulfilled" && allergensResult.value) {
        resetField("allergenCodes", { defaultValue: allergensResult.value.map((item) => item.code) });
        success.push("Đã lưu thành phần gây dị ứng.");
      } else if (allergensResult.status === "rejected") {
        const error = toApiError(allergensResult.reason);
        failures.push(`${error.status === null ? "Chưa xác minh được máy chủ đã lưu thành phần gây dị ứng" : "Thành phần gây dị ứng chưa lưu"}: ${error.message}`);
      }
      const error = notesResult.status === "rejected" || allergensResult.status === "rejected";
      setFeedback({ success: error ? success : [reconciled ? "Máy chủ đã ghi nhận thay đổi." : "Đã lưu thay đổi."],
        errors: error ? [...failures, "Nội dung chưa được xác nhận lưu được giữ nguyên. Kiểm tra dữ liệu trước khi lưu lại."] : [] });
      if (!error) {
        focusSummary.current = true;
        setEditing(false);
      }
    } finally {
      lock.current = false;
      setSaving(false);
      setConfirmClear(false);
    }
  }

  function submit(values: ProfileValues) {
    if ((notesChanged && !values.healthNotes.trim() && child.healthNotes) ||
      (allergensChanged && !values.allergenCodes.length && allergensQuery.data?.length)) setConfirmClear(true);
    else void save(values);
  }

  if (!editing) return <div ref={(node) => {
    if (node && focusSummary.current) {
      focusSummary.current = false;
      node.focus();
    }
  }} tabIndex={-1} aria-label="Thông tin sức khỏe đã lưu" className="min-w-0 space-y-4 outline-none">
    {feedback?.success.length ? <p role="status" className="rounded-lg bg-success-bg p-3 text-sm text-success">{feedback.success.join(" ")}</p> : null}
    <section aria-label="Lưu ý sức khỏe đã lưu" className="space-y-2">
      <h3 className="text-sm font-semibold text-foreground">Lưu ý sức khỏe</h3>
      <p data-testid="saved-health-notes" className="whitespace-pre-wrap break-words rounded-lg border border-border bg-background p-3 text-sm leading-relaxed text-foreground [overflow-wrap:anywhere]">
        {child.healthNotes?.trim() ? child.healthNotes : "Chưa có lưu ý sức khỏe."}
      </p>
    </section>
    <section aria-label="Thành phần gây dị ứng đã lưu" className="space-y-2">
      <h3 className="text-sm font-semibold text-foreground">Thành phần gây dị ứng</h3>
      {allergensQuery.isError ? <StatusMessage status="error" title="Không thể tải thành phần gây dị ứng của trẻ" message={allergensQuery.error.message} onRetry={() => { void allergensQuery.refetch(); }} />
        : allergensQuery.isPending ? <StatusMessage status="loading" title="Đang tải thành phần gây dị ứng của trẻ..." />
        : allergensQuery.data?.length ? <ul data-testid="saved-allergens" className="flex flex-wrap gap-2">
          {allergensQuery.data.map((item) => <li key={item.code} className="min-w-0 break-words rounded-lg border border-brand-border bg-brand-subtle px-3 py-2 text-sm text-brand-text">{item.name}</li>)}
        </ul> : <p className="text-sm text-muted">Chưa ghi nhận thành phần gây dị ứng của trẻ.</p>}
    </section>
    <div className="flex justify-end border-t border-border pt-3">
      <Button className="min-h-11" onClick={() => {
        reset({ healthNotes: child.healthNotes ?? "", allergenCodes: allergensQuery.data?.map((item) => item.code) ?? [] });
        setFeedback(null);
        setEditing(true);
      }}>Chỉnh sửa thông tin</Button>
    </div>
  </div>;

  return <form noValidate className="min-w-0 space-y-4" onSubmit={(event) => { void handleSubmit(submit)(event); }} onChange={() => setFeedback(null)}>
    <section aria-label="Lưu ý sức khỏe" className="space-y-2">
      <FormField id={`${id}-notes`} label="Lưu ý sức khỏe" error={errors.healthNotes?.message}>
        <Textarea id={`${id}-notes`} autoFocus rows={5} className="min-h-32 resize-y leading-relaxed" disabled={saving}
          placeholder="Nhập lưu ý sức khỏe cần thiết khi chăm sóc trẻ..." aria-describedby={`${id}-notes-count`}
          error={errors.healthNotes?.message} {...register("healthNotes", { validate: (value) => value.trim().length <= 1000 || "Lưu ý sức khỏe không được dài quá 1000 ký tự." })} />
      </FormField>
      <p id={`${id}-notes-count`} className={`text-right text-xs ${overLimit ? "text-danger" : "text-muted"}`}>{rawNotes.trim().length} / 1000 ký tự</p>
    </section>
    <section aria-label="Thành phần gây dị ứng của trẻ" className="min-w-0 space-y-3 rounded-xl border border-border bg-background/30 p-4">
      <h3 className="text-sm font-semibold text-foreground">Thành phần gây dị ứng</h3>
      <p className="text-xs leading-relaxed text-muted">Chọn theo thông tin phụ huynh cung cấp để đối chiếu thực đơn. Dị ứng thuốc, bệnh nền và dị ứng ngoài danh mục ghi ở lưu ý sức khỏe.</p>
      {allergensQuery.isError ? <StatusMessage status="error" title="Không thể tải thành phần gây dị ứng của trẻ" message={allergensQuery.error.message} onRetry={() => { void allergensQuery.refetch(); }} />
        : allergensQuery.isPending ? <StatusMessage status="loading" title="Đang tải thành phần gây dị ứng của trẻ..." />
        : catalog.isError ? <StatusMessage status="error" title="Không thể tải danh mục thành phần gây dị ứng" message={catalog.error.message} onRetry={() => { void catalog.refetch(); }} />
        : catalog.isPending ? <StatusMessage status="loading" title="Đang tải danh mục thành phần gây dị ứng..." />
        : !catalog.data?.length ? <StatusMessage status="empty" title="Danh mục thành phần gây dị ứng đang trống" />
        : <fieldset disabled={saving || !allergensReady} className="space-y-2">
          <legend className="mb-2 text-xs font-semibold text-foreground">Chọn nhiều thành phần gây dị ứng · {selected.length} đã chọn</legend>
          <label htmlFor={`${id}-all`} className="flex min-h-11 min-w-0 cursor-pointer items-center gap-3 rounded-lg border border-border bg-card px-3 py-2 text-sm font-semibold text-foreground has-checked:border-brand has-checked:bg-brand-subtle">
            <span className="w-4 shrink-0"><Input id={`${id}-all`} type="checkbox" className="h-4 w-4 p-0 accent-brand"
              checked={catalog.data.every((item) => selected.includes(item.code))}
              onChange={(event) => setValue("allergenCodes", event.target.checked ? catalog.data!.map((item) => item.code) : [], { shouldDirty: true, shouldValidate: true })} /></span>
            <span>Chọn tất cả thành phần gây dị ứng</span>
          </label>
          {catalog.data.map((item) => <label key={item.code} htmlFor={`${id}-${item.code}`} className="flex min-h-11 min-w-0 cursor-pointer items-center gap-3 rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground has-checked:border-brand has-checked:bg-brand-subtle">
            <span className="w-4 shrink-0"><Input id={`${id}-${item.code}`} type="checkbox" value={item.code} {...register("allergenCodes")} className="h-4 w-4 p-0 accent-brand" /></span>
            <span className="min-w-0 break-words">{item.name}</span>
          </label>)}
        </fieldset>}
    </section>
    {saving && <p role="status" className="text-sm text-brand-text">Đang lưu thay đổi...</p>}
    {matchesAfterReload ? <p role="status" className="rounded-lg bg-success-bg p-3 text-sm text-success">Thông tin hiện tại khớp với dữ liệu máy chủ. Chọn Xong để xem thông tin đã lưu.</p>
      : <>
        {feedback?.success.length ? <p role="status" className="rounded-lg bg-success-bg p-3 text-sm text-success">{feedback.success.join(" ")}</p> : null}
        {feedback?.errors.length ? <p role="alert" className="rounded-lg bg-danger-bg p-3 text-sm text-danger">{feedback.errors.join(" ")}</p> : null}
      </>}
    <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
      <Button variant="secondary" className="min-h-11" disabled={saving} onClick={() => {
        reset({ healthNotes: child.healthNotes ?? "", allergenCodes: allergensQuery.data?.map((item) => item.code) ?? [] });
        setFeedback(null);
        focusSummary.current = true;
        setEditing(false);
      }}>{matchesAfterReload ? "Xong" : "Hủy thay đổi"}</Button>
      <Button type="submit" className="min-h-11" isLoading={saving} disabled={!canSave}>Lưu thay đổi</Button>
    </div>
    <ConfirmDialog isOpen={confirmClear} title="Xóa thông tin đã chọn?" description="Phần lưu ý được xóa trắng hoặc thành phần gây dị ứng được bỏ chọn sẽ được cập nhật sau khi lưu. Phần không thay đổi vẫn được giữ nguyên."
      confirmText="Lưu thay đổi" cancelText="Tiếp tục sửa" isLoading={saving} onClose={() => setConfirmClear(false)}
      onConfirm={() => { void handleSubmit(save)(); }} layout="stacked" compactHeader />
  </form>;
}
