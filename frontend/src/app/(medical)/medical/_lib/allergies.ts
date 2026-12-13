import { shiftMenuDate } from "@/lib/menu";
import { ApiError } from "@/lib/axios";
import { sortByVietnameseName } from "@/lib/vietnameseName";
import type { Allergen } from "@/types/menu";

export interface AllergyWarningChild {
  childId: string;
  childFullName: string;
  matchedAllergenCodes: string[];
  isAcknowledged: boolean;
}
export interface AllergyWarningDay {
  date: string;
  dayOfWeek: number;
  children: AllergyWarningChild[];
}

export function readAllergens(value: unknown): Allergen[] {
  if (!Array.isArray(value) || !value.every((item) => item &&
    typeof item.code === "string" && item.code.length > 0 && typeof item.name === "string") ||
    new Set(value.map((item) => item.code)).size !== value.length) {
    throw new ApiError("Danh sách thành phần gây dị ứng từ máy chủ không hợp lệ. Vui lòng tải lại.", null, null);
  }
  return value;
}

export function readWarningDays(value: unknown, weekStartDate: string): AllergyWarningDay[] {
  if (!Array.isArray(value) || !value.every((day) => day &&
    typeof day.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day.date) &&
    Number.isInteger(day.dayOfWeek) && day.dayOfWeek >= 1 && day.dayOfWeek <= 7 &&
    Array.isArray(day.children) && day.children.every((child: AllergyWarningChild) => child &&
      typeof child.childId === "string" && typeof child.childFullName === "string" &&
      typeof child.isAcknowledged === "boolean" && Array.isArray(child.matchedAllergenCodes) &&
      child.matchedAllergenCodes.length > 0 && child.matchedAllergenCodes.every((code) => typeof code === "string")))) {
    throw new ApiError("Dữ liệu cảnh báo từ máy chủ không hợp lệ. Vui lòng tải lại.", null, null);
  }
  if (new Set(value.map((day) => day.date)).size !== value.length ||
    value.some((day) => day.date !== shiftMenuDate(weekStartDate, day.dayOfWeek - 1))) {
    throw new ApiError("Ngày cảnh báo không khớp tuần đã chọn. Vui lòng tải lại.", null, null);
  }
  return value.map((day: AllergyWarningDay) => ({ ...day, children: sortByVietnameseName(day.children, (child) => child.childFullName) }));
}
