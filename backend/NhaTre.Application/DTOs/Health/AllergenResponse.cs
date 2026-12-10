namespace NhaTre.Application.DTOs.Health;

// FR-HEALTH-08: một thành phần gây dị ứng của danh mục cố định (D39 mục 19). Code là hằng số trong Allergens, Name là
// tên tiếng Việt lưu ở bảng allergens. Dùng cho cả danh mục lẫn danh sách thành phần gây dị ứng của một trẻ, vì cả hai
// đều chỉ cần mã và tên; không kèm lớp của trẻ (D45)
public record AllergenResponse(string Code, string Name);
