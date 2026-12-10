namespace NhaTre.Application.DTOs.Health;

// FR-HEALTH-08: thêm một mục "Khác" vào danh mục thành phần gây dị ứng (D39 mục 19). Chỉ có tên; mã do
// server sinh ("Other" + id)
public record CreateAllergenRequest(string? Name);
