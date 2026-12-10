"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { useApiMutation, useApiQuery } from "@/hooks/useApiQuery";
import { apiClient, ApiError } from "@/lib/axios";
import type { ApiResponse } from "@/types/auth";
import type { Allergen } from "@/types/menu";
import { readAllergens, readWarningDays, type AllergyWarningDay } from "./allergies";

const childKey = (userId: string | undefined, childId: string) => ["medical-child-allergens", userId, childId];
const warningsKey = (userId: string | undefined) => ["medical-allergy-warnings", userId];

function dataFrom(response: ApiResponse<unknown>, status: number): unknown {
  if (!response?.success || response.data == null) {
    throw new ApiError(response?.message ?? "Chưa thể đọc kết quả từ máy chủ. Vui lòng thử lại.", response?.errors ?? null, status);
  }
  return response.data;
}

export function useChildAllergens(childId: string) {
  const { user } = useAuth();
  return useApiQuery<Allergen[]>({
    queryKey: childKey(user?.userId, childId), enabled: user?.role === "Medical" && Boolean(childId),
    retry: false, networkMode: "always",
    queryFn: async ({ signal }) => {
      const response = await apiClient.get<ApiResponse<unknown>>(`/api/children/${encodeURIComponent(childId)}/allergens`, { signal, timeout: 20_000 });
      return readAllergens(dataFrom(response.data, response.status));
    },
  });
}

export function useSaveChildAllergens(childId: string) {
  const { user } = useAuth();
  const client = useQueryClient();
  return useApiMutation<Allergen[], string[]>({
    retry: false, networkMode: "always",
    mutationFn: async (allergenCodes) => {
      await client.cancelQueries({ queryKey: childKey(user?.userId, childId) });
      const response = await apiClient.put<ApiResponse<unknown>>(`/api/children/${encodeURIComponent(childId)}/allergens`, { allergenCodes }, { timeout: 20_000 });
      return readAllergens(dataFrom(response.data, response.status));
    },
    onSuccess: async (allergens) => {
      await client.cancelQueries({ queryKey: childKey(user?.userId, childId) });
      client.setQueryData(childKey(user?.userId, childId), allergens);
      await client.invalidateQueries({ queryKey: warningsKey(user?.userId) });
    },
    onError: async (error) => {
      // Hồ sơ sẽ đọc lại thành phần gây dị ứng trước khi mở khóa lưu; cảnh báo cũng cần được làm mới.
      if (error.status === null) await client.invalidateQueries({ queryKey: warningsKey(user?.userId) });
    },
  });
}

export function useAllergyWarnings(weekStartDate: string) {
  const { user } = useAuth();
  return useApiQuery<AllergyWarningDay[]>({
    queryKey: [...warningsKey(user?.userId), weekStartDate], enabled: user?.role === "Medical" && Boolean(weekStartDate),
    retry: false, networkMode: "always",
    queryFn: async ({ signal }) => {
      const response = await apiClient.get<ApiResponse<unknown>>("/api/allergy-warnings", { params: { weekStartDate }, signal, timeout: 20_000 });
      return readWarningDays(dataFrom(response.data, response.status), weekStartDate);
    },
  });
}
