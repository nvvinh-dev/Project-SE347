namespace NhaTre.Application.DTOs.AllergyWarnings;

// Một ngày có thực đơn trong tuần Y tế xem (FR-HEALTH-09, UC-HEALTH-08 A2). DayOfWeek theo ISO 8601 như thực
// đơn tuần: 1 = thứ Hai ... 7 = Chủ nhật. Ngày có thực đơn mà không trẻ nào bị trùng thì Children rỗng; ngày
// không có trong thực đơn thì không có mặt
public record AllergyWarningDayResponse(
    DateOnly Date,
    int DayOfWeek,
    IReadOnlyList<AllergyWarningChildResponse> Children);

// D45: Y tế chỉ nhận id, họ tên trẻ, mã thành phần gây dị ứng trùng và đã xác nhận hay chưa; không kèm lớp hay điểm danh
// (D40 mục 3), không kèm người xác nhận
public record AllergyWarningChildResponse(
    Guid ChildId,
    string ChildFullName,
    IReadOnlyList<string> MatchedAllergenCodes,
    bool IsAcknowledged);
