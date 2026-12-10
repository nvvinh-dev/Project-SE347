namespace NhaTre.Application.DTOs.AllergyWarnings;

// Dữ liệu Repository đọc cho Service tính cảnh báo dị ứng lúc đọc (D39 mục 19). Không trả ra client.

// Một ngày của thực đơn tuần. UpdatedAt là menu_entries.updated_at, đổi khi mô tả hoặc thành phần gây dị ứng của ngày đổi
// (FR-MENU-03); AllergenCodes xếp theo thứ tự danh mục
public record MenuDayAllergens(int DayOfWeek, string Description, DateTime UpdatedAt, IReadOnlyList<string> AllergenCodes);

// Trẻ có thành phần gây dị ứng trong tập được hỏi. AllergenCodes chỉ gồm các mã nằm trong tập đó, xếp theo thứ tự danh mục
public record ChildAllergenMatch(Guid ChildId, string FullName, IReadOnlyList<string> AllergenCodes);

// Một dòng allergy_acknowledgements kèm họ tên giáo viên đã xác nhận
public record AllergyAcknowledgementRecord(
    Guid ChildId,
    DateOnly AckDate,
    IReadOnlyList<string> AllergenCodes,
    string TeacherFullName,
    DateTime AcknowledgedAt);
