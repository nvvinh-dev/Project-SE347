// Sắp họ tên như sổ lớp ở Việt Nam (trẻ, giáo viên): so tên (chữ cuối) trước, trùng tên mới so họ và tên đệm;
// theo bảng chữ cái tiếng Việt (D trước Đ, O → Ô → Ơ). Backend trả theo cả họ tên nên frontend sắp lại.
const vietnameseCollator = new Intl.Collator("vi");

function splitName(fullName: string): { given: string; rest: string } {
  const words = fullName.trim().split(/\s+/);
  return { given: words[words.length - 1] ?? "", rest: words.slice(0, -1).join(" ") };
}

export function compareVietnameseNames(left: string, right: string): number {
  const a = splitName(left);
  const b = splitName(right);
  return vietnameseCollator.compare(a.given, b.given) || vietnameseCollator.compare(a.rest, b.rest);
}

// Trả mảng mới đã sắp; mảng gốc (có thể là dữ liệu trong cache) giữ nguyên.
export function sortByVietnameseName<T>(items: readonly T[], getName: (item: T) => string): T[] {
  return [...items].sort((a, b) => compareVietnameseNames(getName(a), getName(b)));
}
