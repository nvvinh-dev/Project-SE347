import { Button } from "@/components/ui/Button";
import { formatFollowUpTime, outcomeLabels, type AbsenceToday, type Outcome } from "./_lib/absence-follow-ups";

export default function AbsenceContactCard({ child, disabled, onRecord }: {
  child: AbsenceToday;
  disabled: boolean;
  onRecord: (outcome: Outcome) => void;
}) {
  const history = [...child.followUps].sort((a, b) => Date.parse(a.recordedAtUtc) - Date.parse(b.recordedAtUtc));
  const latest = history.at(-1);
  return (
    <article aria-label={`Liên hệ cho ${child.childFullName}`} className="min-w-0 space-y-2.5 rounded-xl border border-border bg-card p-3 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="wrap-anywhere text-sm font-semibold text-foreground">{child.childFullName}</h3>
          <p className="wrap-anywhere text-xs text-muted">{child.className} · Vắng không phép</p>
        </div>
        <span className={`rounded-lg border px-2 py-1 text-xs font-medium ${!child.pickupPersons.length || !latest
          ? "border-warning-border bg-warning-bg text-warning"
          : latest.outcome === "Reached" ? "border-success-border bg-success-bg text-success"
            : "border-danger-border bg-danger-bg text-danger"}`}>
          {!child.pickupPersons.length ? "Thiếu thông tin người đón" : latest ? outcomeLabels[latest.outcome] : "Chưa liên hệ"}
        </span>
      </div>
      {child.pickupPersons.length ? (
        <ul className="space-y-2" aria-label="Người đón đã đăng ký">
          {[...child.pickupPersons].sort((a, b) => a.priority - b.priority).map((person, index) => (
            <li key={`${person.priority}-${index}`} className="min-w-0 rounded-lg border border-border bg-card px-3 py-2 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
                <p className="min-w-0 flex-1 basis-36 wrap-anywhere text-sm font-semibold text-foreground">
                  {person.fullName} <span className="font-normal text-muted">({person.relationship})</span>
                </p>
                <span className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium ${person.priority === 1 ? "bg-brand-subtle text-brand-text" : "bg-background text-muted"}`}>
                  {person.priority === 1 ? "Người đón chính" : "Người dự phòng"}
                </span>
              </div>
              <p className="mt-1 wrap-anywhere text-sm text-muted">SĐT: {person.phoneNumber}</p>
            </li>
          ))}
        </ul>
      ) : <p className="text-xs text-muted">Chưa có thông tin người đón đã đăng ký. Cần bổ sung thông tin người đón trước khi ghi kết quả liên hệ.</p>}
      {child.pickupPersons.length > 0 && latest?.outcome !== "Reached" && <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" className="min-h-11 max-w-full justify-self-start px-3 text-xs sm:text-sm" disabled={disabled} onClick={() => onRecord("Reached")}>Liên lạc được</Button>
        <Button variant="secondary" className="min-h-11 max-w-full justify-self-end px-3 text-xs sm:text-sm" disabled={disabled} onClick={() => onRecord("Unreachable")}>Không liên lạc được</Button>
      </div>}
      <details className="text-xs text-muted">
        <summary className="min-h-6 cursor-pointer py-0.5 font-medium text-foreground focus-visible:outline-2 focus-visible:outline-brand">
          Các lần liên hệ ({history.length})
        </summary>
        {history.length ? <ol className="space-y-2 border-l border-border pl-3">
          {history.map((record, index) => <li key={index} className="space-y-1">
            <p className="font-semibold text-foreground">{outcomeLabels[record.outcome]}</p>
            <p className="wrap-anywhere">{record.recordedByTeacherName} · {formatFollowUpTime(record.recordedAtUtc)}</p>
            {record.note && <p className="whitespace-pre-wrap wrap-anywhere text-foreground">{record.note}</p>}
          </li>)}
        </ol> : <p>Chưa ghi nhận lần liên hệ nào.</p>}
      </details>
    </article>
  );
}
