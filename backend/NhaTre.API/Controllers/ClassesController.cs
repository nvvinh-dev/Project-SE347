using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using FluentValidation;
using NhaTre.Application.Common;
using NhaTre.Application.DTOs.Classes;
using NhaTre.Application.Interfaces;
using NhaTre.Application.Validators;
using NhaTre.Domain.Constants;

namespace NhaTre.API.Controllers;

// Module Lớp gồm ba tài nguyên grade-levels (khối), classes và class-placements (trẻ cần xếp lớp), nên route
// gốc của Controller là api/ và mỗi action tự ghi tên tài nguyên.
// Chỉ Admin tạo, sửa, lưu trữ lớp theo khối (FR-CLASS-03), xếp trẻ vào lớp, gán giáo viên chủ nhiệm
// (FR-CLASS-01) và giáo viên phụ (FR-CLASS-02). 3 khối cố định, không tạo hay sửa khối; lớp không bị xóa,
// chỉ lưu trữ (D39 mục 3).
// Kế toán chỉ xem danh sách lớp để chọn phạm vi lập hóa đơn hàng loạt (FR-TUITION-10), nên quyền gắn
// theo từng action: [Authorize] ở mức class cộng dồn với mức action thì Kế toán phải là Admin nữa
[ApiController]
[Route("api")]
public class ClassesController : ControllerBase
{
    private const string ClassArchivedMessage = "Lớp này đã được lưu trữ, không thể thao tác thêm.";
    private const string DuplicateClassNameMessage = "Đã có lớp mang tên này (kể cả lớp đã lưu trữ).";

    private readonly IClassService _classService;
    private readonly IValidator<SaveClassRequest> _saveClassValidator;
    private readonly IValidator<AssignClassRequest> _assignClassValidator;
    private readonly IValidator<BatchAssignClassRequest> _batchAssignClassValidator;
    private readonly IValidator<AssignHomeroomTeacherRequest> _assignHomeroomTeacherValidator;
    private readonly IValidator<AssignAssistantTeachersRequest> _assignAssistantTeachersValidator;

    public ClassesController(
        IClassService classService,
        IValidator<SaveClassRequest> saveClassValidator,
        IValidator<AssignClassRequest> assignClassValidator,
        IValidator<BatchAssignClassRequest> batchAssignClassValidator,
        IValidator<AssignHomeroomTeacherRequest> assignHomeroomTeacherValidator,
        IValidator<AssignAssistantTeachersRequest> assignAssistantTeachersValidator)
    {
        _classService = classService;
        _saveClassValidator = saveClassValidator;
        _assignClassValidator = assignClassValidator;
        _batchAssignClassValidator = batchAssignClassValidator;
        _assignHomeroomTeacherValidator = assignHomeroomTeacherValidator;
        _assignAssistantTeachersValidator = assignAssistantTeachersValidator;
    }

    [Authorize(Roles = Roles.Admin)]
    [HttpGet("grade-levels")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<GradeLevelResponse>>>> GetGradeLevels()
    {
        var result = await _classService.GetGradeLevelsAsync();
        return Ok(ApiResponse<IReadOnlyList<GradeLevelResponse>>.Ok(result));
    }

    // Chỉ lớp đang hoạt động, xếp theo khối
    [Authorize(Roles = $"{Roles.Admin},{Roles.Accountant}")]
    [HttpGet("classes")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<ClassResponse>>>> GetClasses()
    {
        var result = await _classService.GetClassesAsync();
        return Ok(ApiResponse<IReadOnlyList<ClassResponse>>.Ok(result));
    }

    // Chưa có route xem một lớp nên 201 không kèm Location (api-conventions §4)
    [Authorize(Roles = Roles.Admin)]
    [HttpPost("classes")]
    public async Task<ActionResult<ApiResponse<ClassResponse>>> CreateClass([FromBody] SaveClassRequest request)
    {
        var validationResult = await _saveClassValidator.ValidateAsync(request);
        if (!validationResult.IsValid)
        {
            var errors = validationResult.Errors.Select(e => e.ErrorMessage).ToList();
            return BadRequest(ApiResponse<ClassResponse>.Fail(errors));
        }

        var result = await _classService.CreateClassAsync(request);

        return result.Outcome switch
        {
            ClassOutcome.Success => StatusCode(StatusCodes.Status201Created, ApiResponse<ClassResponse>.Ok(result.Class!)),
            ClassOutcome.GradeLevelNotFound => NotFound(ApiResponse<ClassResponse>.Fail("Không tìm thấy khối.")),
            ClassOutcome.DuplicateClassName => Conflict(ApiResponse<ClassResponse>.Fail(DuplicateClassNameMessage)),
            _ => throw new InvalidOperationException($"Kết quả tạo lớp không xử lý: {result.Outcome}")
        };
    }

    // Gửi đủ khối, tên và sĩ số; đổi khối chỉ khi lớp chưa có trẻ
    [Authorize(Roles = Roles.Admin)]
    [HttpPut("classes/{id:guid}")]
    public async Task<ActionResult<ApiResponse<ClassResponse>>> UpdateClass(
        Guid id, [FromBody] SaveClassRequest request)
    {
        var validationResult = await _saveClassValidator.ValidateAsync(request);
        if (!validationResult.IsValid)
        {
            var errors = validationResult.Errors.Select(e => e.ErrorMessage).ToList();
            return BadRequest(ApiResponse<ClassResponse>.Fail(errors));
        }

        var result = await _classService.UpdateClassAsync(id, request);

        return result.Outcome switch
        {
            ClassOutcome.Success => Ok(ApiResponse<ClassResponse>.Ok(result.Class!)),
            ClassOutcome.ClassNotFound => NotFound(ApiResponse<ClassResponse>.Fail("Không tìm thấy lớp học.")),
            ClassOutcome.GradeLevelNotFound => NotFound(ApiResponse<ClassResponse>.Fail("Không tìm thấy khối.")),
            ClassOutcome.ClassArchived => Conflict(ApiResponse<ClassResponse>.Fail(ClassArchivedMessage)),
            ClassOutcome.DuplicateClassName => Conflict(ApiResponse<ClassResponse>.Fail(DuplicateClassNameMessage)),
            ClassOutcome.ChangeGradeWithChildren => Conflict(ApiResponse<ClassResponse>.Fail(
                "Chỉ đổi khối khi lớp chưa có trẻ. Hãy chuyển hoặc gỡ hết trẻ khỏi lớp trước.")),
            ClassOutcome.MaxCapacityBelowChildCount => Conflict(ApiResponse<ClassResponse>.Fail(
                "Sĩ số tối đa không được nhỏ hơn số trẻ đang có trong lớp.")),
            _ => throw new InvalidOperationException($"Kết quả sửa lớp không xử lý: {result.Outcome}")
        };
    }

    // Hành động nghiệp vụ một chiều, không tạo tài nguyên mới nên trả 200 (api-conventions §4)
    [Authorize(Roles = Roles.Admin)]
    [HttpPost("classes/{id:guid}/archive")]
    public async Task<ActionResult<ApiResponse<ClassResponse>>> ArchiveClass(Guid id)
    {
        var result = await _classService.ArchiveClassAsync(id);

        return result.Outcome switch
        {
            ClassOutcome.Success => Ok(ApiResponse<ClassResponse>.Ok(result.Class!)),
            ClassOutcome.ClassNotFound => NotFound(ApiResponse<ClassResponse>.Fail("Không tìm thấy lớp học.")),
            ClassOutcome.ClassArchived => Conflict(ApiResponse<ClassResponse>.Fail("Lớp này đã được lưu trữ.")),
            ClassOutcome.ArchiveWithChildren => Conflict(ApiResponse<ClassResponse>.Fail(
                "Lớp vẫn còn trẻ. Hãy chuyển hoặc gỡ hết trẻ khỏi lớp trước khi lưu trữ.")),
            _ => throw new InvalidOperationException($"Kết quả lưu trữ lớp không xử lý: {result.Outcome}")
        };
    }

    [Authorize(Roles = Roles.Admin)]
    [HttpPut("classes/{id:guid}/homeroom-teacher")]
    public async Task<ActionResult<ApiResponse<ClassResponse>>> AssignHomeroomTeacher(
        Guid id, [FromBody] AssignHomeroomTeacherRequest request)
    {
        var validationResult = await _assignHomeroomTeacherValidator.ValidateAsync(request);
        if (!validationResult.IsValid)
        {
            var errors = validationResult.Errors.Select(e => e.ErrorMessage).ToList();
            return BadRequest(ApiResponse<ClassResponse>.Fail(errors));
        }

        var result = await _classService.AssignHomeroomTeacherAsync(id, request);

        return result.Outcome switch
        {
            ClassOutcome.Success => Ok(ApiResponse<ClassResponse>.Ok(result.Class!)),
            ClassOutcome.ClassNotFound => NotFound(ApiResponse<ClassResponse>.Fail("Không tìm thấy lớp học.")),
            ClassOutcome.ClassArchived => Conflict(ApiResponse<ClassResponse>.Fail(ClassArchivedMessage)),
            ClassOutcome.UserNotFound => NotFound(ApiResponse<ClassResponse>.Fail("Không tìm thấy tài khoản.")),
            ClassOutcome.NotTeacherRole => Conflict(ApiResponse<ClassResponse>.Fail(
                "Tài khoản này không có vai trò Giáo viên.")),
            ClassOutcome.TeacherInactive => Conflict(ApiResponse<ClassResponse>.Fail(
                "Tài khoản giáo viên này đang bị vô hiệu hóa.")),
            ClassOutcome.NoTeacherProfile => Conflict(ApiResponse<ClassResponse>.Fail(
                "Giáo viên này chưa có hồ sơ giáo viên. Kế toán cần lập hồ sơ trước khi phân công lớp.")),
            ClassOutcome.AlreadyHomeroom => Conflict(ApiResponse<ClassResponse>.Fail(
                "Giáo viên này đã là giáo viên chủ nhiệm của lớp.")),
            ClassOutcome.NoHomeroomTeacher => Conflict(ApiResponse<ClassResponse>.Fail(
                "Lớp này chưa có giáo viên chủ nhiệm.")),
            ClassOutcome.HomeroomIsAssistant => Conflict(ApiResponse<ClassResponse>.Fail(
                "Giáo viên này đang là giáo viên phụ của lớp. Hãy gỡ khỏi danh sách giáo viên phụ trước.")),
            _ => throw new InvalidOperationException($"Kết quả gán giáo viên chủ nhiệm không xử lý: {result.Outcome}")
        };
    }

    // FR-CLASS-02: gửi toàn bộ danh sách giáo viên phụ, rỗng là gỡ hết; không có DELETE
    [Authorize(Roles = Roles.Admin)]
    [HttpPut("classes/{id:guid}/assistant-teachers")]
    public async Task<ActionResult<ApiResponse<ClassResponse>>> AssignAssistantTeachers(
        Guid id, [FromBody] AssignAssistantTeachersRequest request)
    {
        var validationResult = await _assignAssistantTeachersValidator.ValidateAsync(request);
        if (!validationResult.IsValid)
        {
            var errors = validationResult.Errors.Select(e => e.ErrorMessage).ToList();
            return BadRequest(ApiResponse<ClassResponse>.Fail(errors));
        }

        var result = await _classService.AssignAssistantTeachersAsync(id, request);

        return result.Outcome switch
        {
            ClassOutcome.Success => Ok(ApiResponse<ClassResponse>.Ok(result.Class!)),
            ClassOutcome.ClassNotFound => NotFound(ApiResponse<ClassResponse>.Fail("Không tìm thấy lớp học.")),
            ClassOutcome.ClassArchived => Conflict(ApiResponse<ClassResponse>.Fail(ClassArchivedMessage)),
            ClassOutcome.InvalidAssistantTeacher => Conflict(ApiResponse<ClassResponse>.Fail(
                "Có tài khoản trong danh sách không phải giáo viên đang hoạt động có hồ sơ giáo viên.")),
            ClassOutcome.AssistantIsHomeroom => Conflict(ApiResponse<ClassResponse>.Fail(
                "Giáo viên chủ nhiệm của lớp không thể đồng thời là giáo viên phụ của lớp đó.")),
            _ => throw new InvalidOperationException($"Kết quả gán giáo viên phụ không xử lý: {result.Outcome}")
        };
    }

    // AC-CLASS-04: mỗi trẻ chỉ có họ tên, ngày sinh, lớp hiện tại
    [Authorize(Roles = Roles.Admin)]
    [HttpGet("class-placements")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<ClassPlacementResponse>>>> GetPlacements()
    {
        var result = await _classService.GetPlacementsAsync();
        return Ok(ApiResponse<IReadOnlyList<ClassPlacementResponse>>.Ok(result));
    }

    [Authorize(Roles = Roles.Admin)]
    [HttpPut("class-placements/{childId:guid}")]
    public async Task<ActionResult<ApiResponse<ClassPlacementResponse>>> AssignClass(
        Guid childId, [FromBody] AssignClassRequest request)
    {
        var validationResult = await _assignClassValidator.ValidateAsync(request);
        if (!validationResult.IsValid)
        {
            var errors = validationResult.Errors.Select(e => e.ErrorMessage).ToList();
            return BadRequest(ApiResponse<ClassPlacementResponse>.Fail(errors));
        }

        var result = await _classService.AssignClassAsync(childId, request);

        return result.Outcome switch
        {
            ClassOutcome.Success => Ok(ApiResponse<ClassPlacementResponse>.Ok(result.Placement!)),
            ClassOutcome.ChildNotFound => NotFound(ApiResponse<ClassPlacementResponse>.Fail("Không tìm thấy trẻ.")),
            ClassOutcome.ClassNotFound => NotFound(ApiResponse<ClassPlacementResponse>.Fail("Không tìm thấy lớp học.")),
            // AC-CLASS-03 và UC-CLASS-01 (E1) chốt 400 cho xếp sai nhóm tuổi
            ClassOutcome.AgeMismatch => BadRequest(ApiResponse<ClassPlacementResponse>.Fail(
                "Tuổi của trẻ không khớp độ tuổi của lớp này.")),
            ClassOutcome.ClassArchived => Conflict(ApiResponse<ClassPlacementResponse>.Fail(ClassArchivedMessage)),
            ClassOutcome.AlreadyInClass => Conflict(ApiResponse<ClassPlacementResponse>.Fail("Trẻ đã ở lớp này.")),
            ClassOutcome.ClassFull => Conflict(ApiResponse<ClassPlacementResponse>.Fail(
                "Lớp đã đủ sĩ số tối đa, không xếp thêm trẻ được.")),
            ClassOutcome.NotInAnyClass => Conflict(ApiResponse<ClassPlacementResponse>.Fail("Trẻ chưa được xếp lớp.")),
            ClassOutcome.ChildChanged => Conflict(ApiResponse<ClassPlacementResponse>.Fail(
                "Thông tin của trẻ vừa được cập nhật. Vui lòng tải lại rồi thử lại.")),
            ClassOutcome.ClassChanged => Conflict(ApiResponse<ClassPlacementResponse>.Fail(
                "Thông tin của lớp vừa được cập nhật. Vui lòng tải lại rồi thử lại.")),
            _ => throw new InvalidOperationException($"Kết quả xếp lớp không xử lý: {result.Outcome}")
        };
    }

    // D39 mục 21: xếp tối đa 50 trẻ vào một lớp, tất cả hoặc không (AC-CLASS-13). Status code như route từng
    // trẻ; sai tuổi hay trẻ đã ở lớp này thì message nêu họ tên những trẻ cần bỏ khỏi lô. Route "batch" không
    // khớp ràng buộc {childId:guid} của route trên nên hai route không lẫn nhau
    [Authorize(Roles = Roles.Admin)]
    [HttpPut("class-placements/batch")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<ClassPlacementResponse>>>> AssignClassBatch(
        [FromBody] BatchAssignClassRequest request)
    {
        var validationResult = await _batchAssignClassValidator.ValidateAsync(request);
        if (!validationResult.IsValid)
            return BadRequest(ApiResponse<IReadOnlyList<ClassPlacementResponse>>.Fail(
                BatchRequests.ErrorMessages(validationResult)));

        var result = await _classService.AssignClassBatchAsync(request);
        var childNames = string.Join(", ", result.InvalidChildNames ?? []);

        return result.Outcome switch
        {
            ClassOutcome.Success => Ok(ApiResponse<IReadOnlyList<ClassPlacementResponse>>.Ok(result.Placements!)),
            ClassOutcome.ChildNotFound => NotFound(
                ApiResponse<IReadOnlyList<ClassPlacementResponse>>.Fail("Không tìm thấy trẻ.")),
            ClassOutcome.ClassNotFound => NotFound(
                ApiResponse<IReadOnlyList<ClassPlacementResponse>>.Fail("Không tìm thấy lớp học.")),
            ClassOutcome.AgeMismatch => BadRequest(ApiResponse<IReadOnlyList<ClassPlacementResponse>>.Fail(
                $"Tuổi của trẻ không khớp độ tuổi của lớp này: {childNames}. Không trẻ nào được xếp.")),
            ClassOutcome.ClassArchived => Conflict(
                ApiResponse<IReadOnlyList<ClassPlacementResponse>>.Fail(ClassArchivedMessage)),
            ClassOutcome.AlreadyInClass => Conflict(ApiResponse<IReadOnlyList<ClassPlacementResponse>>.Fail(
                $"Có trẻ đã ở lớp này: {childNames}. Không trẻ nào được xếp.")),
            ClassOutcome.ClassFull => Conflict(ApiResponse<IReadOnlyList<ClassPlacementResponse>>.Fail(
                "Lớp không đủ chỗ cho tất cả trẻ đã chọn theo sĩ số tối đa. Không trẻ nào được xếp.")),
            ClassOutcome.ChildChanged => Conflict(ApiResponse<IReadOnlyList<ClassPlacementResponse>>.Fail(
                "Thông tin của trẻ vừa được cập nhật nên chưa xếp trẻ nào. Vui lòng tải lại rồi thử lại.")),
            ClassOutcome.ClassChanged => Conflict(ApiResponse<IReadOnlyList<ClassPlacementResponse>>.Fail(
                "Thông tin của lớp vừa được cập nhật nên chưa xếp trẻ nào. Vui lòng tải lại rồi thử lại.")),
            _ => throw new InvalidOperationException($"Kết quả xếp nhiều trẻ không xử lý: {result.Outcome}")
        };
    }
}
