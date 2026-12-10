using System.Text.Json.Serialization;

namespace NhaTre.Application.DTOs.Health;

// FR-HEALTH-08: Y tế gửi toàn bộ danh sách mã thành phần gây dị ứng của trẻ; trẻ lấy từ route. Danh sách rỗng là bỏ hết
// thành phần gây dị ứng (D39 mục 19). Trường bắt buộc có mặt trong JSON như lưu ý sức khỏe (D39 mục 14): thiếu trường
// hay gõ sai tên trường thì 400, không bị hiểu thành danh sách rỗng rồi xóa mất thành phần gây dị ứng đang có
public record UpdateChildAllergensRequest([property: JsonRequired] IReadOnlyList<string>? AllergenCodes);
