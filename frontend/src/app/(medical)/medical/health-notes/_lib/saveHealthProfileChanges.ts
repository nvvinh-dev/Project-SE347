import type { SchoolChild } from "@/types/health";
import type { Allergen } from "@/types/menu";

export function saveHealthProfileChanges(
  changes: { healthNotes?: string; allergenCodes?: string[] },
  saveNotes: (value: string) => Promise<SchoolChild>,
  saveAllergens: (codes: string[]) => Promise<Allergen[]>,
) {
  // Hai API độc lập: giữ kết quả từng phần để không báo thành công cho phần bị lỗi.
  return Promise.allSettled([
    changes.healthNotes !== undefined ? saveNotes(changes.healthNotes) : Promise.resolve(null),
    changes.allergenCodes !== undefined ? saveAllergens(changes.allergenCodes) : Promise.resolve(null),
  ] as const);
}
