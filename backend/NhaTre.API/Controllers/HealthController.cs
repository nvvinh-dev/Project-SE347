using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using FluentValidation;
using NhaTre.Application.Common;
using NhaTre.Application.DTOs.Health;
using NhaTre.Application.Interfaces;
using NhaTre.Application.Validators;
using NhaTre.Domain.Constants;
using System.IdentityModel.Tokens.Jwt;

namespace NhaTre.API.Controllers;

// Module Sức khỏe gồm nhiều tài nguyên do nhiều vai trò dùng (giáo viên ghi sức khỏe nhanh, Y tế ghi
// số đo), nên route gốc là api/ và Roles gắn theo từng action. [Authorize] ở mức class để action
// nào quên gắn Roles vẫn bắt đăng nhập: Program.cs không có fallback policy.
// FR-HEALTH-01: chỉ Giáo viên tạo bản ghi sức khỏe nhanh (BR-HEALTH-01), và chỉ cho trẻ lớp mình
// phụ trách: GVCN hoặc giáo viên phụ (D40 mục 2). Bản ghi đã tạo không sửa, không xóa.
// FR-HEALTH-07: Giáo viên xem lưu ý sức khỏe của trẻ lớp mình phụ trách, chỉ xem (BR-HEALTH-08).
// FR-HEALTH-02, FR-HEALTH-03: chỉ Y tế tạo và xem số đo chiều cao, cân nặng (BR-HEALTH-02), cho trẻ
// toàn trường (D43 mục 2). Số đo đã tạo không sửa, không xóa
// Danh sách trẻ cho Y tế chọn: chỉ Y tế, trẻ toàn trường, kèm lưu ý sức khỏe nhưng không kèm lớp
// (D40 mục 3, D45). FR-HEALTH-04 và FR-HEALTH-06 dùng lại danh sách này
// FR-HEALTH-04: chỉ Y tế xem lịch sử gộp sự cố, sức khỏe nhanh và số đo của trẻ toàn trường
// (BR-HEALTH-04); vai trò khác → 403 (AC-HEALTH-08), phụ huynh xem con mình qua FR-HEALTH-05
// FR-HEALTH-05: Phụ huynh xem lưu ý sức khỏe, sức khỏe nhanh và số đo của con mình (child_guardians,
// D39 mục 10) qua một route riêng, chỉ đọc (BR-HEALTH-06); các route tạo, xem của Giáo viên và Y tế ở
// trên không mở cho phụ huynh
// FR-HEALTH-06: chỉ Y tế ghi, sửa hoặc xóa trắng lưu ý sức khỏe của trẻ toàn trường (BR-HEALTH-07);
// vai trò khác, kể cả giáo viên phụ trách lớp và phụ huynh của trẻ → 403 (AC-HEALTH-12, AC-HEALTH-15)
// FR-HEALTH-08: chỉ Y tế ghi thành phần gây dị ứng của trẻ toàn trường, chọn trong danh mục (BR-HEALTH-09);
// Y tế và Kế toán thêm được mục "Khác" vào danh mục. Người xem như lưu ý sức khỏe: Y tế mọi trẻ, Giáo viên
// trẻ lớp mình, Phụ huynh con mình. Kế toán, Admin không xem thành phần gây dị ứng của trẻ → 403
// (D39 mục 19, AC-HEALTH-20)
[ApiController]
[Route("api")]
[Authorize]
public class HealthController : ControllerBase
{
    private readonly IHealthService _healthService;
    private readonly IValidator<QuickHealthStatusRequest> _quickHealthStatusValidator;
    private readonly IValidator<BatchQuickHealthStatusRequest> _batchQuickHealthStatusValidator;
    private readonly IValidator<GrowthMeasurementRequest> _growthMeasurementValidator;
    private readonly IValidator<UpdateHealthNotesRequest> _updateHealthNotesValidator;
    private readonly IValidator<UpdateChildAllergensRequest> _updateChildAllergensValidator;
    private readonly IValidator<CreateAllergenRequest> _createAllergenValidator;

    public HealthController(
        IHealthService healthService,
        IValidator<QuickHealthStatusRequest> quickHealthStatusValidator,
        IValidator<BatchQuickHealthStatusRequest> batchQuickHealthStatusValidator,
        IValidator<GrowthMeasurementRequest> growthMeasurementValidator,
        IValidator<UpdateHealthNotesRequest> updateHealthNotesValidator,
        IValidator<UpdateChildAllergensRequest> updateChildAllergensValidator,
        IValidator<CreateAllergenRequest> createAllergenValidator)
    {
        _healthService = healthService;
        _quickHealthStatusValidator = quickHealthStatusValidator;
        _batchQuickHealthStatusValidator = batchQuickHealthStatusValidator;
        _growthMeasurementValidator = growthMeasurementValidator;
        _updateHealthNotesValidator = updateHealthNotesValidator;
        _updateChildAllergensValidator = updateChildAllergensValidator;
        _createAllergenValidator = createAllergenValidator;
    }

    [HttpGet("quick-health-statuses/{id:guid}")]
    [Authorize(Roles = Roles.Teacher)]
    public async Task<ActionResult<ApiResponse<QuickHealthStatusResponse>>> GetQuickHealthStatusById(Guid id)
    {
        var result = await _healthService.GetQuickHealthStatusByIdAsync(id, CurrentUserId());

        if (result is null)
            return NotFound(ApiResponse<QuickHealthStatusResponse>.Fail("Không tìm thấy bản ghi sức khỏe."));

        return Ok(ApiResponse<QuickHealthStatusResponse>.Ok(result));
    }

    [HttpPost("quick-health-statuses")]
    [Authorize(Roles = Roles.Teacher)]
    public async Task<ActionResult<ApiResponse<QuickHealthStatusResponse>>> CreateQuickHealthStatus(
        [FromBody] QuickHealthStatusRequest request)
    {
        var validationResult = await _quickHealthStatusValidator.ValidateAsync(request);
        if (!validationResult.IsValid)
        {
            var errors = validationResult.Errors.Select(e => e.ErrorMessage).ToList();
            return BadRequest(ApiResponse<QuickHealthStatusResponse>.Fail(errors));
        }

        var result = await _healthService.CreateQuickHealthStatusAsync(request, CurrentUserId());

        if (result is null)
            return NotFound(ApiResponse<QuickHealthStatusResponse>.Fail("Không tìm thấy trẻ."));

        return CreatedAtAction(nameof(GetQuickHealthStatusById), new { id = result.Id },
            ApiResponse<QuickHealthStatusResponse>.Ok(result));
    }

    // D39 mục 21: ghi cho nhiều trẻ một lần, tối đa 50 trẻ; một dòng sai → 400, một trẻ ngoài phạm vi
    // → 404, cả hai trường hợp không lưu gì (AC-HEALTH-19). Lô tạo nhiều bản ghi nên không có một địa chỉ
    // Location để trả kèm: dùng 201 không có CreatedAtAction
    [HttpPost("quick-health-statuses/batch")]
    [Authorize(Roles = Roles.Teacher)]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<QuickHealthStatusResponse>>>> CreateQuickHealthStatuses(
        [FromBody] BatchQuickHealthStatusRequest request)
    {
        var validationResult = await _batchQuickHealthStatusValidator.ValidateAsync(request);
        if (!validationResult.IsValid)
            return BadRequest(ApiResponse<IReadOnlyList<QuickHealthStatusResponse>>.Fail(
                BatchRequests.ErrorMessages(validationResult)));

        var result = await _healthService.CreateQuickHealthStatusesAsync(request, CurrentUserId());

        if (result is null)
            return NotFound(ApiResponse<IReadOnlyList<QuickHealthStatusResponse>>.Fail("Không tìm thấy trẻ."));

        return StatusCode(StatusCodes.Status201Created, ApiResponse<IReadOnlyList<QuickHealthStatusResponse>>.Ok(result));
    }

    // Trẻ của các lớp mình phụ trách, mỗi trẻ chỉ có id, họ tên và lưu ý sức khỏe (D45). Màn hình
    // giáo viên cũng dùng danh sách này để chọn trẻ khi điểm danh; chưa được gán lớp thì danh sách rỗng
    [HttpGet("homeroom-children")]
    [Authorize(Roles = Roles.Teacher)]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<HomeroomChildResponse>>>> GetHomeroomChildren()
    {
        var result = await _healthService.GetHomeroomChildrenAsync(CurrentUserId());
        return Ok(ApiResponse<IReadOnlyList<HomeroomChildResponse>>.Ok(result));
    }

    // Trẻ không tồn tại và trẻ lớp khác cùng trả 404 (AC-HEALTH-17)
    [HttpGet("homeroom-children/{childId:guid}")]
    [Authorize(Roles = Roles.Teacher)]
    public async Task<ActionResult<ApiResponse<HomeroomChildResponse>>> GetHomeroomChildById(Guid childId)
    {
        var result = await _healthService.GetHomeroomChildByIdAsync(childId, CurrentUserId());

        if (result is null)
            return NotFound(ApiResponse<HomeroomChildResponse>.Fail("Không tìm thấy trẻ."));

        return Ok(ApiResponse<HomeroomChildResponse>.Ok(result));
    }

    // Mọi trẻ trong trường, sắp theo họ tên, không phân trang. Mỗi trẻ chỉ có id, họ tên, ngày sinh và
    // lưu ý sức khỏe (D45); Kế toán dùng GET api/children với DTO khác, không có lưu ý
    [HttpGet("school-children")]
    [Authorize(Roles = Roles.Medical)]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<SchoolChildResponse>>>> GetSchoolChildren()
    {
        var result = await _healthService.GetSchoolChildrenAsync();
        return Ok(ApiResponse<IReadOnlyList<SchoolChildResponse>>.Ok(result));
    }

    // Trẻ cùng dạng với danh sách trên, kèm lịch sử gộp mới nhất trước (D39 mục 9); trẻ chưa có bản ghi
    // nào thì items rỗng. Trẻ toàn trường nên chỉ trẻ không tồn tại mới 404
    [HttpGet("school-children/{childId:guid}/health-history")]
    [Authorize(Roles = Roles.Medical)]
    public async Task<ActionResult<ApiResponse<HealthHistoryResponse>>> GetHealthHistory(Guid childId)
    {
        var result = await _healthService.GetHealthHistoryAsync(childId);

        if (result is null)
            return NotFound(ApiResponse<HealthHistoryResponse>.Fail("Không tìm thấy trẻ."));

        return Ok(ApiResponse<HealthHistoryResponse>.Ok(result));
    }

    // Ghi đè toàn bộ lưu ý; gửi rỗng là xóa trắng (AC-HEALTH-14). Trả trẻ sau khi sửa, cùng dạng với
    // school-children. Trẻ toàn trường nên chỉ trẻ không tồn tại mới 404 (UC-HEALTH-05 E3)
    [HttpPut("children/{childId:guid}/health-notes")]
    [Authorize(Roles = Roles.Medical)]
    public async Task<ActionResult<ApiResponse<SchoolChildResponse>>> UpdateHealthNotes(
        Guid childId, [FromBody] UpdateHealthNotesRequest request)
    {
        var validationResult = await _updateHealthNotesValidator.ValidateAsync(request);
        if (!validationResult.IsValid)
        {
            var errors = validationResult.Errors.Select(e => e.ErrorMessage).ToList();
            return BadRequest(ApiResponse<SchoolChildResponse>.Fail(errors));
        }

        var result = await _healthService.UpdateHealthNotesAsync(childId, request);

        if (result is null)
            return NotFound(ApiResponse<SchoolChildResponse>.Fail("Không tìm thấy trẻ."));

        return Ok(ApiResponse<SchoolChildResponse>.Ok(result));
    }

    // Danh mục thành phần gây dị ứng theo sort_order: 10 mục cố định rồi các mục "Khác" (D39 mục 19). Danh mục
    // không có dữ liệu riêng của trẻ nào, nên mở cho mọi vai trò có màn hình dùng tới mã: Y tế chọn cho trẻ, Kế
    // toán gắn cho thực đơn (FR-MENU-03), Giáo viên và Phụ huynh đổi mã sang tên. Admin không có màn hình nào → 403
    [HttpGet("allergens")]
    [Authorize(Roles = $"{Roles.Medical},{Roles.Accountant},{Roles.Teacher},{Roles.Parent}")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<AllergenResponse>>>> GetAllergens()
    {
        var result = await _healthService.GetAllergensAsync();
        return Ok(ApiResponse<IReadOnlyList<AllergenResponse>>.Ok(result));
    }

    // Thêm mục "Khác" khi thành phần chưa có trong danh mục (D39 mục 19). Chỉ hai vai trò gắn thành phần gây dị ứng:
    // Y tế cho trẻ, Kế toán cho thực đơn. Tên đã có (không phân biệt hoa thường) → 409 kèm mục đã có trong data để
    // màn hình chọn luôn mục đó
    [HttpPost("allergens")]
    [Authorize(Roles = $"{Roles.Medical},{Roles.Accountant}")]
    public async Task<ActionResult<ApiResponse<AllergenResponse>>> CreateAllergen([FromBody] CreateAllergenRequest request)
    {
        var validationResult = await _createAllergenValidator.ValidateAsync(request);
        if (!validationResult.IsValid)
        {
            var errors = validationResult.Errors.Select(e => e.ErrorMessage).ToList();
            return BadRequest(ApiResponse<AllergenResponse>.Fail(errors));
        }

        var result = await _healthService.CreateAllergenAsync(request);

        if (result.Outcome == CreateAllergenOutcome.DuplicateName)
        {
            return Conflict(new ApiResponse<AllergenResponse>
            {
                Success = false,
                Data = result.Allergen,
                Message = "Thành phần này đã có trong danh mục."
            });
        }

        return CreatedAtAction(nameof(GetAllergens), null, ApiResponse<AllergenResponse>.Ok(result.Allergen!));
    }

    // Ba vai trò nhận cùng một DTO, chỉ khác phạm vi, nên dùng chung một route (api-conventions §7.2). Trẻ
    // không tồn tại và trẻ ngoài phạm vi cùng trả 404; trẻ chưa có mục nào thì danh sách rỗng. Nhánh còn lại
    // là nhánh phụ huynh: thêm vai trò vào Roles của action này thì phải thêm nhánh cho vai trò đó, nếu không
    // vai trò mới bị lọc theo child_guardians và luôn nhận 404
    [HttpGet("children/{childId:guid}/allergens")]
    [Authorize(Roles = $"{Roles.Medical},{Roles.Teacher},{Roles.Parent}")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<AllergenResponse>>>> GetChildAllergens(Guid childId)
    {
        IReadOnlyList<AllergenResponse>? result;
        if (User.IsInRole(Roles.Medical))
            result = await _healthService.GetAllergensOfChildAsync(childId);
        else if (User.IsInRole(Roles.Teacher))
            result = await _healthService.GetAllergensOfHomeroomChildAsync(childId, CurrentUserId());
        else
            result = await _healthService.GetAllergensOfChildForGuardianAsync(childId, CurrentUserId());

        if (result is null)
            return NotFound(ApiResponse<IReadOnlyList<AllergenResponse>>.Fail("Không tìm thấy trẻ."));

        return Ok(ApiResponse<IReadOnlyList<AllergenResponse>>.Ok(result));
    }

    // Thay toàn bộ thành phần gây dị ứng của trẻ; gửi danh sách rỗng là bỏ hết (D39 mục 19). Trả danh sách sau
    // khi thay, cùng dạng với GET. Mã sai dạng hay chưa có trong danh mục luôn là 400 kể cả khi trẻ không tồn tại
    [HttpPut("children/{childId:guid}/allergens")]
    [Authorize(Roles = Roles.Medical)]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<AllergenResponse>>>> UpdateChildAllergens(
        Guid childId, [FromBody] UpdateChildAllergensRequest request)
    {
        var validationResult = await _updateChildAllergensValidator.ValidateAsync(request);
        if (!validationResult.IsValid)
        {
            var errors = validationResult.Errors.Select(e => e.ErrorMessage).ToList();
            return BadRequest(ApiResponse<IReadOnlyList<AllergenResponse>>.Fail(errors));
        }

        var result = await _healthService.UpdateAllergensOfChildAsync(childId, request);

        if (result.Outcome == UpdateChildAllergensOutcome.UnknownAllergen)
        {
            return BadRequest(ApiResponse<IReadOnlyList<AllergenResponse>>.Fail(
                "Danh sách thành phần gây dị ứng có mã không nằm trong danh mục."));
        }

        if (result.Outcome == UpdateChildAllergensOutcome.ChildNotFound)
            return NotFound(ApiResponse<IReadOnlyList<AllergenResponse>>.Fail("Không tìm thấy trẻ."));

        return Ok(ApiResponse<IReadOnlyList<AllergenResponse>>.Ok(result.Allergens!));
    }

    // Lưu ý sức khỏe kèm sức khỏe nhanh và số đo, mỗi danh sách mới nhất trước; con mình chưa có bản ghi
    // nào thì hai danh sách rỗng. Trẻ không tồn tại và trẻ không liên kết với mình cùng trả 404
    // (AC-HEALTH-11). Phụ huynh gọi các route tạo bản ghi của controller này thì 403 (AC-HEALTH-12)
    [HttpGet("children/{childId:guid}/health")]
    [Authorize(Roles = Roles.Parent)]
    public async Task<ActionResult<ApiResponse<ChildHealthResponse>>> GetChildHealth(Guid childId)
    {
        var result = await _healthService.GetChildHealthForGuardianAsync(childId, CurrentUserId());

        if (result is null)
            return NotFound(ApiResponse<ChildHealthResponse>.Fail("Không tìm thấy trẻ."));

        return Ok(ApiResponse<ChildHealthResponse>.Ok(result));
    }

    // Lịch sử số đo của một trẻ, mới nhất trước; trẻ chưa có số đo nào thì danh sách rỗng
    [HttpGet("children/{childId:guid}/growth-measurements")]
    [Authorize(Roles = Roles.Medical)]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<GrowthMeasurementResponse>>>> GetGrowthMeasurements(
        Guid childId)
    {
        var result = await _healthService.GetGrowthMeasurementsOfChildAsync(childId);

        if (result is null)
            return NotFound(ApiResponse<IReadOnlyList<GrowthMeasurementResponse>>.Fail("Không tìm thấy trẻ."));

        return Ok(ApiResponse<IReadOnlyList<GrowthMeasurementResponse>>.Ok(result));
    }

    [HttpGet("growth-measurements/{id:guid}")]
    [Authorize(Roles = Roles.Medical)]
    public async Task<ActionResult<ApiResponse<GrowthMeasurementResponse>>> GetGrowthMeasurementById(Guid id)
    {
        var result = await _healthService.GetGrowthMeasurementByIdAsync(id);

        if (result is null)
            return NotFound(ApiResponse<GrowthMeasurementResponse>.Fail("Không tìm thấy số đo."));

        return Ok(ApiResponse<GrowthMeasurementResponse>.Ok(result));
    }

    // Một lần đo ghi chiều cao, cân nặng hoặc cả hai; trống cả hai → 400 (AC-HEALTH-07)
    [HttpPost("children/{childId:guid}/growth-measurements")]
    [Authorize(Roles = Roles.Medical)]
    public async Task<ActionResult<ApiResponse<GrowthMeasurementResponse>>> CreateGrowthMeasurement(
        Guid childId, [FromBody] GrowthMeasurementRequest request)
    {
        var validationResult = await _growthMeasurementValidator.ValidateAsync(request);
        if (!validationResult.IsValid)
        {
            var errors = validationResult.Errors.Select(e => e.ErrorMessage).ToList();
            return BadRequest(ApiResponse<GrowthMeasurementResponse>.Fail(errors));
        }

        var result = await _healthService.CreateGrowthMeasurementAsync(childId, request, CurrentUserId());

        if (result is null)
            return NotFound(ApiResponse<GrowthMeasurementResponse>.Fail("Không tìm thấy trẻ."));

        return CreatedAtAction(nameof(GetGrowthMeasurementById), new { id = result.Id },
            ApiResponse<GrowthMeasurementResponse>.Ok(result));
    }

    // ActiveUserMiddleware đã kiểm tra claim sub là Guid hợp lệ trước khi vào đây
    private Guid CurrentUserId() => Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
}
