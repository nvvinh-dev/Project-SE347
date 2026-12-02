"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useForm, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { StatusMessage } from "@/components/ui/StatusMessage";
import { Textarea } from "@/components/ui/Textarea";
import { useApiMutation, useApiQuery } from "@/hooks/useApiQuery";
import { getAttendanceForDate, getHomeroomChildren, getVietnamDate } from "@/lib/attendance";
import { ApiError, toApiError } from "@/lib/axios";
import { ATTENDANCE_STATUS_LABELS, type AttendanceStatus, type HomeroomChildResponse } from "@/types/attendance";
import { MOOD_LABELS } from "@/types/health";
import { checkInBatch } from "../attendance/_lib/batch-attendance";
import {
  createQuickHealthBatch, isMood, isUncertainWrite, MOOD_OPTIONS, saveRecentRecord, UncertainWriteError,
  validateNotes, validateTemperature, formatTemperatureCelsius,
} from "../incidents/_lib/health-incidents";
import { getHomeroomClasses } from "../media/_lib/activity-photos";

const MAX_BATCH = 50;
const attendanceOptions = Object.entries(ATTENDANCE_STATUS_LABELS).map(([value, label]) => ({ value, label }));

type Props = { userId: string; date?: string };
type DialogProps = Props & { onClose: () => void; onUncertain: () => void };
type Row = { selected: boolean; status: AttendanceStatus; mood: string; temperature: string; notes: string };
type Fields = { rows: Row[] };
type Result = { childId: string; name: string; outcome: string; detail: string };

async function getClassRoster(signal?: AbortSignal) {
  const classes = await getHomeroomClasses(signal);
  const group = classes.length === 1 ? classes[0] : null;
  const children = group ? await getHomeroomChildren(signal) : [];
  if (!Array.isArray(children) || children.some((child) => !child?.id || !child.fullName) ||
    new Set(children.map((child) => child.id)).size !== children.length) {
    throw new ApiError("Danh sách trẻ không hợp lệ. Vui lòng tải lại.", null, null);
  }
  return { group, children, classCount: classes.length };
}

export function ClassBatchButton({ disabled, ...props }: Props & { disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const blockedNotice = useRef<HTMLParagraphElement>(null);
  function close() {
    setOpen(false);
    requestAnimationFrame(() => (blocked ? blockedNotice.current : trigger.current)?.focus());
  }
  return (
    <>
      <Button ref={trigger} size="sm" className="min-h-11 shrink-0 whitespace-nowrap"
        disabled={disabled || blocked} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        {props.date ? "Điểm danh cả lớp" : "Ghi sức khỏe nhanh cả lớp"}
      </Button>
      {blocked && <p ref={blockedNotice} tabIndex={-1} role="status" className="text-sm text-warning sm:basis-full">
        Lượt lưu trước chưa rõ kết quả. Hãy kiểm tra bản ghi đã lưu và tải lại trang trước khi ghi tiếp.
      </p>}
      {open && createPortal(<ClassBatchRoster {...props} onClose={close} onUncertain={() => setBlocked(true)} />, document.body)}
    </>
  );
}

function ClassBatchRoster({ userId, date, onClose, onUncertain }: DialogProps) {
  const roster = useApiQuery({
    queryKey: ["teacher-batch-roster", userId],
    queryFn: ({ signal }) => getClassRoster(signal),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const { group, children = [], classCount = 0 } = roster.data ?? {};
  if (!group || !children.length || children.length > MAX_BATCH) {
    const message = classCount > 1
      ? "Chưa thể lưu theo lớp khi bạn phụ trách nhiều lớp vì danh sách trẻ chưa được tách theo lớp."
      : group ? "Lớp chưa có trẻ." : "Bạn chưa được phân công lớp.";
    const content = roster.isPending ? <StatusMessage status="loading" title="Đang tải danh sách lớp" />
      : roster.isError ? <StatusMessage status="error" message={roster.error.message} onRetry={() => void roster.refetch()} />
      : children.length > MAX_BATCH ? <StatusMessage status="error" message="Lớp có hơn 50 trẻ. Hệ thống chưa hỗ trợ lưu cả lớp trong một lần." />
      : <StatusMessage status="empty" message={message} />;
    return <ConfirmDialog isOpen title={date ? "Xác nhận điểm danh cả lớp" : "Ghi sức khỏe nhanh cả lớp"}
      layout="stacked" compactHeader description={content} confirmText="Đóng" cancelText="Hủy"
      onClose={onClose} onConfirm={onClose} />;
  }
  return <ClassBatchForm key={[date, group.id, ...children.map((child) => child.id)].join(":")}
    userId={userId} date={date} className={group.name} classId={group.id} students={children}
    onClose={onClose} onUncertain={onUncertain} />;
}

function ClassBatchForm({
  userId, date, className, classId, students: children, onClose, onUncertain,
}: DialogProps & {
  className: string;
  classId: string;
  students: HomeroomChildResponse[];
}) {
  const id = useId();
  const client = useQueryClient();
  const todayKey = ["teacher-attendance", userId, date];
  const today = useApiQuery({
    queryKey: todayKey,
    queryFn: ({ signal }) => getAttendanceForDate(date!, signal),
    enabled: Boolean(date),
    retry: false,
  });
  const records = new Map(today.data?.map((record) => [record.childId, record]));
  const form = useForm<Fields>({
    defaultValues: { rows: children.map(() => ({ selected: true, status: "Present", mood: "", temperature: "", notes: "" })) },
  });
  const rows = useWatch({ control: form.control, name: "rows" });
  const [results, setResults] = useState<Result[]>([]);
  const [error, setError] = useState<ApiError | null>(null);
  const [working, setWorking] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [submittedIndexes, setSubmittedIndexes] = useState<number[]>([]);
  const lock = useRef(false);
  const notice = useRef<HTMLDivElement>(null);
  const focusPending = useRef(false);
  const focusField = useRef<`rows.${number}.${"status" | "mood" | "temperature" | "notes"}` | null>(null);
  useEffect(() => {
    if (working || !focusPending.current) return;
    focusPending.current = false;
    const field = focusField.current;
    focusField.current = null;
    // ConfirmDialog cũng đặt focus khi isLoading đổi; chờ nó hoàn tất trước.
    let nextFrame = 0;
    const frame = requestAnimationFrame(() => {
      nextFrame = requestAnimationFrame(() => {
        if (field) form.setFocus(field);
        else notice.current?.focus();
      });
    });
    return () => { cancelAnimationFrame(frame); cancelAnimationFrame(nextFrame); };
  }, [working, error, results, form]);
  const mutation = useApiMutation<Result[], Fields & { indexes: number[] }>({
    retry: false,
    mutationFn: async ({ rows, indexes }) => {
      if (date) {
        const saved = await checkInBatch(children.map((child, index) => ({
          childId: child.id,
          status: records.get(child.id)?.status ?? rows[index].status,
        })));
        return saved.map(({ childId, attendance, alreadyCheckedIn }) => ({
          childId, name: attendance.childFullName,
          outcome: alreadyCheckedIn ? "Bỏ qua — đã điểm danh" : "Đã lưu",
          detail: ATTENDANCE_STATUS_LABELS[attendance.status],
        }));
      }
      const saved = await createQuickHealthBatch(indexes.map((index) => {
        const { mood, notes, temperature } = rows[index];
        if (!isMood(mood)) throw new ApiError("Vui lòng chọn tâm trạng.", null, 400);
        return { childId: children[index].id, mood, notes: notes.trim(), temperatureCelsius: temperature.trim() ? Number(temperature) : null };
      }));
      saved.forEach((record) => saveRecentRecord(userId, {
        id: record.id, childId: record.childId, childFullName: record.childFullName,
        type: "health", timeUtc: record.recordedAtUtc,
        summary: record.temperatureCelsius === null ? MOOD_LABELS[record.mood]
          : `${MOOD_LABELS[record.mood]} · ${formatTemperatureCelsius(record.temperatureCelsius)}`,
      }));
      return saved.map((record) => ({
        childId: record.childId, name: record.childFullName, outcome: "Đã lưu",
        detail: record.temperatureCelsius === null ? MOOD_LABELS[record.mood]
          : `${MOOD_LABELS[record.mood]} · ${formatTemperatureCelsius(record.temperatureCelsius)}`,
      }));
    },
  });

  async function submit(values: Fields) {
    if (lock.current || uncertain || needsRefresh || results.length) return;
    lock.current = true;
    setWorking(true);
    setError(null);
    form.clearErrors();
    const indexes = children.map((_, index) => index).filter((index) => date || values.rows[index].selected);
    setSubmittedIndexes(indexes);
    let sent = false;
    try {
      if (!indexes.length) throw new ApiError("Vui lòng chọn ít nhất một trẻ để ghi nhận sức khỏe.", null, 400);
      const latest = await getClassRoster();
      if (latest.group?.id !== classId || latest.children.length !== children.length ||
        latest.children.some((child, index) => child.id !== children[index].id)) {
        throw new ApiError("Danh sách lớp vừa thay đổi. Hãy đóng và mở lại hộp thoại để tải danh sách mới trước khi lưu.", null, 409);
      }
      if (date && getVietnamDate() !== date) {
        throw new ApiError("Đã sang ngày mới. Vui lòng tải lại màn hình điểm danh.", null, 400);
      }
      sent = true;
      setResults(await mutation.mutateAsync({ ...values, indexes }));
      if (date) {
        void client.invalidateQueries({ queryKey: ["teacher-attendance", userId] });
        void client.invalidateQueries({ queryKey: ["teacher-attendance-history", userId] });
        void client.invalidateQueries({ queryKey: ["teacher-absence-follow-ups", userId] });
      }
    } catch (failure) {
      const problem = toApiError(failure);
      setError(sent && !date && isUncertainWrite(problem) ? new UncertainWriteError(null) : problem);
      if (sent && problem.status === 400) {
        for (const message of problem.errors ?? []) {
          const match = /^items\[(\d+)\]\.(status|mood|temperatureCelsius|notes):\s*(.+)$/.exec(message);
          if (!match || Number(match[1]) >= indexes.length) continue;
          const field = match[2] === "temperatureCelsius" ? "temperature" : match[2] as "status" | "mood" | "notes";
          const path = `rows.${indexes[Number(match[1])]}.${field}` as const;
          form.setError(path, { type: "server", message: match[3] });
          focusField.current ??= path;
        }
      }
      if (sent && date && (problem.status === 409 || isUncertainWrite(problem))) {
        setNeedsRefresh((await today.refetch()).isError);
        void client.invalidateQueries({ queryKey: ["teacher-absence-follow-ups", userId] });
      }
      if (sent && !date && isUncertainWrite(problem)) {
        setUncertain(true);
        onUncertain();
      }
    } finally {
      lock.current = false;
      focusPending.current = true;
      setWorking(false);
    }
  }

  const columns: Column<HomeroomChildResponse>[] = [{
    key: "fullName",
    header: date ? "Trẻ và trạng thái điểm danh" : "Trẻ và thông tin sức khỏe nhanh",
    className: "whitespace-normal",
    render: (child, index) => {
      const row = form.formState.errors.rows?.[index];
      const fieldId = `${id}-${index}`;
      const existing = records.get(child.id);
      const selected = rows[index]?.selected ?? true;
      return (
        <div className="min-w-0 space-y-2">
          {date ? <p className="break-words font-semibold">{child.fullName}</p> : (
            <label className="flex min-h-11 cursor-pointer items-center gap-2">
              <span className="w-4 shrink-0">
                <Input type="checkbox" checked={selected} className="h-4 w-4 p-0 accent-brand"
                  aria-label={`Ghi nhận sức khỏe cho ${child.fullName}`}
                  onChange={(event) => {
                    form.setValue(`rows.${index}.selected`, event.target.checked);
                    form.clearErrors(`rows.${index}`);
                    setError(null);
                  }} />
              </span>
              <span className="break-words font-semibold">{child.fullName}</span>
            </label>
          )}
          {date ? (existing ? (
            <p className="text-muted">Đã điểm danh · {ATTENDANCE_STATUS_LABELS[existing.status]}</p>
          ) : (
            <FormField id={`${fieldId}-status`} error={row?.status?.message} className="max-w-xs">
              <Select id={`${fieldId}-status`} options={attendanceOptions} error={row?.status?.message}
                aria-label={`Điểm danh cho ${child.fullName}`} className="min-h-11"
                {...form.register(`rows.${index}.status`)} />
            </FormField>
          )) : (
            <fieldset hidden={!selected} disabled={!selected} className="min-w-0 space-y-2">
              <FormField id={`${fieldId}-mood`} label="Tâm trạng" required={selected} error={row?.mood?.message}>
                <Select id={`${fieldId}-mood`} aria-label={`Tâm trạng của ${child.fullName}`}
                  options={[...MOOD_OPTIONS]} placeholder="Chọn tâm trạng" className="min-h-11" error={row?.mood?.message}
                  {...form.register(`rows.${index}.mood`, { validate: (value) => !form.getValues(`rows.${index}.selected`) || isMood(value) || "Vui lòng chọn tâm trạng." })} />
              </FormField>
              <FormField id={`${fieldId}-temperature`} label="Nhiệt độ (°C)" error={row?.temperature?.message}>
                <Input id={`${fieldId}-temperature`} aria-label={`Nhiệt độ của ${child.fullName}`} className="min-h-11"
                  type="number" min={30} max={45} step={0.1} error={row?.temperature?.message}
                  {...form.register(`rows.${index}.temperature`, { validate: (value) => !form.getValues(`rows.${index}.selected`) || validateTemperature(value) })} />
              </FormField>
              <FormField id={`${fieldId}-notes`} label="Ghi chú" required={selected} error={row?.notes?.message}>
                <Textarea id={`${fieldId}-notes`} aria-label={`Ghi chú cho ${child.fullName}`} rows={2}
                  className="block min-h-20 resize-none" error={row?.notes?.message}
                  {...form.register(`rows.${index}.notes`, { validate: (value) => !form.getValues(`rows.${index}.selected`) || validateNotes(value) })} />
              </FormField>
            </fieldset>
          )}
        </div>
      );
    },
  }];

  const loading = Boolean(date && today.isPending);
  const unavailable = Boolean(date && (today.isError || needsRefresh));
  const allDone = Boolean(date && today.isSuccess && children.every((child) => records.has(child.id)));
  const done = results.length > 0 || uncertain || allDone;
  const content = (
    <div className="max-h-[calc(100dvh-15rem)] min-h-20 min-w-0 space-y-3 overflow-y-auto">
      <h2 className="break-words text-base font-semibold text-foreground">{className} · {children.length} trẻ</h2>
      {!date && !done && <p>Đã chọn {rows.filter((row) => row.selected).length}/{children.length} trẻ. Chỉ điền và lưu cho trẻ được chọn.</p>}
      {!done && date && !loading && !unavailable && <p>Trẻ chưa điểm danh được chọn sẵn Có mặt. Hãy đổi trạng thái của trẻ vắng trước khi xác nhận.</p>}
      <div ref={notice} tabIndex={-1} className="space-y-2">
        {error && <div role="alert" className="space-y-1 rounded-lg bg-danger-bg p-3 text-sm text-danger">
          <p>{error.message}</p>
          {!!error.errors?.length && <ul className="list-inside list-disc">
            {error.errors.map((message, index) => {
              const match = /^items\[(\d+)\](?:\.\w+)?:\s*(.+)$/.exec(message);
              const child = match && children[submittedIndexes[Number(match[1])]];
              return <li key={index}>{child && match ? `${child.fullName}: ${match[2]}` : message}</li>;
            })}
          </ul>}
          {uncertain && <p>Hãy đối chiếu bản ghi đã lưu trước khi ghi lại để tránh trùng.</p>}
        </div>}
        {results.length > 0 && <p role="status" className="rounded-lg bg-success-bg p-3 text-sm text-success">Đã nhận kết quả cho {results.length} trẻ.</p>}
      </div>
      {unavailable && <StatusMessage status="error"
        message={today.error?.message ?? "Vui lòng tải lại điểm danh hôm nay."}
        onRetry={() => void today.refetch().then((response) => setNeedsRefresh(response.isError))} />}
      {loading ? <StatusMessage status="loading" title="Đang tải điểm danh hôm nay" /> : results.length > 0 ? (
        <DataTable data={results} keyExtractor={(row) => row.childId} columns={[{
          key: "name", header: "Kết quả từng trẻ", className: "whitespace-normal",
          render: (row) => <div className="break-words"><p className="font-semibold">{row.name}</p><p>{row.outcome} · {row.detail}</p></div>,
        }]} />
      ) : allDone ? <StatusMessage status="empty" title="Cả lớp đã điểm danh" message="Cả lớp đã điểm danh hôm nay." /> : !unavailable && (
        <form noValidate onSubmit={(event) => event.preventDefault()}>
          <fieldset disabled={working || uncertain} className="min-w-0 space-y-3">
            <DataTable columns={columns} data={children} keyExtractor={(child) => child.id} />
          </fieldset>
        </form>
      )}
    </div>
  );
  return <ConfirmDialog isOpen title={date ? "Xác nhận điểm danh cả lớp" : "Ghi sức khỏe nhanh cả lớp"}
    description={content} layout="stacked" compactHeader isLoading={working} hideCancel={done}
    confirmText={done || unavailable || loading ? "Đóng" : date ? "Xác nhận lưu" : "Lưu"}
    onClose={() => { if (!lock.current) onClose(); }}
    onConfirm={() => {
      if (lock.current) return;
      if (done || unavailable || loading) onClose();
      else void form.handleSubmit(submit)();
    }} />;
}
