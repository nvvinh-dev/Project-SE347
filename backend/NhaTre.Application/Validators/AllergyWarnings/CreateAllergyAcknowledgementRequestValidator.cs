using FluentValidation;
using NhaTre.Application.DTOs.AllergyWarnings;

namespace NhaTre.Application.Validators.AllergyWarnings;

public class CreateAllergyAcknowledgementRequestValidator : AbstractValidator<CreateAllergyAcknowledgementRequest>
{
    public CreateAllergyAcknowledgementRequestValidator()
    {
        // childId thiếu trong JSON nhận Guid rỗng; "childId": null hay sai định dạng thì model binding đã trả 400
        // trước khi tới đây vì thuộc tính không nhận null
        RuleFor(x => x.ChildId)
            .NotEmpty().WithMessage("Trẻ không được để trống.");
    }
}
