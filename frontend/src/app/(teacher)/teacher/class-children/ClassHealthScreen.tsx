"use client";

import { useForm, useWatch } from "react-hook-form";
import { useAuth } from "@/context/AuthContext";
import { PageHeader } from "@/components/layout/PageHeader";
import { LinkButton } from "@/components/ui/LinkButton";
import { Select } from "@/components/ui/Select";
import { FormField } from "@/components/ui/FormField";
import { StatusMessage } from "@/components/ui/StatusMessage";
import { useApiQuery } from "@/hooks/useApiQuery";
import { getHomeroomChildren } from "@/lib/attendance";
import { ChildAllergens } from "../_components/ChildAllergens";

export function ClassHealthScreen() {
  const { user } = useAuth();
  const form = useForm({ defaultValues: { childId: "" } });
  const childId = useWatch({ control: form.control, name: "childId" });
  const roster = useApiQuery({
    queryKey: ["teacher-homeroom-children", user?.userId], queryFn: ({ signal }) => getHomeroomChildren(signal),
    enabled: user?.role === "Teacher", retry: false, staleTime: 0, refetchOnWindowFocus: "always", refetchInterval: 60_000,
  });
  const selected = roster.data?.find((child) => child.id === childId);
  return <div className="min-w-0 space-y-5">
    <PageHeader title="Lưu ý sức khỏe lớp" description="Xem lưu ý sức khỏe và thành phần gây dị ứng của trẻ thuộc lớp bạn phụ trách">
      <LinkButton href="/teacher/attendance#allergy-warnings">Cảnh báo dị ứng hôm nay</LinkButton>
    </PageHeader>
    {roster.isPending ? <StatusMessage status="loading" />
      : roster.isError ? <StatusMessage status="error" message={roster.error.message} onRetry={() => void roster.refetch()} />
      : !roster.data?.length ? <StatusMessage status="empty" title="Chưa có trẻ trong lớp phụ trách" message="Danh sách trẻ sẽ xuất hiện khi bạn được phân công lớp có trẻ." />
      : <section className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-4">
        <form onSubmit={(event) => event.preventDefault()}>
          <FormField id="class-health-child" label="Trẻ trong lớp">
            <Select id="class-health-child" placeholder="Chọn trẻ để xem thông tin" options={roster.data.map((child) => ({ value: child.id, label: child.fullName }))} {...form.register("childId")} />
          </FormField>
        </form>
        {selected && user ? <div key={`${user.userId}-${selected.id}`} className="min-w-0 space-y-4">
          <h2 className="wrap-anywhere text-base font-semibold text-foreground">{selected.fullName}</h2>
          <div className="rounded-lg border border-border p-3">
            <h3 className="text-sm font-semibold text-foreground">Lưu ý sức khỏe</h3>
            <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm text-muted">{selected.healthNotes?.trim() || "Chưa ghi nhận lưu ý sức khỏe."}</p>
          </div>
          <ChildAllergens userId={user.userId} childId={selected.id} />
          <p className="text-xs text-muted">Giáo viên chỉ xem thông tin. Liên hệ Y tế khi cần cập nhật.</p>
        </div> : <StatusMessage status="empty" title={childId ? "Trẻ không còn trong danh sách lớp" : "Chọn một trẻ"} message="Chọn trẻ trong lớp bạn phụ trách để xem lưu ý sức khỏe và thành phần gây dị ứng." />}
      </section>}
  </div>;
}
