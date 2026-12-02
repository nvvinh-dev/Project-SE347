"use client";

import { useApiQuery } from "@/hooks/useApiQuery";
import { apiClient, ApiError } from "@/lib/axios";
import { StatusMessage } from "@/components/ui/StatusMessage";
import type { ApiResponse } from "@/types/auth";
import type { Allergen } from "@/types/menu";
import { dataFrom } from "../attendance/_lib/allergy-warnings";

export function ChildAllergens({ childId, userId }: { childId: string; userId: string }) {
  const query = useApiQuery<Allergen[]>({
    queryKey: ["teacher-child-allergens", userId, childId], retry: false, staleTime: 0,
    refetchOnWindowFocus: "always", refetchInterval: 30_000, networkMode: "always",
    queryFn: async ({ signal }) => {
      const result = await apiClient.get<ApiResponse<unknown>>(`/api/children/${encodeURIComponent(childId)}/allergens`, { signal, timeout: 20_000 });
      const data = dataFrom(result.data, result.status);
      if (!Array.isArray(data) || data.some((item) => !item || typeof item.code !== "string" || typeof item.name !== "string")) {
        throw new ApiError("Chưa thể đọc thành phần gây dị ứng của trẻ. Vui lòng thử lại.", null, null);
      }
      return data;
    },
  });
  return <div className="min-w-0 space-y-2 rounded-lg border border-border bg-card p-3">
    <h4 className="text-sm font-semibold text-foreground">Thành phần gây dị ứng của trẻ</h4>
    {query.isPending ? <StatusMessage status="loading" />
      : query.isError ? <StatusMessage status="error" message={query.error.message} onRetry={() => void query.refetch()} />
      : !query.data.length ? <StatusMessage status="empty" title="Chưa ghi nhận thành phần gây dị ứng" message="Y tế cập nhật thông tin thành phần gây dị ứng của trẻ." />
      : <ul className="list-disc space-y-1 pl-5 text-sm text-foreground">{query.data.map((item) => <li key={item.code} className="wrap-anywhere">{item.name}</li>)}</ul>}
  </div>;
}
