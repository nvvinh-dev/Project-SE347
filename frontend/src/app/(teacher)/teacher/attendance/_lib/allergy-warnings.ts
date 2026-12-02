import { apiClient, ApiError } from "@/lib/axios";
import type { ApiResponse } from "@/types/auth";

export type Acknowledgement = {
  allergenCodes: string[];
  acknowledgedByTeacherName: string;
  acknowledgedAtUtc: string;
};
export type AllergyWarning = {
  childId: string;
  childFullName: string;
  matchedAllergenCodes: string[];
  menuDescription: string;
  isAcknowledged: boolean;
  latestAcknowledgement: Acknowledgement | null;
};

function invalid(): never {
  throw new ApiError("Chưa thể đọc kết quả cảnh báo dị ứng từ máy chủ. Vui lòng tải lại.", null, null);
}
function codes(value: unknown): value is string[] {
  return Array.isArray(value) && value.length > 0 && value.every((code) => typeof code === "string" && code.trim()) && new Set(value).size === value.length;
}
export function readAcknowledgement(value: unknown): Acknowledgement {
  if (!value || typeof value !== "object") return invalid();
  const item = value as Acknowledgement;
  if (!codes(item.allergenCodes) || typeof item.acknowledgedByTeacherName !== "string" ||
    typeof item.acknowledgedAtUtc !== "string" || !/(Z|[+-]\d{2}:\d{2})$/i.test(item.acknowledgedAtUtc) ||
    !Number.isFinite(Date.parse(item.acknowledgedAtUtc))) return invalid();
  return item;
}
export function readWarnings(value: unknown): AllergyWarning[] {
  if (!Array.isArray(value)) return invalid();
  const ids = new Set<string>();
  for (const item of value) {
    if (!item || typeof item.childId !== "string" || !item.childId.trim() || ids.has(item.childId) ||
      typeof item.childFullName !== "string" || !item.childFullName.trim() || typeof item.menuDescription !== "string" ||
      !codes(item.matchedAllergenCodes) || typeof item.isAcknowledged !== "boolean" ||
      (item.isAcknowledged && !item.latestAcknowledgement)) return invalid();
    if (item.latestAcknowledgement !== null) readAcknowledgement(item.latestAcknowledgement);
    ids.add(item.childId);
  }
  return value;
}
export function dataFrom(response: ApiResponse<unknown>, status: number): unknown {
  if (!response?.success || response.data == null) {
    throw new ApiError(response?.message ?? "Chưa thể đọc dữ liệu từ máy chủ.", response?.errors ?? null, status);
  }
  return response.data;
}
export async function getAllergyWarnings(signal?: AbortSignal) {
  const result = await apiClient.get<ApiResponse<unknown>>("/api/homeroom-allergy-warnings", { signal, timeout: 20_000 });
  return readWarnings(dataFrom(result.data, result.status));
}
export async function acknowledgeAllergy(childId: string) {
  const result = await apiClient.post<ApiResponse<unknown>>("/api/allergy-acknowledgements", { childId }, { timeout: 20_000 });
  if (result.status !== 201) return invalid();
  return readAcknowledgement(dataFrom(result.data, result.status));
}
export function sameWarning(left: AllergyWarning, right: AllergyWarning) {
  return left.menuDescription === right.menuDescription && left.matchedAllergenCodes.length === right.matchedAllergenCodes.length &&
    left.matchedAllergenCodes.every((code) => right.matchedAllergenCodes.includes(code));
}
export function acknowledgementTime(value: string) {
  return new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(value));
}
