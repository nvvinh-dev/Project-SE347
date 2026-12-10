import { useEffect, useRef } from "react";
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

const ALLERGENS_QUERY_KEY = ["allergens"] as const;

/**
 * Danh mục thành phần gây dị ứng (D39 mục 19). Danh mục chỉ thêm mục "Khác" chứ không sửa hay xóa, nên tải lại sau 5 phút là đủ.
 * `codesInUse` là các mã màn hình đang hiện (ví dụ mã đã gắn cho thực đơn): có mã chưa nằm trong danh mục đang giữ, tức là người khác
 * vừa thêm mục "Khác", thì tải lại danh mục ngay. Mỗi tập mã thiếu chỉ tải lại một lần để mã không còn tồn tại không gây lặp.
 */
export function useAllergens(codesInUse: readonly string[] = []) {
  const query = useAllergenCatalog();
  const { data, isFetching, refetch } = query;
  const refetchedFor = useRef("");
  const missing = data ? [...new Set(codesInUse)].filter((code) => !data.some((item) => item.code === code)).sort().join(",") : "";
  useEffect(() => {
    if (!missing || isFetching || refetchedFor.current === missing) return;
    refetchedFor.current = missing;
    void refetch();
  }, [missing, isFetching, refetch]);
  return query;
}

function useAllergenCatalog() {
  return useApiQuery<Allergen[]>({
    queryKey: ALLERGENS_QUERY_KEY,
    staleTime: 5 * 60 * 1000,
    retry: (count, error) => count < 1 && error.status !== 403 && error.status !== 404,
    queryFn: async ({ signal }) => {
      const response = await apiClient.get<ApiResponse<Allergen[]>>("/api/allergens", { signal });
      return readData(response.data, response.status, "Không thể tải danh mục thành phần gây dị ứng.");
    },
  });
}

/** Chuẩn hóa tên để so trùng giống backend: Unicode NFC, gộp khoảng trắng, không phân biệt hoa thường. */
export function allergenNameKey(name: string) {
  return name.normalize("NFC").trim().split(/\s+/).join(" ").toLocaleLowerCase("vi");
}

/** Kết quả thêm mục "Khác": `created` false là tên đã có sẵn (409), màn hình báo "đã có" thay vì "đã thêm". */
export interface CreateAllergenResult {
  allergen: Allergen;
  created: boolean;
}

/**
 * Thêm mục "Khác" vào danh mục. 409 là tên vừa được người khác thêm: tải lại danh mục rồi trả mục trùng tên,
 * để màn hình chọn luôn mục đó như khi tạo mới.
 */
export function useCreateAllergen() {
  const queryClient = useQueryClient();
  return useApiMutation<CreateAllergenResult, string>({
    mutationFn: async (name) => {
      try {
        const response = await apiClient.post<ApiResponse<Allergen>>("/api/allergens", { name });
        return { allergen: readData(response.data, response.status, "Không thể thêm thành phần gây dị ứng."), created: true };
      } catch (error) {
        const apiError = toApiError(error);
        if (apiError.status !== 409) throw apiError;
        const response = await apiClient.get<ApiResponse<Allergen[]>>("/api/allergens");
        const allergens = readData(response.data, response.status, apiError.message);
        queryClient.setQueryData(ALLERGENS_QUERY_KEY, allergens);
        const existing = allergens.find((item) => allergenNameKey(item.name) === allergenNameKey(name));
        if (!existing) throw apiError;
        return { allergen: existing, created: false };
      }
    },
    onSuccess: ({ allergen }) => {
      queryClient.setQueryData<Allergen[]>(ALLERGENS_QUERY_KEY, (current) =>
        !current || current.some((item) => item.code === allergen.code) ? current : [...current, allergen]);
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
