"use client";

import { useRouter } from "next/navigation";
import { HealthProfileEditor } from "./HealthProfileEditor";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { LinkButton } from "@/components/ui/LinkButton";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { StatusMessage } from "@/components/ui/StatusMessage";
import { useSchoolChildren } from "@/hooks/useSchoolChildren";
import { formatDateOfBirth } from "@/lib/growth-measurements";

interface DirectoryFormValues { search: string; notesFilter: string }

function searchable(value: string) {
  return value.toLocaleLowerCase("vi-VN").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
}

export function HealthNotesScreen() {
  const formId = useId();
  const router = useRouter();
  const [profileDirty, setProfileDirty] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const childrenQuery = useSchoolChildren();
  const [childId, setChildId] = useState<string | null>(null);
  const [pendingChildId, setPendingChildId] = useState<string | null>(null);
  const detailRef = useRef<HTMLElement>(null);
  const directoryRef = useRef<HTMLElement>(null);
  const directory = useForm<DirectoryFormValues>({ defaultValues: { search: "", notesFilter: "all" } });
  const search = useWatch({ control: directory.control, name: "search" });
  const notesFilter = useWatch({ control: directory.control, name: "notesFilter" });
  const hasUnsavedChanges = profileDirty;
  const schoolChildren = useMemo(() => childrenQuery.data ?? [], [childrenQuery.data]);
  const selectedChild = schoolChildren.find((child) => child.id === childId);
  const filteredChildren = useMemo(() => {
    const term = searchable((search ?? "").trim());
    return schoolChildren.filter((child) => (!term || searchable(child.fullName).includes(term)) &&
      (notesFilter === "with" ? Boolean(child.healthNotes?.trim()) : notesFilter === "without" ? !child.healthNotes?.trim() : true));
  }, [schoolChildren, search, notesFilter]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  function selectChild(nextId: string) {
    const child = schoolChildren.find((item) => item.id === nextId);
    if (!child) return;
    setProfileDirty(false);
    setChildId(child.id);
    setPendingChildId(null);
    requestAnimationFrame(() => {
      detailRef.current?.focus({ preventScroll: true });
      if (window.innerWidth < 1024) detailRef.current?.scrollIntoView({ block: "start" });
    });
  }

  function closeProfile() {
    setProfileDirty(false);
    setChildId(null);
    setPendingChildId(null);
    requestAnimationFrame(() => {
      directoryRef.current?.focus({ preventScroll: true });
      if (window.innerWidth < 1024) directoryRef.current?.scrollIntoView({ block: "start" });
    });
  }

  return (
    <div className="w-full min-w-0 space-y-4 sm:space-y-5">
      <PageHeader title="Lưu ý sức khỏe" description="Ghi lưu ý sức khỏe và thành phần gây dị ứng theo thông tin phụ huynh cung cấp">
        <LinkButton href="/medical/allergy-warnings" variant="primary" disabled={isBusy}
          onNavigate={(event) => { if (hasUnsavedChanges) { event.preventDefault(); setPendingChildId("warnings"); } }}>
          Cảnh báo dị ứng tuần
        </LinkButton>
      </PageHeader>

      {childrenQuery.isLoading ? <StatusMessage status="loading" title="Đang tải danh sách trẻ toàn trường..." />
        : childrenQuery.isError && !childrenQuery.data ? <StatusMessage status="error" title="Không thể tải danh sách trẻ" message={childrenQuery.error.message}
          onRetry={() => { void childrenQuery.refetch(); }} />
        : schoolChildren.length === 0 ? <StatusMessage status="empty" title="Chưa có trẻ để ghi lưu ý" message="Danh sách trẻ toàn trường hiện chưa có hồ sơ nào." />
        : <>
          {childrenQuery.isError && <div role="alert" className="rounded-xl border border-danger-border bg-danger-bg p-4 text-sm text-danger break-words [overflow-wrap:anywhere]">
            Chưa thể cập nhật danh sách trẻ mới nhất: {childrenQuery.error.message}. Bạn có thể tải lại danh sách.
          </div>}

          <section aria-label="Tìm và lọc lưu ý sức khỏe" className="rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5">
            <form onSubmit={(event) => event.preventDefault()} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_auto]">
              <FormField id={`${formId}-search`} label="Tìm trẻ" className="col-span-2 min-w-0 sm:col-span-1">
                <Input id={`${formId}-search`} type="search" className="min-h-11" placeholder="Tìm trẻ..." {...directory.register("search")} />
              </FormField>
              <FormField id={`${formId}-filter`} label="Lưu ý" className="min-w-0">
                <Select id={`${formId}-filter`} className="min-h-11" aria-label="Lọc lưu ý sức khỏe"
                  options={[{ value: "all", label: "Tất cả" }, { value: "with", label: "Có lưu ý" }, { value: "without", label: "Chưa có" }]}
                  {...directory.register("notesFilter")} />
              </FormField>
              <Button variant="secondary" size="sm" className="h-11 w-11 shrink-0 p-0 sm:w-auto sm:px-3" disabled={childrenQuery.isFetching || isBusy}
                aria-label="Tải lại" title="Tải lại" aria-busy={childrenQuery.isFetching} onClick={() => { void childrenQuery.refetch(); }}>
                <svg aria-hidden="true" className={`h-4 w-4 shrink-0 ${childrenQuery.isFetching ? "animate-spin" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M20 7v5h-5M4 17v-5h5M6.1 7a7 7 0 0 1 11.55-1.3L20 8M4 16l2.35 2.3A7 7 0 0 0 17.9 17" />
                </svg>
                <span className="hidden sm:inline">Tải lại</span>
              </Button>
            </form>
          </section>

          <div className={`grid min-w-0 items-start gap-4 lg:gap-5 ${selectedChild ? "lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" : ""}`}>
            <section ref={directoryRef} tabIndex={-1} aria-label="Danh sách trẻ và lưu ý" className={`min-w-0 scroll-mt-20 space-y-3 rounded-xl border border-border bg-card p-4 shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-brand/30 sm:p-5 ${selectedChild ? "hidden lg:block lg:p-4 lg:h-[max(32rem,calc(100dvh-17rem))] lg:overflow-y-auto" : ""}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-foreground">Danh sách trẻ</h2>
                <p className="text-xs text-muted" aria-live="polite">{filteredChildren.length} trẻ</p>
              </div>
              {filteredChildren.length === 0 ? <StatusMessage status="empty" title="Không có trẻ phù hợp" message="Thử tên khác hoặc thay đổi bộ lọc lưu ý."
                action={<Button variant="secondary" onClick={() => directory.reset()}>Xóa bộ lọc</Button>} />
                : <ul className={`grid min-w-0 gap-3 ${selectedChild ? "" : "sm:grid-cols-2 xl:grid-cols-3"}`}>
                  {filteredChildren.map((child) => <li key={child.id} className="min-w-0">
                    <Button variant="ghost" data-child-id={child.id} aria-pressed={child.id === childId}
                      aria-label={`Xem lưu ý của ${child.fullName}, sinh ngày ${formatDateOfBirth(child.dateOfBirth)}`}
                      disabled={isBusy} onClick={() => {
                        if (child.id === childId) return;
                        if (hasUnsavedChanges) setPendingChildId(child.id); else selectChild(child.id);
                      }}
                      className={`h-full w-full min-w-0 items-start rounded-xl border p-3 text-left shadow-xs active:bg-card focus:ring-0! focus-visible:ring-2! focus-visible:ring-border-hover sm:p-4 lg:p-3 xl:p-4 ${child.id === childId ? "border-muted-light bg-border hover:border-muted-light hover:bg-border" : "border-border bg-card hover:border-border-hover hover:bg-background"}`}>
                      <span className="block w-full min-w-0 space-y-2.5">
                        <span className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                          <span className="block min-w-0 flex-[1_1_9rem]">
                            <span className="block break-words text-sm font-semibold text-foreground [overflow-wrap:anywhere]">{child.fullName}</span>
                            <span className="mt-1 block text-xs font-normal text-muted">Ngày sinh: {formatDateOfBirth(child.dateOfBirth)}</span>
                          </span>
                          <span className={`shrink-0 rounded-md px-2 py-1 text-xs font-medium ${child.healthNotes?.trim() ? "bg-warning-bg text-warning" : "bg-background text-muted"}`}>
                            {child.healthNotes?.trim() ? "Có lưu ý sức khỏe" : "Chưa có lưu ý"}
                          </span>
                        </span>
                        <span className={`line-clamp-2 whitespace-pre-wrap break-words text-sm font-normal leading-relaxed [overflow-wrap:anywhere] ${child.healthNotes?.trim() ? "text-foreground" : "italic text-muted-light"}`}>
                          {child.healthNotes?.trim() ? child.healthNotes : "Chưa có ghi chú dị ứng hoặc bệnh nền"}
                        </span>
                      </span>
                    </Button>
                  </li>)}
                </ul>}
            </section>

            {selectedChild && <section ref={detailRef} tabIndex={-1} aria-label="Hồ sơ lưu ý sức khỏe" data-testid="health-notes-detail"
              className="min-w-0 scroll-mt-20 overflow-hidden rounded-xl border border-border bg-card shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-brand/30 lg:scroll-mt-6 lg:max-h-[max(32rem,calc(100dvh-17rem))] lg:overflow-y-auto">
              <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-3 border-b border-border bg-brand-subtle/50 p-4 sm:p-5">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-brand-text">Hồ sơ lưu ý sức khỏe</p>
                  <h2 id={`${formId}-profile-heading`} className="mt-1 break-words text-lg font-semibold text-foreground [overflow-wrap:anywhere]">{selectedChild.fullName}</h2>
                  <p className="mt-1 text-sm text-muted">Ngày sinh: {formatDateOfBirth(selectedChild.dateOfBirth)}</p>
                </div>
                <Button variant="ghost" size="sm" className="-mt-3 -mr-3 h-10 w-10 shrink-0 p-0" disabled={isBusy}
                  aria-label="Thu gọn hồ sơ lưu ý sức khỏe" title="Về danh sách trẻ"
                  onClick={() => { if (hasUnsavedChanges) setPendingChildId(""); else closeProfile(); }}>
                  <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" d="m6 6 12 12M6 18 18 6" /></svg>
                </Button>
              </div>

              <div className="p-4 sm:p-5">
                <HealthProfileEditor key={selectedChild.id} child={selectedChild} notesReadFailed={childrenQuery.isError}
                  reloadChild={async () => {
                    const result = await childrenQuery.refetch();
                    return result.isSuccess ? result.data.find((item) => item.id === selectedChild.id) : undefined;
                  }}
                  onDirtyChange={setProfileDirty} onBusyChange={setIsBusy} />
              </div>
            </section>}
          </div>
        </>}

      <ConfirmDialog isOpen={pendingChildId !== null} title="Bỏ thay đổi chưa lưu?" layout="stacked" compactHeader
        description="Lưu ý sức khỏe hoặc lựa chọn thành phần gây dị ứng chưa được lưu. Bỏ thay đổi sẽ làm mất phần vừa nhập."
        confirmText="Bỏ thay đổi" cancelText="Tiếp tục sửa" onClose={() => setPendingChildId(null)}
        onConfirm={() => {
          if (pendingChildId === "warnings") { setProfileDirty(false); setPendingChildId(null); router.push("/medical/allergy-warnings"); }
          else if (pendingChildId === "") closeProfile();
          else if (pendingChildId) selectChild(pendingChildId);
        }} />
    </div>
  );
}
