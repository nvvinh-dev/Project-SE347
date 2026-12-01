"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useForm, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FormField } from "@/components/ui/FormField";
import { StatusMessage } from "@/components/ui/StatusMessage";
import { Textarea } from "@/components/ui/Textarea";
import { useApiMutation, useApiQuery } from "@/hooks/useApiQuery";
import { ApiError, toApiError } from "@/lib/axios";
import { getVietnamDate } from "@/lib/attendance";
import AbsenceContactCard from "./AbsenceContactCard";
import { createFollowUp, formatFollowUpTime, getAbsencesToday, outcomeLabels, type AbsenceToday, type FollowUpRequest, type Outcome } from "./_lib/absence-follow-ups";

type Selection = { child: AbsenceToday; outcome: Outcome };

export default function AbsenceFollowUpSection({ userId, date }: { userId: string; date: string }) {
  const [selection, setSelection] = useState<Selection | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "warning"; text: string } | null>(null);
  const [blocked, setBlocked] = useState<string[]>([]);
  const [working, setWorking] = useState(false);
  const lock = useRef(false);
  const trigger = useRef<HTMLElement | null>(null);
  const feedback = useRef<HTMLDivElement>(null);
  const errorBox = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const form = useForm<{ note: string }>({ defaultValues: { note: "" } });
  const note = useWatch({ control: form.control, name: "note" });
  const query = useApiQuery({
    queryKey: ["teacher-absence-follow-ups", userId, date],
    queryFn: ({ signal }) => getAbsencesToday(signal),
    retry: false, staleTime: 0, refetchOnWindowFocus: "always", refetchInterval: 60_000,
  });
  const mutation = useApiMutation({
    mutationFn: ({ attendanceId, request }: { attendanceId: string; request: FollowUpRequest }) => createFollowUp(attendanceId, request),
    retry: false,
  });
  if (selection && query.isError && (query.error.status === 401 || query.error.status === 403)) {
    setSelection(null);
  }

  useEffect(() => {
    if (working) return;
    // Chờ hộp thoại hoàn tất việc đặt focus sau khi ngừng gửi.
    let nextFrame = 0;
    const frame = requestAnimationFrame(() => {
      nextFrame = requestAnimationFrame(() => {
        if (error && selection) errorBox.current?.focus();
        else if (notice) feedback.current?.focus();
      });
    });
    return () => { cancelAnimationFrame(frame); cancelAnimationFrame(nextFrame); };
  }, [working, error, notice, selection]);

  function close() {
    if (lock.current) return;
    setSelection(null);
    setError(null);
    requestAnimationFrame(() => {
      if (trigger.current?.isConnected && !trigger.current.matches(":disabled")) trigger.current.focus();
      else heading.current?.focus();
    });
  }

  async function refresh() {
    if (lock.current) return;
    const result = await query.refetch();
    if (result.isSuccess && blocked.length) {
      setBlocked([]);
      setNotice({ kind: "warning", text: "Đã tải lại các lần liên hệ. Hãy kiểm tra kết quả đã ghi trước khi ghi thêm lần liên hệ mới." });
    }
  }

  async function submit(values: { note: string }) {
    if (lock.current || !selection || blocked.includes(selection.child.attendanceId)) return;
    lock.current = true;
    setWorking(true);
    setError(null);
    let sent = false;
    try {
      if (date !== getVietnamDate()) throw new ApiError("Đã sang ngày mới. Vui lòng tải lại danh sách hôm nay.", null, 409);
      const latest = await query.refetch();
      if (!latest.isSuccess) throw latest.error ?? new ApiError("Chưa tải được danh sách liên hệ.", null, null);
      const current = latest.data.find((item) => item.attendanceId === selection.child.attendanceId);
      if (!current) {
        throw new ApiError("Trẻ không còn trong danh sách vắng không phép hôm nay. Vui lòng kiểm tra lại.", null, 404);
      }
      if (!current.pickupPersons.length) {
        throw new ApiError("Chưa có thông tin người đón đã đăng ký. Cần bổ sung thông tin người đón trước khi ghi kết quả liên hệ.", null, 409);
      }
      const lastContact = [...current.followUps].sort((a, b) => Date.parse(a.recordedAtUtc) - Date.parse(b.recordedAtUtc)).at(-1);
      if (lastContact?.outcome === "Reached") {
        throw new ApiError("Trẻ đã được liên lạc thành công. Hãy xem lại các lần liên hệ đã ghi.", null, 409);
      }
      sent = true;
      const record = await mutation.mutateAsync({
        attendanceId: selection.child.attendanceId,
        request: { outcome: selection.outcome, note: values.note.trim() || null },
      });
      setSelection(null);
      form.reset();
      setNotice({ kind: "success", text: `Đã ghi nhận cho ${selection.child.childFullName}: ${outcomeLabels[record.outcome]} — ${record.recordedByTeacherName}, ${formatFollowUpTime(record.recordedAtUtc)}.` });
      await query.refetch();
    } catch (failure) {
      const problem = toApiError(failure);
      if (sent && (problem.status === null || problem.status < 400 || problem.status >= 500)) {
        setBlocked((current) => [...new Set([...current, selection.child.attendanceId])]);
        setSelection(null);
        setNotice({ kind: "warning", text: `${problem.message} Chưa xác định được kết quả lưu. Hãy bấm Tải lại liên hệ và kiểm tra các lần đã ghi trước khi ghi thêm. Không tự gửi lại lần này.` });
      } else {
        if (problem.status === 404 || problem.status === 409 || problem.status === 403) {
          setSelection(null);
          setNotice({ kind: "warning", text: [problem.message, ...(problem.errors ?? [])].join(" ") });
          await query.refetch();
        } else setError(problem);
      }
    } finally {
      lock.current = false;
      setWorking(false);
    }
  }

  return (
    <section id="absence-follow-ups" aria-labelledby="absence-follow-ups-title" className="min-w-0 scroll-mt-20 space-y-3 rounded-xl border border-border bg-card p-3 sm:p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 ref={heading} tabIndex={-1} id="absence-follow-ups-title" className="text-base font-semibold text-foreground">Trẻ vắng không phép hôm nay</h2>
        </div>
        <Button variant="secondary" size="sm" className="h-11 w-11 shrink-0 p-0 sm:w-auto sm:px-3"
          aria-label="Tải lại liên hệ" title="Tải lại liên hệ" disabled={working || query.isFetching} onClick={() => void refresh()}>
          <svg aria-hidden="true" className={`h-4 w-4 shrink-0 ${query.isFetching ? "animate-spin" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M20 7v5h-5M4 17v-5h5M6.1 7a7 7 0 0 1 11.55-1.3L20 8M4 16l2.35 2.3A7 7 0 0 0 17.9 17" />
          </svg>
          <span className="hidden sm:inline">Tải lại liên hệ</span>
        </Button>
      </div>
      {notice && <div ref={feedback} tabIndex={-1} role={notice.kind === "success" ? "status" : "alert"}
        className={`wrap-anywhere rounded-lg border p-3 text-sm focus-visible:outline-2 focus-visible:outline-brand ${notice.kind === "success"
          ? "border-success-border bg-success-bg text-success" : "border-warning-border bg-warning-bg text-warning"}`}>
        {notice.text}
      </div>}
      {query.isPending ? <StatusMessage status="loading" title="Đang tải trẻ vắng không phép hôm nay..." />
        : query.isError ? <StatusMessage status="error" title="Không thể tải danh sách liên hệ" message={[query.error.message, ...(query.error.errors ?? [])].join(" ")} onRetry={() => void refresh()} />
          : !query.data?.length ? <StatusMessage status="empty" title="Không có trẻ vắng không phép hôm nay" message="Trẻ được điểm danh vắng không phép trong lớp bạn phụ trách sẽ xuất hiện tại đây." />
            : <div className="grid min-w-0 items-start gap-3 xl:grid-cols-2">
              {query.data.map((child) => <AbsenceContactCard key={child.attendanceId} child={child}
                disabled={working || query.isFetching || blocked.includes(child.attendanceId)}
                onRecord={(outcome) => {
                  trigger.current = document.activeElement as HTMLElement;
                  form.reset();
                  setError(null);
                  setNotice(null);
                  setSelection({ child, outcome });
                }} />)}
            </div>}
      {selection && createPortal(<ConfirmDialog
        isOpen title="Ghi kết quả liên hệ" compactHeader layout="stacked"
        confirmText="Ghi nhận" cancelText="Hủy" isLoading={working}
        onClose={close} onConfirm={() => void form.handleSubmit(submit)()}
        description={<form onSubmit={(event) => void form.handleSubmit(submit)(event)} className="max-h-[45dvh] space-y-3 overflow-y-auto p-0.5">
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 flex-1 wrap-anywhere font-semibold text-foreground">{selection.child.childFullName} · {selection.child.className}</p>
            <span className={`inline-flex shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold ${selection.outcome === "Reached"
              ? "border-success-border bg-success-bg text-success" : "border-danger-border bg-danger-bg text-danger"}`}>
              {outcomeLabels[selection.outcome]}
            </span>
          </div>
          <p className="text-xs text-muted">
            {selection.outcome === "Unreachable" && "Kết quả này được gửi đến Ban giám hiệu sau khi lưu. "}
            Lần liên hệ sau khi ghi không thể sửa hoặc xóa.
          </p>
          <FormField id="absence-contact-note" label="Ghi chú liên hệ" required={selection.outcome === "Reached"}>
            <Textarea id="absence-contact-note" rows={3} maxLength={500} showCount currentLength={note.length}
              disabled={working} error={form.formState.errors.note?.message}
              aria-required={selection.outcome === "Reached"} aria-invalid={Boolean(form.formState.errors.note)}
              aria-describedby={form.formState.errors.note ? "absence-contact-note-error" : undefined}
              {...form.register("note", { validate: (value) => {
                if (selection.outcome === "Reached" && !value.trim()) return "Liên lạc được thì phải ghi chú nội dung trao đổi.";
                return value.trim().length <= 500 || "Ghi chú tối đa 500 ký tự.";
              } })} />
            {form.formState.errors.note && <p id="absence-contact-note-error" role="alert" className="text-xs text-danger">{form.formState.errors.note.message}</p>}
          </FormField>
          {error && <div ref={errorBox} tabIndex={-1} role="alert" className="wrap-anywhere rounded-lg border border-danger-border bg-danger-bg p-3 text-xs text-danger">
            <p>{error.message}</p>
            {error.errors?.map((message, index) => <p key={index}>{message}</p>)}
          </div>}
        </form>}
      />, document.body)}
    </section>
  );
}
