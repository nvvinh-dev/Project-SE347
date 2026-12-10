import { formatIncidentNotification } from "./formatIncidentNotification";

export type MedicalNotificationKind = "incident" | "menuAllergy" | "other";

// Bảng thông báo không có cột loại; Y tế nhận hai loại (FR-NOTI-02) nên nhận ra theo câu do máy chủ
// tạo: sự cố mới (IncidentService) và thực đơn tuần trùng thành phần gây dị ứng (MenuService).
export function medicalNotificationKind(message: string): MedicalNotificationKind {
  if (formatIncidentNotification(message)) return "incident";
  if (message.startsWith("Thực đơn tuần từ ")) return "menuAllergy";
  return "other";
}

export const medicalNotificationTitles: Record<MedicalNotificationKind, string> = {
  incident: "Thông báo sự cố",
  menuAllergy: "Thực đơn trùng dị ứng",
  other: "Thông báo",
};
