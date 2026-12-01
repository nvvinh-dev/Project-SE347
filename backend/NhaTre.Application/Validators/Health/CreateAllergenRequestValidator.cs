using FluentValidation;
using NhaTre.Application.DTOs.Health;

namespace NhaTre.Application.Validators.Health;

public class CreateAllergenRequestValidator : AbstractValidator<CreateAllergenRequest>
{
    // Khớp cột allergens.name; đo sau Trim vì HealthService lưu bản đã chuẩn hóa khoảng trắng
    public const int MaxNameLength = 100;

    public CreateAllergenRequestValidator()
    {
        RuleFor(x => x.Name)
            .Cascade(CascadeMode.Stop)
            .Must(name => !string.IsNullOrWhiteSpace(name))
            .WithMessage("Tên thành phần gây dị ứng không được để trống.")
            .Must(name => name!.Trim().Length <= MaxNameLength)
            .WithMessage($"Tên thành phần gây dị ứng không được dài quá {MaxNameLength} ký tự.");
    }
}
