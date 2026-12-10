namespace NhaTre.Application.DTOs.AllergyWarnings;

// Một lần giáo viên xác nhận cảnh báo dị ứng (D39 mục 19). AllergenCodes là tập thành phần gây dị ứng đang trùng lúc xác
// nhận, xếp theo thứ tự danh mục; thực đơn đổi sau đó thì tập này vẫn giữ nguyên làm bằng chứng (AC-HEALTH-22).
// Không kèm id giáo viên (D45)
public record AllergyAcknowledgementResponse(
    IReadOnlyList<string> AllergenCodes,
    string AcknowledgedByTeacherName,
    DateTime AcknowledgedAtUtc);
