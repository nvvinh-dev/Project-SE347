using FluentValidation;
using NhaTre.Application.DTOs.Classes;

namespace NhaTre.Application.Validators.Classes;

public class BatchAssignClassRequestValidator : AbstractValidator<BatchAssignClassRequest>
{
    public BatchAssignClassRequestValidator()
    {
        RuleFor(x => x.ClassId)
            .NotEqual(Guid.Empty).WithMessage("Mã lớp không hợp lệ.");

        // "childIds": null đã bị model binding trả 400 trước khi tới đây (thuộc tính non-nullable nên ASP.NET Core
        // coi là bắt buộc); NotEmpty vẫn chặn null khi validator được gọi trực tiếp, và chặn danh sách rỗng
        RuleFor(x => x.ChildIds)
            .Cascade(CascadeMode.Stop)
            .NotEmpty().WithMessage("Danh sách trẻ cần xếp lớp không được để trống.")
            .Must(ids => ids.Count <= BatchRequests.MaxItems)
            .WithMessage($"Mỗi lần xếp lớp tối đa {BatchRequests.MaxItems} trẻ.")
            // Sĩ số tính theo số trẻ trong lô, nên một trẻ hai lần là lỗi của lô chứ không gộp lại
            .Must(ids => ids.Distinct().Count() == ids.Count)
            .WithMessage("Danh sách trẻ cần xếp lớp có trẻ bị trùng.")
            .DependentRules(() =>
            {
                RuleForEach(x => x.ChildIds)
                    .NotEqual(Guid.Empty).WithMessage("Mã trẻ không hợp lệ.");
            });
    }
}
