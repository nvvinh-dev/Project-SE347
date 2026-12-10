namespace NhaTre.Application.DTOs.AllergyWarnings;

// FR-HEALTH-09: giáo viên xác nhận đã thấy cảnh báo dị ứng hôm nay của một trẻ (D39 mục 19). Không có ngày,
// người xác nhận hay thành phần gây dị ứng: server đặt ngày là hôm nay theo giờ Việt Nam, người xác nhận là hồ sơ teachers
// của sub và chép tập thành phần gây dị ứng đang trùng (D44 mục 2, UC-HEALTH-08 A3)
public record CreateAllergyAcknowledgementRequest(Guid ChildId);
