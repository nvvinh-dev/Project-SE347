"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { StatusMessage } from "@/components/ui/StatusMessage";
import { useApiMutation, useApiQuery } from "@/hooks/useApiQuery";
import { useAllergens } from "@/hooks/useWeeklyMenu";
import { ApiError, toApiError } from "@/lib/axios";
import { getVietnamDate } from "@/lib/attendance";
import { ChildAllergens } from "../_components/ChildAllergens";
import { acknowledgeAllergy, acknowledgementTime, getAllergyWarnings, sameWarning, type AllergyWarning } from "./_lib/allergy-warnings";

export default function AllergyWarningsSection({ userId, date }: { userId: string; date: string }) {
  const [selection, setSelection] = useState<AllergyWarning | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [notice, setNotice] = useState<{ success: boolean; text: string } | null>(null);
  // Khóa đồng bộ để hai lần chạm trước khi render không tạo hai bản ghi chỉ ghi.
  const lock = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const restoreFocus = useRef(false);
  const query = useApiQuery({
    queryKey: ["teacher-allergy-warnings", userId, date], queryFn: ({ signal }) => getAllergyWarnings(signal),
    retry: false, staleTime: 0, networkMode: "always", refetchOnWindowFocus: "always", refetchInterval: 30_000,
  });
  const catalog = useAllergens();
  const mutation = useApiMutation({ mutationFn: acknowledgeAllergy, retry: false, networkMode: "always" });
  const name = (code: string) => catalog.data?.find((item) => item.code === code)?.name ?? code;
  useEffect(() => {
    if (!selection && restoreFocus.current) {
      restoreFocus.current = false;
      heading.current?.focus();
    }
  }, [selection]);
  function close() { restoreFocus.current = true; setSelection(null); }
  async function refresh() {
    if (lock.current) return;
    const latest = await query.refetch();
    if (latest.isSuccess) { setBlocked(false); setNotice(null); }
    void catalog.refetch();
  }
  async function confirm() {
    if (!selection || lock.current || blocked) return;
    lock.current = true;
    setWorking(true);
    let sent = false;
    try {
      if (getVietnamDate() !== date) throw new ApiError("Ngày đã thay đổi. Vui lòng xem cảnh báo hôm nay trước khi xác nhận.", null, 409);
      const latest = await query.refetch();
      if (!latest.isSuccess) throw latest.error;
      const current = latest.data.find((item) => item.childId === selection.childId);
      if (!current) throw new ApiError("Trẻ không còn cảnh báo hôm nay. Danh sách đã được cập nhật.", null, 409);
      if (current.isAcknowledged) throw new ApiError("Cảnh báo đã được xác nhận. Danh sách đã được cập nhật.", null, 409);
      if (!sameWarning(current, selection)) throw new ApiError("Cảnh báo vừa thay đổi. Hãy xem lại thành phần gây dị ứng và thực đơn trước khi xác nhận.", null, 409);
      if (getVietnamDate() !== date) throw new ApiError("Ngày đã thay đổi. Vui lòng tải lại cảnh báo hôm nay.", null, 409);
      sent = true;
      const record = await mutation.mutateAsync(selection.childId);
      close();
      setNotice({ success: true, text: `Đã ghi nhận xác nhận cho ${selection.childFullName}: ${record.acknowledgedByTeacherName || "—"}, ${acknowledgementTime(record.acknowledgedAtUtc)} (giờ Việt Nam).` });
      await query.refetch();
    } catch (failure) {
      const error = toApiError(failure);
      close();
      const uncertain = sent && (error.status === null || error.status < 400 || error.status >= 500);
      setBlocked(uncertain);
      setNotice({ success: false, text: [error.message, ...(error.errors ?? []), uncertain ? "Chưa xác định được kết quả lưu. Bấm Tải lại cảnh báo và kiểm tra người, giờ xác nhận trước khi thử lại." : ""].filter(Boolean).join(" ") });
      if (sent) await query.refetch();
    } finally { lock.current = false; setWorking(false); }
  }
  const unavailable = working || blocked || query.isError || catalog.isPending || catalog.isError || getVietnamDate() !== date;
  return <section id="allergy-warnings" aria-labelledby="allergy-warnings-title" className="min-w-0 scroll-mt-20 space-y-3 rounded-xl border border-border bg-card p-3 sm:p-4">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0 flex-1 space-y-1">
        <h2 id="allergy-warnings-title" ref={heading} tabIndex={-1} className="text-base font-semibold text-foreground">Cảnh báo dị ứng hôm nay</h2>
        <p className="text-xs leading-relaxed text-muted">Xem thành phần gây dị ứng trùng với món hôm nay và xác nhận từng trẻ trước bữa ăn.</p>
      </div>
      <Button variant="secondary" size="sm" className="h-11 shrink-0" aria-label="Tải lại cảnh báo" title="Tải lại cảnh báo" disabled={working || query.isFetching} onClick={() => void refresh()}>
        <svg aria-hidden="true" className={`h-4 w-4 shrink-0 ${query.isFetching ? "animate-spin" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M20 7v5h-5M4 17v-5h5M6.1 7a7 7 0 0 1 11.55-1.3L20 8M4 16l2.35 2.3A7 7 0 0 0 17.9 17" />
        </svg>
        Tải lại
      </Button>
    </div>
    {notice && <p role={notice.success ? "status" : "alert"} className={`wrap-anywhere rounded-lg border p-3 text-sm ${notice.success ? "border-success-border bg-success-bg text-success" : "border-warning-border bg-warning-bg text-warning"}`}>{notice.text}</p>}
    {catalog.isError && <StatusMessage status="error" title="Không thể tải tên thành phần gây dị ứng" message={catalog.error.message} onRetry={() => void catalog.refetch()} />}
    {catalog.isPending && <StatusMessage status="loading" title="Đang tải tên thành phần gây dị ứng..." />}
    {query.isPending ? <StatusMessage status="loading" title="Đang tải cảnh báo dị ứng..." />
      : query.isError ? <StatusMessage status="error" message={query.error.message} onRetry={() => void refresh()} />
      : !query.data.length ? <StatusMessage status="empty" title="Không có cảnh báo dị ứng hôm nay" message="Chưa có thực đơn hôm nay hoặc không có thành phần gây dị ứng trùng với trẻ trong lớp bạn phụ trách." />
      : <ul className="grid min-w-0 items-start gap-3 xl:grid-cols-2" aria-busy={query.isFetching}>
        {query.data.map((child) => <li key={child.childId} className={`min-w-0 space-y-3 rounded-xl border p-3 sm:p-4 ${child.isAcknowledged ? "border-border bg-background" : "border-danger-border bg-danger-bg"}`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className="min-w-0 flex-1 basis-36 wrap-anywhere text-sm font-semibold text-foreground">{child.childFullName}</h3>
            <span className={`text-xs font-semibold ${child.isAcknowledged ? "text-success" : "text-danger"}`}>{child.isAcknowledged ? "Đã xác nhận" : "Chưa xác nhận"}</span>
          </div>
          <p className="wrap-anywhere text-sm text-foreground"><span className="font-semibold">Thành phần gây dị ứng trùng: </span>{child.matchedAllergenCodes.map(name).join(", ")}</p>
          <p tabIndex={0} aria-label={`Thực đơn hôm nay của ${child.childFullName}`} className="max-h-48 overflow-y-auto whitespace-pre-wrap wrap-anywhere text-sm text-foreground"><span className="font-semibold">Thực đơn hôm nay: </span>{child.menuDescription}</p>
          {child.latestAcknowledgement && <div className="wrap-anywhere text-xs leading-relaxed text-muted">
            {!child.isAcknowledged && <p className="font-semibold text-danger">Lần xác nhận trước không còn hiệu lực. Cần xác nhận lại.</p>}
            <p>{child.isAcknowledged ? "Người xác nhận" : "Người xác nhận trước"}: {child.latestAcknowledgement.acknowledgedByTeacherName || "—"}</p>
            <p>Thời điểm: {acknowledgementTime(child.latestAcknowledgement.acknowledgedAtUtc)} (giờ Việt Nam)</p>
            {!child.isAcknowledged && <p>Thành phần đã xác nhận trước: {child.latestAcknowledgement.allergenCodes.map(name).join(", ")}</p>}
          </div>}
          <div className="flex flex-wrap gap-2">
            {!child.isAcknowledged && <Button size="sm" className="min-h-11" disabled={unavailable} aria-label={`Xác nhận cảnh báo cho ${child.childFullName}`} onClick={() => { setNotice(null); setSelection(child); }}>Xác nhận đã xem</Button>}
            <Button variant="secondary" size="sm" className="ml-auto min-h-11" aria-expanded={expanded === child.childId} onClick={() => setExpanded(expanded === child.childId ? null : child.childId)}> {expanded === child.childId ? "Ẩn" : "Xem"} thành phần của trẻ</Button>
          </div>
          {expanded === child.childId && <ChildAllergens userId={userId} childId={child.childId} />}
        </li>)}
      </ul>}
    {selection && createPortal(<ConfirmDialog isOpen title="Xác nhận đã xem cảnh báo" compactHeader layout="stacked" confirmText="Xác nhận đã xem" cancelText="Hủy" isLoading={working} onClose={close} onConfirm={() => void confirm()}
      description={<div className="max-h-[35dvh] space-y-3 overflow-y-auto wrap-anywhere">
        <p className="font-semibold text-foreground">{selection.childFullName}</p>
        <ul className="space-y-3 font-normal text-foreground">
          <li className="flex items-start gap-2"><span aria-hidden="true">-</span><p className="min-w-0 flex-1">Thành phần gây dị ứng trùng: {selection.matchedAllergenCodes.map(name).join(", ")}</p></li>
          <li className="flex items-start gap-2"><span aria-hidden="true">-</span><p className="min-w-0 flex-1 whitespace-pre-wrap">Thực đơn hôm nay: {selection.menuDescription}</p></li>
        </ul>
        <p>Xác nhận bạn đã xem cảnh báo và kiểm tra phần ăn của trẻ trước bữa ăn. Lần xác nhận được lưu với người và thời điểm, không thể sửa hoặc xóa.</p>
      </div>} />, document.body)}
  </section>;
}
