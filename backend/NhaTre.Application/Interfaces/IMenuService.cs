using NhaTre.Application.DTOs.Menu;

namespace NhaTre.Application.Interfaces;

public interface IMenuService
{
    Task<WeeklyMenuResponse?> GetByWeekAsync(DateOnly weekStartDate);

    // FR-MENU-03: Phụ huynh xem thực đơn kèm ngày trùng thành phần gây dị ứng của con mình (BR-MENU-02, BR-SCOPE-01)
    Task<WeeklyMenuResult> GetByWeekForChildAsync(DateOnly weekStartDate, Guid parentUserId, Guid childId);

    // WeekAlreadyHasMenu khi tuần đã có thực đơn; UnknownAllergen khi có mã chưa có trong danh mục
    Task<MenuSaveResult> CreateAsync(CreateWeeklyMenuRequest request);

    // MenuNotFound khi không tìm thấy thực đơn; UnknownAllergen khi có mã chưa có trong danh mục
    Task<MenuSaveResult> UpdateAsync(Guid id, UpdateWeeklyMenuRequest request);
}
