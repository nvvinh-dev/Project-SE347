"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { PageHeader } from "@/components/layout/PageHeader";
import { ChildSelect } from "@/components/parent/ChildSelect";
import { MenuWeekPicker } from "@/components/parent/menu/MenuWeekPicker";
import { RefreshErrorNotice } from "@/components/parent/RefreshErrorNotice";
import { WeeklyMenuView } from "@/components/parent/menu/WeeklyMenuView";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { StatusMessage } from "@/components/ui/StatusMessage";
import { useMyChildren } from "@/hooks/useMyChildren";
import { useAllergens, useWeeklyMenu } from "@/hooks/useWeeklyMenu";
import { currentMenuWeek } from "@/lib/menu";

function ParentMenuContent() {
  // Link từ trang Sức khỏe mang theo con đang xem; id lạ thì về con đầu tiên.
  const initialChildId = useSearchParams().get("childId") ?? "";
  const [week, setWeek] = useState(currentMenuWeek);
  const children = useMyChildren();
  const { control } = useForm<{ childId: string }>({ defaultValues: { childId: initialChildId } });
  const selectedChildId = useWatch({ control, name: "childId" });
  const childOptions = children.data ?? [];
  // Con đã bị gỡ liên kết thì về con đầu tiên còn lại; không có con thì vẫn xem được thực đơn chung.
  const child = childOptions.find((item) => item.id === selectedChildId) ?? childOptions[0];
  const menu = useWeeklyMenu(week, child?.id, !children.isLoading);
  const allergens = useAllergens();
  const allergenNames = useMemo(
    () => new Map((allergens.data ?? []).map((item) => [item.code, item.name])), [allergens.data]);
  const hasCachedData = menu.data !== undefined && menu.error?.status !== 403;

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader title="Thực đơn tuần" description="Các bữa ăn trong tuần của nhà trường" />
      <MenuWeekPicker week={week} onWeekChange={setWeek} />
      {child && (
        <section aria-label="Chọn con để đối chiếu dị ứng" className="rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="w-full min-w-0 sm:max-w-sm">
              <FormField id="menu-child" label="Đối chiếu dị ứng cho bé" className="[&_label]:text-sm">
                <Controller
                  name="childId"
                  control={control}
                  render={({ field }) => (
                    <ChildSelect {...field} id="menu-child" value={child.id} options={childOptions} />
                  )}
                />
              </FormField>
            </div>
            <p className="min-w-0 text-xs leading-relaxed text-muted sm:max-w-sm sm:text-right sm:text-sm">
              Ngày có món trùng thành phần gây dị ứng của bé sẽ được đánh dấu.
            </p>
          </div>
        </section>
      )}
      {children.isError && !child && children.error.status !== 403 && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning-border bg-warning-bg px-4 py-3 text-sm text-foreground">
          <p className="min-w-0 flex-1 basis-48">Chưa tải được danh sách con nên thực đơn chưa đối chiếu dị ứng. {children.error.message}</p>
          <Button size="sm" variant="secondary" disabled={children.isFetching} onClick={() => { void children.refetch(); }}>Thử lại</Button>
        </div>
      )}
      {allergens.isError && !allergens.data && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning-border bg-warning-bg px-4 py-3 text-sm text-foreground">
          <p className="min-w-0 flex-1 basis-48">Chưa tải được tên thành phần gây dị ứng, đang hiện theo mã.</p>
          <Button size="sm" variant="secondary" disabled={allergens.isFetching} onClick={() => { void allergens.refetch(); }}>Thử lại</Button>
        </div>
      )}
      {menu.isError && hasCachedData && (
        <RefreshErrorNotice className="rounded-xl border border-warning-border p-4" title="Không tải lại được thực đơn tuần."
          message={menu.error.message} isFetching={menu.isFetching} onRetry={() => { void menu.refetch(); }} />
      )}
      {/* Query thực đơn còn tắt khi chờ danh sách con nên phải tính cả children.isLoading. */}
      {menu.isLoading || children.isLoading ? (
        <div role="status"><StatusMessage status="loading" title="Đang tải thực đơn tuần…" /></div>
      ) : menu.isError && !hasCachedData ? (
        <div role="alert"><StatusMessage status="error" title="Không thể tải thực đơn tuần" message={menu.error.message}
          action={<Button variant="secondary" size="sm" disabled={menu.isFetching} onClick={() => { void menu.refetch(); }}>Thử lại</Button>} /></div>
      ) : menu.data !== undefined ? (
        menu.data && menu.data.entries.length > 0
          ? <WeeklyMenuView week={week} entries={menu.data.entries} childName={child?.fullName} allergenNames={allergenNames} />
          : <div role="status"><StatusMessage status="empty" title="Chưa có thực đơn cho tuần này." message="Bạn có thể chọn tuần khác để xem thực đơn." /></div>
      ) : null}
    </div>
  );
}

export default function ParentMenuPage() {
  return (
    <Suspense fallback={<div role="status"><StatusMessage status="loading" title="Đang tải thực đơn tuần…" /></div>}>
      <ParentMenuContent />
    </Suspense>
  );
}
