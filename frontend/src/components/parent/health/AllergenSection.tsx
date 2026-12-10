"use client";

import Link from "next/link";
import { ICON_PATHS, SectionCard } from "@/components/parent/health/SectionCard";
import { RefreshErrorNotice } from "@/components/parent/RefreshErrorNotice";
import { StatusMessage } from "@/components/ui/StatusMessage";
import { useParentChildAllergens } from "@/hooks/useParentHealth";

/** Danh sách thành phần gây dị ứng Nhân viên Y tế đã ghi cho bé (FR-HEALTH-08). Chỉ đọc. */
export function AllergenSection({ childId, childName }: { childId: string; childName: string }) {
  const allergens = useParentChildAllergens(childId);
  // Lỗi tạm thời giữ dữ liệu cũ; lỗi ngoài phạm vi phải ẩn toàn bộ dữ liệu đã lưu.
  const hasVisibleData = allergens.data !== undefined
    && allergens.error?.status !== 403 && allergens.error?.status !== 404;
  const list = hasVisibleData ? allergens.data ?? [] : [];

  return (
    <SectionCard
      id="child-allergens-heading"
      iconPath={ICON_PATHS.alert}
      tone="peach"
      title="Thành phần gây dị ứng"
      subtitle={`Do Nhân viên Y tế ghi cho ${childName}`}
      aside={list.length > 0 && `${list.length} thành phần`}
    >
      <div aria-busy={allergens.isFetching}>
        {allergens.isLoading ? (
          <div role="status"><StatusMessage status="loading" title="Đang tải thành phần gây dị ứng…" /></div>
        ) : !hasVisibleData ? (
          <div role="alert">
            <StatusMessage
              status="error"
              title="Không thể tải thành phần gây dị ứng"
              message={allergens.error?.message}
              onRetry={() => { void allergens.refetch(); }}
            />
          </div>
        ) : (
          <>
            {allergens.isError && (
              <RefreshErrorNotice
                className="border-b border-warning-border px-4 py-3 sm:px-5"
                message={allergens.error.message}
                isFetching={allergens.isFetching}
                onRetry={() => { void allergens.refetch(); }}
              />
            )}
            <div className="p-3 sm:p-4">
              {list.length === 0 ? (
                <p className="rounded-xl border border-brand-border bg-brand-subtle px-4 py-3.5 text-sm text-foreground">
                  Chưa ghi nhận thành phần gây dị ứng nào cho bé.
                </p>
              ) : (
                <ul aria-label="Thành phần gây dị ứng của bé" className="flex flex-wrap gap-2">
                  {list.map((item) => (
                    <li key={item.code}
                      className="inline-flex max-w-full items-center gap-2 rounded-full border border-danger-border bg-danger-bg px-3.5 py-1.5 text-sm font-medium text-red-700 [overflow-wrap:anywhere]">
                      <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
                      {item.name}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </div>
      <p className="flex flex-wrap items-start gap-x-1 gap-y-1 border-t border-border bg-background/40 px-4 py-3 text-sm text-muted sm:px-5">
        <span>Thông tin này chỉ do Nhân viên Y tế cập nhật; nếu chưa đúng, vui lòng báo nhà trường.</span>
        <Link href={`/parent/menu?childId=${encodeURIComponent(childId)}`} className="font-medium text-brand-text underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
          Xem ngày trùng trên thực đơn tuần
        </Link>
      </p>
    </SectionCard>
  );
}
