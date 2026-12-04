namespace NhaTre.Application.DTOs.Health;

// Thêm mục "Khác": tên đã có trong danh mục (không phân biệt hoa thường) thì không thêm, Controller trả 409
// kèm mục đã có để màn hình chọn luôn mục đó
public enum CreateAllergenOutcome
{
    Created,
    DuplicateName
}

public record CreateAllergenResult(CreateAllergenOutcome Outcome, AllergenResponse? Allergen = null);

// Thay thành phần gây dị ứng của trẻ: mã đúng dạng nhưng chưa có trong danh mục là 400 như mã sai dạng
public enum UpdateChildAllergensOutcome
{
    Success,
    ChildNotFound,
    UnknownAllergen
}

public record UpdateChildAllergensResult(
    UpdateChildAllergensOutcome Outcome, IReadOnlyList<AllergenResponse>? Allergens = null);
