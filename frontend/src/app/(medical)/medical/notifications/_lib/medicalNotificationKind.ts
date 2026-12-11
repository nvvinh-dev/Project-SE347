import { getWeekStart } from "@/lib/menu";
import { formatIncidentNotification } from "./formatIncidentNotification";

export type MedicalNotificationKind = "incident" | "menuAllergy" | "other";

// Bảng thông báo không có cột loại; Y tế nhận hai loại (FR-NOTI-02) nên nhận ra theo câu do máy chủ
// tạo: sự cố mới (IncidentService) và thực đơn tuần trùng thành phần gây dị ứng (MenuService).
export function medicalNotificationKind(message: string): MedicalNotificationKind {
  if (formatIncidentNotification(message)) return "incident";
  if (message.startsWith("Thực đơn tuần từ ")) return "menuAllergy";
  return "other";
}

// Ngày đầu tuần trong câu "Thực đơn tuần từ dd/MM/yyyy ..." của MenuService, dạng yyyy-MM-dd;
// câu không đúng mẫu hoặc ngày không hợp lệ thì trả null.
export function menuAllergyWeekStart(message: string): string | null {
  const match = /^Thực đơn tuần từ (\d{2})\/(\d{2})\/(\d{4}) /.exec(message);
  return match ? getWeekStart(`${match[3]}-${match[2]}-${match[1]}`) : null;
}

export const medicalNotificationTitles: Record<MedicalNotificationKind, string> = {
  incident: "Thông báo sự cố",
  menuAllergy: "Thực đơn trùng dị ứng",
  other: "Thông báo",
};
