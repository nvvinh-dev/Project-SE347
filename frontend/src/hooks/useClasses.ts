import { useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/axios";
import { sortByVietnameseName } from "@/lib/vietnameseName";
import { useApiQuery, useApiMutation } from "./useApiQuery";
import type { ApiResponse } from "@/types/auth";
import type {
  GradeLevelResponse,
  ClassResponse,
  ClassPlacementResponse,
  SaveClassRequest,
  AssignClassRequest,
  BatchAssignClassRequest,
  AssignHomeroomTeacherRequest,
  AssignAssistantTeachersRequest,
} from "@/types/class";

export const GRADE_LEVELS_QUERY_KEY = ["grade-levels"] as const;
export const CLASSES_QUERY_KEY = ["classes"] as const;
export const CLASS_PLACEMENTS_QUERY_KEY = ["class-placements"] as const;

/**
 * Lấy danh sách 3 khối lớp cố định (GET /api/grade-levels)
 */
export function useGradeLevels() {
  return useApiQuery<GradeLevelResponse[]>({
    queryKey: GRADE_LEVELS_QUERY_KEY,
    queryFn: async () => {
      const response = await apiClient.get<ApiResponse<GradeLevelResponse[]>>("/api/grade-levels");
      return response.data.data ?? [];
    },
  });
}

/**
 * Lấy danh sách lớp học đang hoạt động theo thứ tự khối và tên (GET /api/classes)
 */
export function useClasses(enabled = true) {
  return useApiQuery<ClassResponse[]>({
    queryKey: CLASSES_QUERY_KEY,
    enabled,
    queryFn: async () => {
      const response = await apiClient.get<ApiResponse<ClassResponse[]>>("/api/classes");
      return response.data.data ?? [];
    },
  });
}

/**
 * Tạo lớp học mới theo khối (POST /api/classes)
 */
export function useCreateClass() {
  const queryClient = useQueryClient();
  return useApiMutation<ClassResponse, SaveClassRequest>({
    mutationFn: async (data) => {
      const response = await apiClient.post<ApiResponse<ClassResponse>>("/api/classes", data);
      return response.data.data!;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CLASSES_QUERY_KEY });
    },
    onError: (error) => {
      if (error.status === 404 || error.status === 409) {
        queryClient.invalidateQueries({ queryKey: CLASSES_QUERY_KEY });
        queryClient.invalidateQueries({ queryKey: GRADE_LEVELS_QUERY_KEY });
      }
    },
  });
}

/**
 * Cập nhật thông tin lớp học (PUT /api/classes/{id})
 */
export function useUpdateClass() {
  const queryClient = useQueryClient();
  return useApiMutation<ClassResponse, { classId: string; data: SaveClassRequest }>({
    mutationFn: async ({ classId, data }) => {
      const response = await apiClient.put<ApiResponse<ClassResponse>>(
        `/api/classes/${classId}`,
        data
      );
      return response.data.data!;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CLASSES_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: CLASS_PLACEMENTS_QUERY_KEY });
    },
    onError: (error) => {
      if (error.status === 404 || error.status === 409) {
        queryClient.invalidateQueries({ queryKey: CLASSES_QUERY_KEY });
        queryClient.invalidateQueries({ queryKey: CLASS_PLACEMENTS_QUERY_KEY });
      }
    },
  });
}

/**
 * Lưu trữ lớp học một chiều (POST /api/classes/{id}/archive)
 */
export function useArchiveClass() {
  const queryClient = useQueryClient();
  return useApiMutation<ClassResponse, { classId: string }>({
    mutationFn: async ({ classId }) => {
      const response = await apiClient.post<ApiResponse<ClassResponse>>(
        `/api/classes/${classId}/archive`
      );
      return response.data.data!;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CLASSES_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: CLASS_PLACEMENTS_QUERY_KEY });
    },
    onError: (error) => {
      if (error.status === 404 || error.status === 409) {
        queryClient.invalidateQueries({ queryKey: CLASSES_QUERY_KEY });
        queryClient.invalidateQueries({ queryKey: CLASS_PLACEMENTS_QUERY_KEY });
      }
    },
  });
}

/**
 * Lấy danh sách trẻ cần xếp lớp (GET /api/class-placements)
 */
export function useClassPlacements() {
  return useApiQuery<ClassPlacementResponse[]>({
    queryKey: CLASS_PLACEMENTS_QUERY_KEY,
    queryFn: async () => {
      const response = await apiClient.get<ApiResponse<ClassPlacementResponse[]>>("/api/class-placements");
      return sortByVietnameseName(response.data.data ?? [], (child) => child.fullName);
    },
  });
}

/**
 * Xếp trẻ vào lớp hoặc gỡ khỏi lớp (PUT /api/class-placements/{childId})
 */
export function useAssignClass() {
  const queryClient = useQueryClient();
  return useApiMutation<ClassPlacementResponse, { childId: string; data: AssignClassRequest }>({
    mutationFn: async ({ childId, data }) => {
      const response = await apiClient.put<ApiResponse<ClassPlacementResponse>>(
        `/api/class-placements/${childId}`,
        data
      );
      return response.data.data!;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CLASS_PLACEMENTS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: CLASSES_QUERY_KEY });
    },
    onError: (error) => {
      // Khi gặp xung đột dữ liệu (409) hoặc dữ liệu đã bị xóa (404), tự động đồng bộ lại cache
      if (error.status === 409 || error.status === 404) {
        queryClient.invalidateQueries({ queryKey: CLASS_PLACEMENTS_QUERY_KEY });
        queryClient.invalidateQueries({ queryKey: CLASSES_QUERY_KEY });
      }
    },
  });
}

/**
 * Xếp nhiều trẻ chưa xếp lớp vào cùng một lớp trong một lần gửi (PUT /api/class-placements/batch)
 * AC-CLASS-13 & D39 mục 21: Tất cả hoặc không, tối đa 50 trẻ mỗi lô
 */
export function useBatchAssignClass() {
  const queryClient = useQueryClient();
  return useApiMutation<ClassPlacementResponse[], BatchAssignClassRequest>({
    mutationFn: async (data) => {
      const response = await apiClient.put<ApiResponse<ClassPlacementResponse[]>>(
        "/api/class-placements/batch",
        data
      );
      return response.data.data ?? [];
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CLASS_PLACEMENTS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: CLASSES_QUERY_KEY });
    },
    onError: (error) => {
      if (error.status === 409 || error.status === 404) {
        queryClient.invalidateQueries({ queryKey: CLASS_PLACEMENTS_QUERY_KEY });
        queryClient.invalidateQueries({ queryKey: CLASSES_QUERY_KEY });
      }
    },
  });
}

/**
 * Phân công hoặc gỡ giáo viên chủ nhiệm (PUT /api/classes/{id}/homeroom-teacher)
 */
export function useAssignHomeroomTeacher() {
  const queryClient = useQueryClient();
  return useApiMutation<ClassResponse, { classId: string; data: AssignHomeroomTeacherRequest }>({
    mutationFn: async ({ classId, data }) => {
      const response = await apiClient.put<ApiResponse<ClassResponse>>(
        `/api/classes/${classId}/homeroom-teacher`,
        data
      );
      return response.data.data!;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CLASSES_QUERY_KEY });
    },
    onError: (error) => {
      // Khi gặp xung đột (409) hoặc lớp không tồn tại (404), đồng bộ lại danh sách lớp
      if (error.status === 409 || error.status === 404) {
        queryClient.invalidateQueries({ queryKey: CLASSES_QUERY_KEY });
      }
    },
  });
}

/**
 * Phân công hoặc gỡ toàn bộ giáo viên phụ của lớp (PUT /api/classes/{id}/assistant-teachers)
 * FR-CLASS-02: Toàn bộ danh sách id giáo viên phụ, rỗng [] là gỡ hết
 */
export function useAssignAssistantTeachers() {
  const queryClient = useQueryClient();
  return useApiMutation<ClassResponse, { classId: string; data: AssignAssistantTeachersRequest }>({
    mutationFn: async ({ classId, data }) => {
      const response = await apiClient.put<ApiResponse<ClassResponse>>(
        `/api/classes/${classId}/assistant-teachers`,
        data
      );
      return response.data.data!;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CLASSES_QUERY_KEY });
    },
    onError: (error) => {
      // Khi gặp xung đột (409) hoặc lớp không tồn tại (404), đồng bộ lại danh sách lớp
      if (error.status === 409 || error.status === 404) {
        queryClient.invalidateQueries({ queryKey: CLASSES_QUERY_KEY });
      }
    },
  });
}
