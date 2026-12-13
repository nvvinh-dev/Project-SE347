import { apiClient, ApiError } from "@/lib/axios";
import { compareVietnameseNames } from "@/lib/vietnameseName";
import type { ApiResponse } from "@/types/auth";
import type { AbsenceFollowUpResponse } from "@/types/attendance";

export type Outcome = AbsenceFollowUpResponse["outcome"];
export type FollowUpRequest = { outcome: Outcome; note: string | null };
export interface AbsenceToday {
  attendanceId: string;
  childId: string;
  childFullName: string;
  classId: string;
  className: string;
  pickupPersons: { priority: number; fullName: string; relationship: string; phoneNumber: string }[];
  followUps: AbsenceFollowUpResponse[];
}

export const outcomeLabels: Record<Outcome, string> = {
  Reached: "Liên lạc được",
  Unreachable: "Không liên lạc được",
};

function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isFollowUp(value: unknown): value is AbsenceFollowUpResponse {
  if (!value || typeof value !== "object") return false;
  const item = value as AbsenceFollowUpResponse;
  return (item.outcome === "Reached" || item.outcome === "Unreachable") &&
    isText(item.recordedAtUtc) &&
    Number.isFinite(Date.parse(item.recordedAtUtc));
}

function displayText(value: unknown): string {
  return isText(value) ? value.trim() : "—";
}

function normalizeFollowUp(record: AbsenceFollowUpResponse): AbsenceFollowUpResponse {
  return {
    ...record,
    note: isText(record.note) ? record.note : null,
    recordedByTeacherName: displayText(record.recordedByTeacherName),
  };
}

export async function getAbsencesToday(signal?: AbortSignal): Promise<AbsenceToday[]> {
  const response = await apiClient.get<ApiResponse<AbsenceToday[]>>("/api/absence-follow-ups/today", { signal });
  const items = response.data?.data;
  if (!response.data?.success || !Array.isArray(items) || items.some((item) =>
    !item || !isText(item.attendanceId) ||
    !Array.isArray(item.pickupPersons) || item.pickupPersons.some((person) =>
      !person || ![1, 2].includes(person.priority)) ||
    !Array.isArray(item.followUps) || !item.followUps.every(isFollowUp)) ||
    new Set(items.map((item) => item.attendanceId)).size !== items.length) {
    throw new ApiError("Danh sách liên hệ không hợp lệ. Vui lòng tải lại.", null, response.status);
  }
  // Giữ nhóm theo lớp như backend, trong cùng lớp sắp theo tên.
  const vietnamese = new Intl.Collator("vi");
  return [...items].sort((a, b) => vietnamese.compare(a.className ?? "", b.className ?? "") ||
    compareVietnameseNames(a.childFullName ?? "", b.childFullName ?? "")).map((item) => ({
    ...item,
    childFullName: displayText(item.childFullName),
    className: displayText(item.className),
    pickupPersons: item.pickupPersons.map((person) => ({
      priority: person.priority,
      fullName: displayText(person.fullName),
      relationship: displayText(person.relationship),
      phoneNumber: displayText(person.phoneNumber),
    })),
    followUps: item.followUps.map(normalizeFollowUp),
  }));
}

export async function createFollowUp(attendanceId: string, request: FollowUpRequest): Promise<AbsenceFollowUpResponse> {
  const response = await apiClient.post<ApiResponse<AbsenceFollowUpResponse>>(
    `/api/attendances/${encodeURIComponent(attendanceId)}/follow-ups`, request,
  );
  const record = response.data?.data;
  if (response.status !== 201 || !response.data?.success || !isFollowUp(record) ||
    record.outcome !== request.outcome) {
    throw new ApiError("Chưa xác định được kết quả ghi liên hệ. Hãy tải lại danh sách trước khi ghi thêm.", null, response.status);
  }
  return normalizeFollowUp(record);
}

export function formatFollowUpTime(value: string) {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  }).format(new Date(value));
}
