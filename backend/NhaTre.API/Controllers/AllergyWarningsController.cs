using System.IdentityModel.Tokens.Jwt;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using FluentValidation;
using NhaTre.Application.Common;
using NhaTre.Application.DTOs.AllergyWarnings;
using NhaTre.Application.Interfaces;
using NhaTre.Domain.Constants;

namespace NhaTre.API.Controllers;

// FR-HEALTH-09 (D39 mục 19): Giáo viên xem cảnh báo dị ứng hôm nay của lớp mình và xác nhận từng trẻ; Y tế xem
// cảnh báo cả tuần của toàn trường, không xác nhận thay. Kế toán, Admin, Phụ huynh → 403 (phụ huynh xem ngày
// trùng dị ứng của con qua thực đơn tuần, FR-MENU-03). Ba route không chung tiền tố nên route gốc là api/ và
// Roles gắn theo từng action; [Authorize] ở mức class để action nào quên gắn Roles vẫn bắt đăng nhập. Lần xác
// nhận đã ghi không sửa, không xóa (UC-HEALTH-08 A4)
[ApiController]
[Route("api")]
[Authorize]
public class AllergyWarningsController : ControllerBase
{
    private readonly IAllergyWarningService _allergyWarningService;
    private readonly IValidator<CreateAllergyAcknowledgementRequest> _createAcknowledgementValidator;

    public AllergyWarningsController(
        IAllergyWarningService allergyWarningService,
        IValidator<CreateAllergyAcknowledgementRequest> createAcknowledgementValidator)
    {
        _allergyWarningService = allergyWarningService;
        _createAcknowledgementValidator = createAcknowledgementValidator;
    }

    // Không có tham số ngày: luôn là hôm nay theo giờ Việt Nam. Trẻ không bị trùng thành phần gây dị ứng thì không có mặt
    [HttpGet("homeroom-allergy-warnings")]
    [Authorize(Roles = Roles.Teacher)]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<HomeroomAllergyWarningResponse>>>> GetHomeroomToday()
    {
        var result = await _allergyWarningService.GetTodayForTeacherAsync(CurrentUserId());
        return Ok(ApiResponse<IReadOnlyList<HomeroomAllergyWarningResponse>>.Ok(result));
    }

    // Không có route xem riêng một lần xác nhận nên 201 không kèm Location (api-conventions §4)
    [HttpPost("allergy-acknowledgements")]
    [Authorize(Roles = Roles.Teacher)]
    public async Task<ActionResult<ApiResponse<AllergyAcknowledgementResponse>>> CreateAcknowledgement(
        [FromBody] CreateAllergyAcknowledgementRequest request)
    {
        var validationResult = await _createAcknowledgementValidator.ValidateAsync(request);
        if (!validationResult.IsValid)
        {
            var errors = validationResult.Errors.Select(e => e.ErrorMessage).ToList();
            return BadRequest(ApiResponse<AllergyAcknowledgementResponse>.Fail(errors));
        }

        var result = await _allergyWarningService.AcknowledgeAsync(request, CurrentUserId());

        return result.Outcome switch
        {
            AllergyAcknowledgementOutcome.Success => StatusCode(StatusCodes.Status201Created,
                ApiResponse<AllergyAcknowledgementResponse>.Ok(result.Acknowledgement!)),
            AllergyAcknowledgementOutcome.ChildNotFound => NotFound(
                ApiResponse<AllergyAcknowledgementResponse>.Fail("Không tìm thấy trẻ.")),
            AllergyAcknowledgementOutcome.NoWarningToday => Conflict(ApiResponse<AllergyAcknowledgementResponse>.Fail(
                "Trẻ không có cảnh báo dị ứng hôm nay nên không cần xác nhận.")),
            _ => throw new InvalidOperationException($"Kết quả xác nhận dị ứng không xử lý: {result.Outcome}")
        };
    }

    // Tuần chọn như thực đơn tuần (FR-MENU-02): bắt buộc, phải là thứ Hai; sai định dạng ngày thì model binding
    // trả 400. Tuần chưa có thực đơn thì 200 với danh sách rỗng
    [HttpGet("allergy-warnings")]
    [Authorize(Roles = Roles.Medical)]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<AllergyWarningDayResponse>>>> GetWeek(
        [FromQuery] DateOnly? weekStartDate)
    {
        if (weekStartDate is null)
            return BadRequest(ApiResponse<IReadOnlyList<AllergyWarningDayResponse>>.Fail(
                new[] { "Cần chọn tuần (weekStartDate) để xem cảnh báo dị ứng." }));

        if (weekStartDate.Value.DayOfWeek != DayOfWeek.Monday)
            return BadRequest(ApiResponse<IReadOnlyList<AllergyWarningDayResponse>>.Fail(
                new[] { "Ngày bắt đầu tuần phải là thứ Hai." }));

        var result = await _allergyWarningService.GetWeekAsync(weekStartDate.Value);
        return Ok(ApiResponse<IReadOnlyList<AllergyWarningDayResponse>>.Ok(result));
    }

    // ActiveUserMiddleware đã kiểm tra claim sub là Guid hợp lệ trước khi vào đây
    private Guid CurrentUserId() => Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
}
