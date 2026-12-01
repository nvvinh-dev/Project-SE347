namespace NhaTre.Application.DTOs.Menu;

// Tạo hoặc sửa thực đơn tuần. Mã thành phần gây dị ứng đúng dạng nhưng chưa có trong danh mục (mục "Khác",
// D39 mục 19) là 400 như lỗi validator; tạo cho tuần đã có thực đơn là 409; sửa thực đơn không tồn tại là 404
public enum MenuSaveOutcome
{
    Success,
    UnknownAllergen,
    WeekAlreadyHasMenu,
    MenuNotFound
}

public record MenuSaveResult(MenuSaveOutcome Outcome, WeeklyMenuResponse? Menu = null);
