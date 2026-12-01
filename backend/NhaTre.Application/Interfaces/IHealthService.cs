using NhaTre.Application.DTOs.Health;

namespace NhaTre.Application.Interfaces;

public interface IHealthService
{
    // null khi bản ghi không tồn tại hoặc ngoài phạm vi lớp phụ trách
    Task<QuickHealthStatusResponse?> GetQuickHealthStatusByIdAsync(Guid id, Guid teacherUserId);

    // null khi trẻ ngoài phạm vi lớp phụ trách, không có lý do thất bại nào khác
    Task<QuickHealthStatusResponse?> CreateQuickHealthStatusAsync(QuickHealthStatusRequest request, Guid teacherUserId);

    // null khi có ít nhất một trẻ ngoài phạm vi lớp phụ trách; khi đó không bản ghi nào được lưu
    Task<IReadOnlyList<QuickHealthStatusResponse>?> CreateQuickHealthStatusesAsync(
        BatchQuickHealthStatusRequest request, Guid teacherUserId);

    // Trẻ của mọi lớp tài khoản này phụ trách; chưa phụ trách lớp nào thì danh sách rỗng
    Task<IReadOnlyList<HomeroomChildResponse>> GetHomeroomChildrenAsync(Guid teacherUserId);

    // null khi trẻ ngoài phạm vi lớp phụ trách
    Task<HomeroomChildResponse?> GetHomeroomChildByIdAsync(Guid childId, Guid teacherUserId);

    // Trẻ toàn trường cho Y tế chọn; trường chưa có trẻ nào thì danh sách rỗng
    Task<IReadOnlyList<SchoolChildResponse>> GetSchoolChildrenAsync();

    // null khi trẻ không tồn tại, không có lý do thất bại nào khác
    Task<GrowthMeasurementResponse?> CreateGrowthMeasurementAsync(
        Guid childId, GrowthMeasurementRequest request, Guid medicalUserId);

    // null khi trẻ không tồn tại; trẻ chưa có số đo nào thì danh sách rỗng
    Task<IReadOnlyList<GrowthMeasurementResponse>?> GetGrowthMeasurementsOfChildAsync(Guid childId);

    // null khi số đo không tồn tại
    Task<GrowthMeasurementResponse?> GetGrowthMeasurementByIdAsync(Guid id);

    // null khi trẻ không tồn tại; trẻ chưa có bản ghi nào thì Items rỗng
    Task<HealthHistoryResponse?> GetHealthHistoryAsync(Guid childId);

    // Trả trẻ sau khi sửa, cùng dạng với danh sách Y tế chọn trẻ; null khi trẻ không tồn tại
    Task<SchoolChildResponse?> UpdateHealthNotesAsync(Guid childId, UpdateHealthNotesRequest request);

    // null khi trẻ không tồn tại hoặc không liên kết với tài khoản phụ huynh này; con chưa có bản ghi
    // nào thì hai danh sách rỗng
    Task<ChildHealthResponse?> GetChildHealthForGuardianAsync(Guid childId, Guid parentUserId);

    // FR-HEALTH-08: danh mục thành phần gây dị ứng, 10 mục cố định rồi các mục "Khác"
    Task<IReadOnlyList<AllergenResponse>> GetAllergensAsync();

    // Thêm mục "Khác"; tên đã có thì DuplicateName kèm mục đã có
    Task<CreateAllergenResult> CreateAllergenAsync(CreateAllergenRequest request);

    // Thành phần gây dị ứng của một trẻ theo từng phạm vi; null khi trẻ không tồn tại hoặc ngoài phạm vi (Y tế: chỉ khi
    // không tồn tại), trẻ chưa có mục nào thì danh sách rỗng
    Task<IReadOnlyList<AllergenResponse>?> GetAllergensOfChildAsync(Guid childId);

    Task<IReadOnlyList<AllergenResponse>?> GetAllergensOfHomeroomChildAsync(Guid childId, Guid teacherUserId);

    Task<IReadOnlyList<AllergenResponse>?> GetAllergensOfChildForGuardianAsync(Guid childId, Guid parentUserId);

    // Trả danh sách sau khi thay; ChildNotFound khi trẻ không tồn tại, UnknownAllergen khi có mã chưa có trong
    // danh mục
    Task<UpdateChildAllergensResult> UpdateAllergensOfChildAsync(Guid childId, UpdateChildAllergensRequest request);
}
