using FluentValidation;
using NhaTre.Application.DTOs.Health;
using NhaTre.Domain.Constants;

namespace NhaTre.Application.Validators.Health;

public class UpdateChildAllergensRequestValidator : AbstractValidator<UpdateChildAllergensRequest>
{
    // Danh mục có thể thêm mục "Khác" nên không còn tự giới hạn ở 10 mã
    private const int MaxAllergens = 30;

    public UpdateChildAllergensRequestValidator()
    {
        // D39 mục 19: mỗi mã đúng dạng mã danh mục và không lặp (AC-HEALTH-20 b, c). Mục "Khác" có thật trong
        // danh mục hay không thì HealthService đối chiếu database. Không chép mã sai vào câu báo lỗi vì đó là
        // chuỗi client tự gửi, như thành phần gây dị ứng của thực đơn (FR-MENU-03). Mã phân biệt hoa thường
        RuleFor(x => x.AllergenCodes)
            .Cascade(CascadeMode.Stop)
            .NotNull().WithMessage("Danh sách thành phần gây dị ứng không được để trống; trẻ không dị ứng thành phần nào thì gửi danh sách rỗng.")
            .Must(codes => codes!.All(Allergens.IsWellFormed))
            .WithMessage("Danh sách thành phần gây dị ứng có mã không nằm trong danh mục.")
            .Must(codes => codes!.Distinct().Count() == codes!.Count)
            .WithMessage("Danh sách thành phần gây dị ứng có mã bị chọn hơn một lần.")
            .Must(codes => codes!.Count <= MaxAllergens)
            .WithMessage($"Một trẻ có tối đa {MaxAllergens} thành phần gây dị ứng.");
    }
}
