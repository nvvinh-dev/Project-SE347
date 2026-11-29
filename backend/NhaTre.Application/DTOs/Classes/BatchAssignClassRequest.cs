using System.Text.Json.Serialization;

namespace NhaTre.Application.DTOs.Classes;

// D39 mục 21: xếp tối đa 50 trẻ vào cùng một lớp trong một lần gửi, tất cả hoặc không. Mọi trẻ chung một
// lớp đích nên body là { classId, childIds } thay cho { items } (api-conventions §2.3). Route hàng loạt chỉ
// xếp vào lớp, không gỡ, nên ClassId không nhận null. Hai trường bắt buộc có mặt trong JSON: thiếu trường
// thì 400, không bị hiểu thành Guid rỗng hay danh sách rỗng
public record BatchAssignClassRequest(
    [property: JsonRequired] Guid ClassId,
    [property: JsonRequired] IReadOnlyList<Guid> ChildIds);
