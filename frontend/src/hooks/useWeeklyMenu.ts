import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { apiClient, ApiError, toApiError } from "@/lib/axios";
import type { ApiResponse } from "@/types/auth";
import type { Allergen, CreateWeeklyMenuRequest, UpdateWeeklyMenuRequest, WeeklyMenuResponse } from "@/types/menu";
import { useApiMutation, useApiQuery } from "./useApiQuery";
import { MY_CHILDREN_QUERY_KEY } from "./useMyChildren";

export const WEEKLY_MENU_QUERY_KEY = ["weekly-menus"] as const;
const menuKey = (userId: string | undefined, week: string, childId?: string) =>
  childId ? [...WEEKLY_MENU_QUERY_KEY, userId, week, childId] : [...WEEKLY_MENU_QUERY_KEY, userId, week];

function readData<T>(response: ApiResponse<T>, status: number, fallbackMessage: string) {
  if (!response.success || !response.data) {
    throw new ApiError(response.message ?? fallbackMessage, response.errors, status);
  }
  return response.data;
}

/** Phụ huynh truyền thêm `childId` để mỗi ngày có `matchedAllergenCodes` (AC-MENU-05); `ready` false thì chờ biết con đang chọn rồi mới tải. */
export function useWeeklyMenu(weekStartDate: string, childId?: string, ready = true) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useApiQuery<WeeklyMenuResponse | null>({
    queryKey: menuKey(user?.userId, weekStartDate, childId),
    enabled: ready && !!weekStartDate && (user?.role === "Accountant" || user?.role === "Parent"),
    retry: (count, error) => count < 1 && error.status !== 400 && error.status !== 403 && error.status !== 404,
    queryFn: async ({ signal }) => {
      try {
        const response = await apiClient.get<ApiResponse<WeeklyMenuResponse>>("/api/weekly-menus", {
          params: childId ? { weekStartDate, childId } : { weekStartDate }, signal,
        });
        return readData(response.data, response.status, "Không thể tải thực đơn tuần.");
      } catch (error) {
        const apiError = toApiError(error);
        if (apiError.status === 404) {
          // Có childId thì 404 còn có thể là trẻ không còn thuộc phụ huynh: lúc đó làm mới danh sách con, không coi là tuần trống.
          // Chuỗi dưới phải khớp message trong MenuController (backend); đổi câu chữ thì 404 trẻ bị hiểu thành tuần chưa có thực đơn.
          if (childId && apiError.message.includes("Không tìm thấy trẻ")) {
            void queryClient.invalidateQueries({ queryKey: [...MY_CHILDREN_QUERY_KEY, user?.userId], exact: true });
            throw apiError;
          }
          // GET theo tuần: 404 là tuần chưa lập thực đơn, không phải lỗi tải trang.
          return null;
        }
        throw apiError;
      }
    },
  });
}

/** Danh mục dị nguyên cố định (D39 mục 19) nên chỉ tải một lần mỗi phiên. */
export function useAllergens() {
  return useApiQuery<Allergen[]>({
    queryKey: ["allergens"],
    staleTime: Infinity,
    retry: (count, error) => count < 1 && error.status !== 403 && error.status !== 404,
    queryFn: async ({ signal }) => {
      const response = await apiClient.get<ApiResponse<Allergen[]>>("/api/allergens", { signal });
      return readData(response.data, response.status, "Không thể tải danh mục dị nguyên.");
    },
  });
}

export function useCreateWeeklyMenu() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useApiMutation<WeeklyMenuResponse, CreateWeeklyMenuRequest>({
    mutationFn: async (data) => {
      const response = await apiClient.post<ApiResponse<WeeklyMenuResponse>>("/api/weekly-menus", data);
      return readData(response.data, response.status, "Không thể tạo thực đơn tuần.");
    },
    onSuccess: (menu) => {
      queryClient.setQueryData(menuKey(user?.userId, menu.weekStartDate), menu);
      return queryClient.invalidateQueries({ queryKey: menuKey(user?.userId, menu.weekStartDate), exact: true });
    },
    onError: (error, data) => {
      if (error.status === 409) {
        return queryClient.invalidateQueries({ queryKey: menuKey(user?.userId, data.weekStartDate), exact: true });
      }
    },
  });
}

export function useUpdateWeeklyMenu() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useApiMutation<WeeklyMenuResponse, { id: string; weekStartDate: string; data: UpdateWeeklyMenuRequest }>({
    mutationFn: async ({ id, data }) => {
      const response = await apiClient.put<ApiResponse<WeeklyMenuResponse>>(`/api/weekly-menus/${id}`, data);
      return readData(response.data, response.status, "Không thể cập nhật thực đơn tuần.");
    },
    onSuccess: (menu) => {
      queryClient.setQueryData(menuKey(user?.userId, menu.weekStartDate), menu);
      return queryClient.invalidateQueries({ queryKey: menuKey(user?.userId, menu.weekStartDate), exact: true });
    },
    onError: (error, data) => {
      if (error.status === 404) {
        return queryClient.invalidateQueries({ queryKey: menuKey(user?.userId, data.weekStartDate), exact: true });
      }
    },
  });
}
