using NhaTre.Application.DTOs.AllergyWarnings;
using NhaTre.Domain.Entities;

namespace NhaTre.Application.Interfaces;

public interface IAllergyWarningRepository
{
    // Các ngày của thực đơn tuần bắt đầu từ weekStartDate, xếp theo DayOfWeek, kèm thành phần gây dị ứng của từng ngày.
    // Rỗng khi tuần chưa có thực đơn
    Task<IReadOnlyList<MenuDayAllergens>> GetMenuDaysAsync(DateOnly weekStartDate);

    // Trẻ đang thuộc lớp tài khoản này phụ trách (GVCN hoặc giáo viên phụ, D40 mục 2) có ít nhất một thành phần gây dị ứng
    // trong tập, xếp theo họ tên rồi id
    Task<IReadOnlyList<ChildAllergenMatch>> GetChildrenInScopeWithAnyAllergenAsync(
        Guid teacherUserId, IReadOnlyCollection<string> allergenCodes);

    // Như trên nhưng mọi trẻ trong trường, kể cả trẻ chưa xếp lớp (Y tế, D39 mục 19)
    Task<IReadOnlyList<ChildAllergenMatch>> GetChildrenWithAnyAllergenAsync(IReadOnlyCollection<string> allergenCodes);

    // Các lần xác nhận của các trẻ này có ngày trong [fromDate, toDate], cũ trước
    Task<IReadOnlyList<AllergyAcknowledgementRecord>> GetAcknowledgementsAsync(
        IReadOnlyCollection<Guid> childIds, DateOnly fromDate, DateOnly toDate);

    // Trẻ tồn tại và đang thuộc lớp tài khoản này phụ trách
    Task<bool> IsChildInScopeAsync(Guid childId, Guid teacherUserId);

    // Mã thành phần gây dị ứng của trẻ theo thứ tự danh mục; rỗng khi trẻ chưa có thành phần gây dị ứng
    Task<IReadOnlyList<string>> GetChildAllergenCodesAsync(Guid childId);

    Task<Guid?> FindTeacherIdAsync(Guid teacherUserId);

    Task<string?> FindUserFullNameAsync(Guid userId);

    // Thêm và lưu ngay
    Task AddAcknowledgementAsync(AllergyAcknowledgement acknowledgement);
}
