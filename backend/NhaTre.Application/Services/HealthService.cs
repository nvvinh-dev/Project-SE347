using System.Globalization;
using System.Text;
using NhaTre.Application.DTOs.Health;
using NhaTre.Application.Interfaces;
using NhaTre.Domain.Constants;
using NhaTre.Domain.Entities;

namespace NhaTre.Application.Services;

public class HealthService : IHealthService
{
    // Nhiệt độ trong thông báo viết kiểu Việt Nam (37,5), không phụ thuộc culture của máy chủ
    private static readonly NumberFormatInfo VietnameseNumberFormat = new()
    {
        NumberDecimalSeparator = ","
    };

    private readonly IHealthRepository _healthRepository;
    private readonly INotificationService _notificationService;

    public HealthService(IHealthRepository healthRepository, INotificationService notificationService)
    {
        _healthRepository = healthRepository;
        _notificationService = notificationService;
    }

    public async Task<QuickHealthStatusResponse?> GetQuickHealthStatusByIdAsync(Guid id, Guid teacherUserId)
    {
        var quickHealthStatus = await _healthRepository.FindQuickHealthStatusInHomeroomClassAsync(id, teacherUserId);
        return quickHealthStatus is null ? null : ToResponse(quickHealthStatus, quickHealthStatus.Child.FullName);
    }

    // FR-HEALTH-01. Trẻ không tồn tại, chưa xếp lớp hay thuộc lớp khác đều ngoài phạm vi → 404
    // (BR-SCOPE-02, D40 mục 2). Thời điểm và người ghi nhận do server đặt (D44 mục 2). Bản ghi đã
    // tạo không sửa, không xóa
    public async Task<QuickHealthStatusResponse?> CreateQuickHealthStatusAsync(
        QuickHealthStatusRequest request, Guid teacherUserId)
    {
        var child = await _healthRepository.FindChildInHomeroomClassAsync(request.ChildId, teacherUserId);
        if (child is null)
            return null;

        // Người ghi nhận là chính giáo viên đang thao tác, kể cả khi là giáo viên phụ (D44 mục 2). Qua được
        // bước lọc phạm vi thì tài khoản đã có hồ sơ teachers; không còn hồ sơ thì coi như ngoài phạm vi
        var teacherId = await _healthRepository.FindTeacherIdAsync(teacherUserId);
        if (teacherId is null)
            return null;

        var quickHealthStatus = new QuickHealthStatus
        {
            ChildId = child.Id,
            RecordedByTeacherId = teacherId.Value,
            RecordedAt = DateTime.UtcNow,
            Mood = request.Mood,
            TemperatureCelsius = request.TemperatureCelsius,
            Notes = request.Notes.Trim()
        };

        // Soạn thông báo trước khi lưu: tâm trạng chưa có tên tiếng Việt thì dừng ở đây, chưa ghi gì
        // vào database, giáo viên gửi lại không thành hai bản ghi
        var message = QuickHealthStatusMessage(child.FullName, quickHealthStatus);

        _healthRepository.AddQuickHealthStatus(quickHealthStatus);
        await _healthRepository.SaveChangesAsync();

        // D39 mục 6: gửi phụ huynh của đúng trẻ, sau khi bản ghi đã lưu. Không gửi Y tế (AC-NOTI-04)
        await _notificationService.NotifyParentsOfChildAsync(child.Id, message);

        return ToResponse(quickHealthStatus, child.FullName);
    }

    // FR-HEALTH-01, D39 mục 21: ghi cho nhiều trẻ một lần. Kiểm phạm vi mọi trẻ trước khi ghi: một trẻ
    // ngoài phạm vi → 404 cho cả lô, không lưu gì (AC-HEALTH-19). Mọi quy tắc khác như CreateQuickHealthStatusAsync
    public async Task<IReadOnlyList<QuickHealthStatusResponse>?> CreateQuickHealthStatusesAsync(
        BatchQuickHealthStatusRequest request, Guid teacherUserId)
    {
        var childIds = request.Items.Select(i => i.ChildId).ToList();

        // Validator đã chặn trẻ trùng, nên đủ số trẻ nghĩa là mọi trẻ đều trong phạm vi
        var children = await _healthRepository.FindChildrenInHomeroomClassAsync(childIds, teacherUserId);
        if (children.Count != childIds.Count)
            return null;

        var teacherId = await _healthRepository.FindTeacherIdAsync(teacherUserId);
        if (teacherId is null)
            return null;

        var childrenById = children.ToDictionary(c => c.Id);
        var now = DateTime.UtcNow;

        // Soạn mọi thông báo trước khi lưu, cùng lý do như CreateQuickHealthStatusAsync
        var records = request.Items
            .Select(i =>
            {
                var quickHealthStatus = new QuickHealthStatus
                {
                    ChildId = i.ChildId,
                    RecordedByTeacherId = teacherId.Value,
                    RecordedAt = now,
                    Mood = i.Mood,
                    TemperatureCelsius = i.TemperatureCelsius,
                    Notes = i.Notes.Trim()
                };
                var child = childrenById[i.ChildId];
                return (QuickHealthStatus: quickHealthStatus, Child: child,
                    Message: QuickHealthStatusMessage(child.FullName, quickHealthStatus));
            })
            .ToList();

        _healthRepository.AddQuickHealthStatuses(records.Select(r => r.QuickHealthStatus).ToList());
        await _healthRepository.SaveChangesAsync();

        // Mỗi bản ghi một thông báo cho phụ huynh của đúng trẻ đó, sau khi cả lô đã lưu (D39 mục 21)
        foreach (var record in records)
            await _notificationService.NotifyParentsOfChildAsync(record.Child.Id, record.Message);

        return records.Select(r => ToResponse(r.QuickHealthStatus, r.Child.FullName)).ToList();
    }

    // FR-HEALTH-07. Đây cũng là danh sách trẻ của lớp để màn hình giáo viên chọn trẻ (D45). Giáo viên
    // chưa được gán lớp thì danh sách rỗng (UC-HEALTH-06)
    public async Task<IReadOnlyList<HomeroomChildResponse>> GetHomeroomChildrenAsync(Guid teacherUserId)
    {
        var children = await _healthRepository.GetChildrenInHomeroomClassesAsync(teacherUserId);
        return children.Select(ToHomeroomChild).ToList();
    }

    // Trẻ không tồn tại, chưa xếp lớp hay thuộc lớp khác đều ngoài phạm vi → 404 (AC-HEALTH-17)
    public async Task<HomeroomChildResponse?> GetHomeroomChildByIdAsync(Guid childId, Guid teacherUserId)
    {
        var child = await _healthRepository.FindChildInHomeroomClassAsync(childId, teacherUserId);
        return child is null ? null : ToHomeroomChild(child);
    }

    // Danh sách để màn hình Y tế chọn trẻ (ghi số đo, xem lịch sử, ghi lưu ý). Y tế làm việc với trẻ
    // toàn trường (D43 mục 2), nên trẻ chưa xếp lớp vẫn có trong danh sách; không phân trang
    public async Task<IReadOnlyList<SchoolChildResponse>> GetSchoolChildrenAsync()
    {
        var children = await _healthRepository.GetAllChildrenAsync();
        return children.Select(ToSchoolChild).ToList();
    }

    // FR-HEALTH-02, FR-HEALTH-03. Y tế ghi số đo cho trẻ toàn trường (D43 mục 2), nên chỉ trẻ không
    // tồn tại mới là 404. Thời điểm đo và người ghi nhận do server đặt (D44 mục 2, AC-HEALTH-09). Số
    // đo không sinh thông báo (D39 mục 6); đã tạo thì không sửa, không xóa
    public async Task<GrowthMeasurementResponse?> CreateGrowthMeasurementAsync(
        Guid childId, GrowthMeasurementRequest request, Guid medicalUserId)
    {
        if (!await _healthRepository.ChildExistsAsync(childId))
            return null;

        var growthMeasurement = new GrowthMeasurement
        {
            ChildId = childId,
            RecordedByUserId = medicalUserId,
            MeasuredAt = DateTime.UtcNow,
            HeightCm = request.HeightCm,
            WeightKg = request.WeightKg
        };

        _healthRepository.AddGrowthMeasurement(growthMeasurement);
        await _healthRepository.SaveChangesAsync();

        return ToGrowthMeasurement(growthMeasurement);
    }

    public async Task<IReadOnlyList<GrowthMeasurementResponse>?> GetGrowthMeasurementsOfChildAsync(Guid childId)
    {
        if (!await _healthRepository.ChildExistsAsync(childId))
            return null;

        var growthMeasurements = await _healthRepository.GetGrowthMeasurementsOfChildAsync(childId);
        return growthMeasurements.Select(ToGrowthMeasurement).ToList();
    }

    public async Task<GrowthMeasurementResponse?> GetGrowthMeasurementByIdAsync(Guid id)
    {
        var growthMeasurement = await _healthRepository.FindGrowthMeasurementAsync(id);
        return growthMeasurement is null ? null : ToGrowthMeasurement(growthMeasurement);
    }

    // FR-HEALTH-04. Y tế xem lịch sử của trẻ toàn trường (BR-HEALTH-04), nên chỉ trẻ không tồn tại mới
    // là 404. Gộp cả 3 nguồn, mới nhất trước (D39 mục 9); trùng thời điểm thì sắp tiếp theo id để thứ tự
    // không đổi giữa các lần gọi. Không phân trang, như các lịch sử khác (api-conventions §2.1)
    public async Task<HealthHistoryResponse?> GetHealthHistoryAsync(Guid childId)
    {
        var child = await _healthRepository.FindChildAsync(childId);
        if (child is null)
            return null;

        var incidents = await _healthRepository.GetIncidentsOfChildAsync(childId);
        var quickHealthStatuses = await _healthRepository.GetQuickHealthStatusesOfChildAsync(childId);
        var growthMeasurements = await _healthRepository.GetGrowthMeasurementsOfChildAsync(childId);

        IEnumerable<HealthHistoryItemResponse> items = incidents.Select(ToIncidentHistoryItem);
        var history = items
            .Concat(quickHealthStatuses.Select(ToQuickHealthStatusHistoryItem))
            .Concat(growthMeasurements.Select(ToGrowthMeasurementHistoryItem))
            .OrderByDescending(item => item.OccurredAtUtc)
            .ThenBy(item => item.Id)
            .ToList();

        return new HealthHistoryResponse(ToSchoolChild(child), history);
    }

    // FR-HEALTH-06. Y tế ghi lưu ý cho trẻ toàn trường (D43 mục 2), nên chỉ trẻ không tồn tại mới là 404.
    // Đây là chỗ chuẩn hóa duy nhất của lưu ý (D39 mục 14): bỏ khoảng trắng hai đầu, còn rỗng thì lưu
    // null. Chỉ sửa health_notes, không lưu lịch sử các lần sửa (UC-HEALTH-05). Không sinh thông báo
    // (D39 mục 6), không ghi security_events (D50)
    public async Task<SchoolChildResponse?> UpdateHealthNotesAsync(Guid childId, UpdateHealthNotesRequest request)
    {
        var child = await _healthRepository.FindChildForUpdateAsync(childId);
        if (child is null)
            return null;

        child.HealthNotes = string.IsNullOrWhiteSpace(request.HealthNotes) ? null : request.HealthNotes.Trim();
        await _healthRepository.SaveChangesAsync();

        // Trả luôn trẻ vừa sửa để màn hình Y tế cập nhật mà không phải tải lại danh sách
        return ToSchoolChild(child);
    }

    // FR-HEALTH-05. Phạm vi là các trẻ có liên kết với tài khoản này trong child_guardians (BR-SCOPE-01,
    // D39 mục 10), không phụ thuộc lớp. Trẻ không tồn tại và trẻ không liên kết cùng trả null để
    // Controller trả 404 mà không lộ trẻ đó có tồn tại hay không (AC-HEALTH-11). Chỉ đọc (BR-HEALTH-06)
    public async Task<ChildHealthResponse?> GetChildHealthForGuardianAsync(Guid childId, Guid parentUserId)
    {
        // Tìm trẻ trong phạm vi trước để phân biệt trẻ ngoài phạm vi (404) với con mình chưa có bản ghi nào
        // (danh sách rỗng); lưu ý sức khỏe cũng lấy từ đây
        var child = await _healthRepository.FindChildOfGuardianAsync(childId, parentUserId);
        if (child is null)
            return null;

        var quickHealthStatuses =
            await _healthRepository.GetQuickHealthStatusesOfChildForGuardianAsync(childId, parentUserId);
        var growthMeasurements =
            await _healthRepository.GetGrowthMeasurementsOfChildForGuardianAsync(childId, parentUserId);

        return new ChildHealthResponse(
            HealthNotesOrNull(child),
            quickHealthStatuses.Select(ToChildQuickHealthStatus).ToList(),
            growthMeasurements.Select(ToChildGrowthMeasurement).ToList());
    }

    // FR-HEALTH-08. Danh mục cho màn hình chọn thành phần gây dị ứng của Y tế và thực đơn của Kế toán: 10 mục cố
    // định rồi các mục "Khác" theo thứ tự thêm (D39 mục 19)
    public async Task<IReadOnlyList<AllergenResponse>> GetAllergensAsync()
    {
        var allergens = await _healthRepository.GetAllergensAsync();
        return allergens.Select(ToAllergen).ToList();
    }

    // Y tế xem thành phần gây dị ứng của trẻ toàn trường (D43 mục 2), nên chỉ trẻ không tồn tại mới là 404
    public async Task<IReadOnlyList<AllergenResponse>?> GetAllergensOfChildAsync(Guid childId)
        => ToAllergens(await _healthRepository.FindAllergensOfChildAsync(childId));

    // Trẻ không tồn tại, chưa xếp lớp hay thuộc lớp khác đều ngoài phạm vi → 404 (BR-HEALTH-09)
    public async Task<IReadOnlyList<AllergenResponse>?> GetAllergensOfHomeroomChildAsync(
        Guid childId, Guid teacherUserId)
        => ToAllergens(await _healthRepository.FindAllergensOfChildInHomeroomClassAsync(childId, teacherUserId));

    // Trẻ không tồn tại và trẻ không liên kết cùng trả null, không lộ trẻ đó có tồn tại hay không
    // (UC-HEALTH-07 E2). Phụ huynh chỉ xem để kiểm lại, sai thì báo Y tế (BR-HEALTH-09)
    public async Task<IReadOnlyList<AllergenResponse>?> GetAllergensOfChildForGuardianAsync(
        Guid childId, Guid parentUserId)
        => ToAllergens(await _healthRepository.FindAllergensOfChildOfGuardianAsync(childId, parentUserId));

    // FR-HEALTH-08: Y tế hoặc Kế toán thêm mục "Khác" khi thành phần không có trong danh mục (D39 mục 19). Tên
    // chuẩn hóa (Unicode NFC, gộp khoảng trắng) trước khi so trùng và lưu, để cùng một tên gõ bằng hai bộ gõ
    // khác nhau không thành hai mục. Trùng tên đã có thì trả mục đó kèm DuplicateName. Không sinh thông báo,
    // không ghi security_events (D50)
    public async Task<CreateAllergenResult> CreateAllergenAsync(CreateAllergenRequest request)
    {
        var name = NormalizeAllergenName(request.Name!);

        var existing = await _healthRepository.FindAllergenByNameAsync(name);
        if (existing is not null)
            return new CreateAllergenResult(CreateAllergenOutcome.DuplicateName, ToAllergen(existing));

        var created = await _healthRepository.AddAllergenAsync(name);
        if (created is null)
        {
            // Người khác vừa thêm cùng tên giữa lúc kiểm và lúc ghi
            existing = await _healthRepository.FindAllergenByNameAsync(name);
            return new CreateAllergenResult(
                CreateAllergenOutcome.DuplicateName, existing is null ? null : ToAllergen(existing));
        }

        return new CreateAllergenResult(CreateAllergenOutcome.Created, ToAllergen(created));
    }

    // FR-HEALTH-08. Chỉ Y tế ghi, cho trẻ toàn trường (BR-HEALTH-09). Validator đã chặn danh sách null, mã sai dạng
    // và mã lặp; ở đây đối chiếu mã với danh mục trước khi tìm trẻ, để mã sai luôn là 400 như validator. Sai
    // thì danh sách cũ giữ nguyên (AC-HEALTH-20). Từ request kế tiếp cảnh báo dị ứng dùng danh sách mới
    // (UC-HEALTH-07). Không sinh thông báo (D39 mục 6), không ghi security_events (D50)
    public async Task<UpdateChildAllergensResult> UpdateAllergensOfChildAsync(
        Guid childId, UpdateChildAllergensRequest request)
    {
        if (!await _healthRepository.AllergenCodesExistAsync(request.AllergenCodes!))
            return new UpdateChildAllergensResult(UpdateChildAllergensOutcome.UnknownAllergen);

        var allergens = ToAllergens(
            await _healthRepository.ReplaceAllergensOfChildAsync(childId, request.AllergenCodes!));
        return allergens is null
            ? new UpdateChildAllergensResult(UpdateChildAllergensOutcome.ChildNotFound)
            : new UpdateChildAllergensResult(UpdateChildAllergensOutcome.Success, allergens);
    }

    private static string NormalizeAllergenName(string name)
        => string.Join(' ', name.Normalize(NormalizationForm.FormC)
            .Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));

    private static string QuickHealthStatusMessage(string childFullName, QuickHealthStatus quickHealthStatus)
    {
        var temperature = quickHealthStatus.TemperatureCelsius is null
            ? ""
            : $", nhiệt độ {quickHealthStatus.TemperatureCelsius.Value.ToString("0.0", VietnameseNumberFormat)} °C";

        return $"Giáo viên vừa ghi nhận sức khỏe của bé {childFullName}: tâm trạng " +
            $"{MoodDisplayName(quickHealthStatus.Mood)}{temperature}. Ghi chú: {quickHealthStatus.Notes}";
    }

    // Thông báo là câu tiếng Việt hoàn chỉnh do backend soạn (D25), nên không ghi giá trị tiếng Anh lưu trong database
    private static string MoodDisplayName(string mood) => mood switch
    {
        HealthMoods.Happy => "vui vẻ",
        HealthMoods.Normal => "bình thường",
        HealthMoods.Tired => "mệt",
        HealthMoods.Fussy => "quấy khóc",
        _ => throw new InvalidOperationException($"Tâm trạng không xử lý: {mood}")
    };

    private static QuickHealthStatusResponse ToResponse(QuickHealthStatus quickHealthStatus, string childFullName)
        => new(quickHealthStatus.Id, quickHealthStatus.ChildId, childFullName, quickHealthStatus.RecordedAt,
            quickHealthStatus.Mood, quickHealthStatus.TemperatureCelsius, quickHealthStatus.Notes);

    private static HomeroomChildResponse ToHomeroomChild(Child child)
        => new(child.Id, child.FullName, HealthNotesOrNull(child));

    private static SchoolChildResponse ToSchoolChild(Child child)
        => new(child.Id, child.FullName, child.DateOfBirth, HealthNotesOrNull(child));

    // Lưu ý chỉ có khoảng trắng coi như không có, để giao diện chỉ phải xét null khi đánh dấu trẻ (AC-HEALTH-16).
    // Ghi qua UpdateHealthNotesAsync đã chuẩn hóa sẵn; đây chỉ là chốt chặn phía đọc
    private static string? HealthNotesOrNull(Child child)
        => string.IsNullOrWhiteSpace(child.HealthNotes) ? null : child.HealthNotes;

    private static GrowthMeasurementResponse ToGrowthMeasurement(GrowthMeasurement growthMeasurement)
        => new(growthMeasurement.Id, growthMeasurement.ChildId, growthMeasurement.MeasuredAt,
            growthMeasurement.HeightCm, growthMeasurement.WeightKg);

    private static IncidentHistoryItemResponse ToIncidentHistoryItem(Incident incident)
        => new(incident.Id, incident.OccurredAt, incident.Description, incident.IncidentPhotos.Count);

    private static QuickHealthStatusHistoryItemResponse ToQuickHealthStatusHistoryItem(
        QuickHealthStatus quickHealthStatus)
        => new(quickHealthStatus.Id, quickHealthStatus.RecordedAt, quickHealthStatus.Mood,
            quickHealthStatus.TemperatureCelsius, quickHealthStatus.Notes);

    private static GrowthMeasurementHistoryItemResponse ToGrowthMeasurementHistoryItem(
        GrowthMeasurement growthMeasurement)
        => new(growthMeasurement.Id, growthMeasurement.MeasuredAt, growthMeasurement.HeightCm,
            growthMeasurement.WeightKg);

    private static ChildQuickHealthStatusResponse ToChildQuickHealthStatus(QuickHealthStatus quickHealthStatus)
        => new(quickHealthStatus.Id, quickHealthStatus.RecordedAt, quickHealthStatus.Mood,
            quickHealthStatus.TemperatureCelsius, quickHealthStatus.Notes);

    private static ChildGrowthMeasurementResponse ToChildGrowthMeasurement(GrowthMeasurement growthMeasurement)
        => new(growthMeasurement.Id, growthMeasurement.MeasuredAt, growthMeasurement.HeightCm,
            growthMeasurement.WeightKg);

    private static AllergenResponse ToAllergen(Allergen allergen) => new(allergen.Code, allergen.Name);

    private static IReadOnlyList<AllergenResponse>? ToAllergens(IReadOnlyList<Allergen>? allergens)
        => allergens?.Select(ToAllergen).ToList();
}
