import { ApiError } from "@/lib/axios";
import type { ApiResponse } from "@/types/auth";

export function dataFrom(response: ApiResponse<unknown>, status: number): unknown {
  if (!response?.success || response.data == null) {
    throw new ApiError(response?.message ?? "Chưa thể đọc dữ liệu từ máy chủ.", response?.errors ?? null, status);
  }
  return response.data;
}
