using FluentValidation;
using NhaTre.Application.DTOs.Health;
using NhaTre.Domain.Constants;

namespace NhaTre.Application.Validators.Health;

public class UpdateChildAllergensRequestValidator : AbstractValidator<UpdateChildAllergensRequest>
{
    public UpdateChildAllergensRequestValidator()
    {
        // D39 mục 19: mỗi mã thuộc danh mục 10 dị nguyên và không lặp (AC-HEALTH-20 b, c). Không cần giới hạn
        // số lượng riêng: không lặp và thuộc danh mục thì tối đa 10 mã. Không chép mã sai vào câu báo lỗi vì đó
        // là chuỗi client tự gửi, như dị nguyên của thực đơn (FR-MENU-03). Mã phân biệt hoa thường
        RuleFor(x => x.AllergenCodes)
            .Cascade(CascadeMode.Stop)
            .NotNull().WithMessage("Danh sách dị nguyên không được để trống; trẻ không có dị nguyên thì gửi danh sách rỗng.")
            .Must(codes => codes!.All(Allergens.IsValid))
            .WithMessage("Danh sách dị nguyên có mã không nằm trong danh mục.")
            .Must(codes => codes!.Distinct().Count() == codes!.Count)
            .WithMessage("Danh sách dị nguyên có mã bị chọn hơn một lần.");
    }
}
