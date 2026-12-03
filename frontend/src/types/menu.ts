export type MenuDay = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface MenuEntry {
  dayOfWeek: MenuDay;
  description: string;
  /** Mã trong danh mục dị nguyên; PUT thay cả tuần nên phải gửi lại đủ cho mọi ngày. */
  allergenCodes: string[];
}

export interface Allergen {
  code: string;
  name: string;
}

/** Ngày của thực đơn khi đọc về; `matchedAllergenCodes` chỉ có khi phụ huynh xem kèm `childId` (rỗng là không trùng). */
export interface MenuEntryResponse extends MenuEntry {
  matchedAllergenCodes?: string[] | null;
}

export interface WeeklyMenuResponse {
  id: string;
  weekStartDate: string;
  entries: MenuEntryResponse[];
}

export interface CreateWeeklyMenuRequest {
  weekStartDate: string;
  entries: MenuEntry[];
}

export interface UpdateWeeklyMenuRequest {
  entries: MenuEntry[];
}
