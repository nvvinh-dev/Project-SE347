namespace NhaTre.Application.DTOs.AllergyWarnings;

// Một trẻ lớp mình có cảnh báo dị ứng hôm nay (D45): id, họ tên, mã dị nguyên trùng, mô tả thực đơn của ngày,
// đã xác nhận hay chưa và lần xác nhận gần nhất của hôm nay; không kèm lớp hay dữ liệu sức khỏe khác, như
// HomeroomChildResponse. Mã dị nguyên xếp theo thứ tự danh mục, tên tiếng Việt lấy từ GET api/allergens.
// LatestAcknowledgement là null khi hôm nay chưa ai xác nhận trẻ này; có giá trị mà IsAcknowledged false nghĩa
// là thực đơn hoặc dị nguyên trùng đã đổi sau lần đó, giáo viên phải xác nhận lại (AC-HEALTH-22)
public record HomeroomAllergyWarningResponse(
    Guid ChildId,
    string ChildFullName,
    IReadOnlyList<string> MatchedAllergenCodes,
    string MenuDescription,
    bool IsAcknowledged,
    AllergyAcknowledgementResponse? LatestAcknowledgement);
