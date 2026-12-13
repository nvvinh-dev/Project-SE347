"use client";

import { useAuth } from "@/context/AuthContext";
import { useApiQuery } from "@/hooks/useApiQuery";
import { apiClient, ApiError } from "@/lib/axios";
import type { ApiResponse } from "@/types/auth";
import type { SchoolChild } from "@/types/health";

// Mọi màn hình Y tế dùng cùng key; tách tài khoản để không dùng lại dữ liệu của phiên khác.
export const schoolChildrenKey = (userId: string | undefined) => [
  "medical-school-children", userId,
];

async function getSchoolChildren(signal?: AbortSignal): Promise<SchoolChild[]> {
  const response = await apiClient.get<ApiResponse<SchoolChild[]>>(
    "/api/school-children",
    { signal, timeout: 20_000 }
  );
  const envelope = response.data;
  if (!envelope || envelope.success !== true || envelope.data == null) {
    throw new ApiError(
      envelope?.message ?? "Không thể đọc dữ liệu từ máy chủ. Vui lòng thử lại.",
      envelope?.errors ?? null,
      response.status
    );
  }
  const children = envelope.data;
  if (!Array.isArray(children) || !children.every((child) => child &&
    typeof child.id === "string" && Boolean(child.id) && typeof child.fullName === "string" &&
    typeof child.dateOfBirth === "string" && /^\d{4}-\d{2}-\d{2}$/.test(child.dateOfBirth) &&
    (child.healthNotes === null || typeof child.healthNotes === "string"))) {
    throw new ApiError("Dữ liệu phản hồi từ máy chủ không hợp lệ. Vui lòng tải lại dữ liệu.", null, response.status);
  }
  return [...children].sort(compareByGivenName);
}

// Sắp như sổ lớp ở Việt Nam: so tên trước, trùng tên mới so họ và tên đệm; theo bảng chữ cái tiếng Việt.
const vietnameseCollator = new Intl.Collator("vi");

function splitName(fullName: string): { given: string; rest: string } {
  const words = fullName.trim().split(/\s+/);
  return { given: words[words.length - 1] ?? "", rest: words.slice(0, -1).join(" ") };
}

function compareByGivenName(a: SchoolChild, b: SchoolChild): number {
  const nameA = splitName(a.fullName);
  const nameB = splitName(b.fullName);
  return vietnameseCollator.compare(nameA.given, nameB.given)
    || vietnameseCollator.compare(nameA.rest, nameB.rest)
    || a.dateOfBirth.localeCompare(b.dateOfBirth);
}

export function useSchoolChildren() {
  const { user } = useAuth();
  return useApiQuery<SchoolChild[]>({
    queryKey: schoolChildrenKey(user?.userId),
    queryFn: ({ signal }) => getSchoolChildren(signal),
    enabled: Boolean(user?.userId),
    networkMode: "always",
    retry: false,
    staleTime: 60_000,
  });
}
