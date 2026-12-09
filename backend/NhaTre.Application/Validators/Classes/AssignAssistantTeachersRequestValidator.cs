using FluentValidation;
using NhaTre.Application.DTOs.Classes;

namespace NhaTre.Application.Validators.Classes;

public class AssignAssistantTeachersRequestValidator : AbstractValidator<AssignAssistantTeachersRequest>
{
    public AssignAssistantTeachersRequestValidator()
    {
        // Thiếu trường hay "teacherUserIds": null đều bị model binding trả 400 trước validator (thuộc tính
        // non-nullable); NotNull giữ lại phòng khi validator được gọi ngoài luồng model binding
        RuleFor(x => x.TeacherUserIds)
            .NotNull().WithMessage("Danh sách giáo viên phụ là bắt buộc.")
            .DependentRules(() =>
            {
                RuleFor(x => x.TeacherUserIds)
                    .Must(ids => ids.Distinct().Count() == ids.Count)
                    .WithMessage("Danh sách giáo viên phụ có giáo viên bị trùng.");

                RuleForEach(x => x.TeacherUserIds)
                    .NotEqual(Guid.Empty).WithMessage("Mã tài khoản giáo viên không hợp lệ.");
            });
    }
}
