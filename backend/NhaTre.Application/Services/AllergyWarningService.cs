using NhaTre.Application.Common;
using NhaTre.Application.DTOs.AllergyWarnings;
using NhaTre.Application.Interfaces;
using NhaTre.Domain.Entities;

namespace NhaTre.Application.Services;

// FR-HEALTH-09 (D39 mục 19, BR-HEALTH-10): trẻ có cảnh báo dị ứng ở ngày D khi tập thành phần gây dị ứng của trẻ giao với
// tập thành phần gây dị ứng của ngày D trong thực đơn tuần chứa D. Cảnh báo tính lúc đọc, không lưu; chỉ lần giáo viên xác
// nhận được lưu, mỗi lần một dòng, không sửa, không xóa. Ngày "hôm nay" theo giờ Việt Nam (D23).
// Không sinh thông báo: món trùng dị ứng đã được báo lúc Kế toán lưu thực đơn (FR-MENU-03). Không ghi
// security_events (không thuộc 8 sự kiện của D50)
public class AllergyWarningService : IAllergyWarningService
{
    private readonly IAllergyWarningRepository _allergyWarningRepository;

    public AllergyWarningService(IAllergyWarningRepository allergyWarningRepository)
    {
        _allergyWarningRepository = allergyWarningRepository;
    }

    // Hôm nay chưa có thực đơn, thực đơn hôm nay không có thành phần gây dị ứng hay giáo viên chưa phụ trách lớp nào thì
    // danh sách rỗng
    public async Task<IReadOnlyList<HomeroomAllergyWarningResponse>> GetTodayForTeacherAsync(Guid teacherUserId)
    {
        var today = VietnamTime.DateOf(DateTime.UtcNow);
        var menuDay = await FindMenuDayAsync(today);
        if (menuDay is null || menuDay.AllergenCodes.Count == 0)
            return [];

        // Repository chỉ trả các mã nằm trong tập của hôm nay, nên AllergenCodes của từng trẻ là tập trùng
        var children = await _allergyWarningRepository.GetChildrenInScopeWithAnyAllergenAsync(
            teacherUserId, menuDay.AllergenCodes);
        if (children.Count == 0)
            return [];

        var latest = await GetLatestAcknowledgementsAsync(children, today, today);

        return children
            .Select(child =>
            {
                var acknowledgement = latest.GetValueOrDefault((child.ChildId, today));
                return new HomeroomAllergyWarningResponse(
                    child.ChildId,
                    child.FullName,
                    child.AllergenCodes,
                    menuDay.Description,
                    IsAcknowledged(acknowledgement, menuDay, child.AllergenCodes),
                    acknowledgement is null ? null : ToResponse(acknowledgement));
            })
            .ToList();
    }

    // Kiểm phạm vi (404) trước điều kiện ghi (409), để giáo viên lớp khác không dò được trẻ nào có dị ứng
    // (AC-HEALTH-23 a). Gửi lại khi đã xác nhận thì vẫn thêm một dòng mới: mỗi lần xác nhận là một bằng chứng
    public async Task<AllergyAcknowledgementResult> AcknowledgeAsync(
        CreateAllergyAcknowledgementRequest request, Guid teacherUserId)
    {
        if (!await _allergyWarningRepository.IsChildInScopeAsync(request.ChildId, teacherUserId))
            return new AllergyAcknowledgementResult(AllergyAcknowledgementOutcome.ChildNotFound);

        // Người xác nhận là chính giáo viên đang thao tác, kể cả giáo viên phụ (D44 mục 2); không còn hồ sơ
        // teachers thì coi như ngoài phạm vi, như FR-ATT-04
        var teacherId = await _allergyWarningRepository.FindTeacherIdAsync(teacherUserId);
        if (teacherId is null)
            return new AllergyAcknowledgementResult(AllergyAcknowledgementOutcome.ChildNotFound);

        // Ngày và giờ xác nhận lấy từ cùng một lần đọc đồng hồ
        var now = DateTime.UtcNow;
        var today = VietnamTime.DateOf(now);

        var menuDay = await FindMenuDayAsync(today);
        var childCodes = await _allergyWarningRepository.GetChildAllergenCodesAsync(request.ChildId);

        // Giữ thứ tự danh mục của thực đơn
        var matchedCodes = menuDay is null
            ? []
            : menuDay.AllergenCodes.Where(childCodes.Contains).ToList();

        // AC-HEALTH-21: trẻ không có cảnh báo hôm nay (UC-HEALTH-08 E1)
        if (matchedCodes.Count == 0)
            return new AllergyAcknowledgementResult(AllergyAcknowledgementOutcome.NoWarningToday);

        await _allergyWarningRepository.AddAcknowledgementAsync(new AllergyAcknowledgement
        {
            ChildId = request.ChildId,
            AcknowledgedByTeacherId = teacherId.Value,
            AckDate = today,
            AllergenCodes = matchedCodes.ToArray(),
            AcknowledgedAt = now
        });

        var teacherName = await _allergyWarningRepository.FindUserFullNameAsync(teacherUserId) ?? string.Empty;
        return new AllergyAcknowledgementResult(AllergyAcknowledgementOutcome.Success,
            new AllergyAcknowledgementResponse(matchedCodes, teacherName, now));
    }

    // UC-HEALTH-08 A2: mọi trẻ có cảnh báo trong tuần, theo từng ngày có thực đơn. Tuần chưa có thực đơn thì
    // danh sách rỗng. Ngày đã qua: đã xác nhận nếu lần xác nhận gần nhất của ngày đó còn hiệu lực; ngày chưa tới
    // thì luôn chưa xác nhận vì chỉ xác nhận được cho hôm nay
    public async Task<IReadOnlyList<AllergyWarningDayResponse>> GetWeekAsync(DateOnly weekStartDate)
    {
        var days = await _allergyWarningRepository.GetMenuDaysAsync(weekStartDate);
        var weekCodes = days.SelectMany(d => d.AllergenCodes).Distinct().ToList();

        var children = weekCodes.Count == 0
            ? []
            : await _allergyWarningRepository.GetChildrenWithAnyAllergenAsync(weekCodes);

        var latest = await GetLatestAcknowledgementsAsync(children, weekStartDate, weekStartDate.AddDays(6));

        return days
            .Select(day =>
            {
                var date = weekStartDate.AddDays(day.DayOfWeek - 1);
                var warnedChildren = children
                    .Select(child => (Child: child, Matched: day.AllergenCodes.Where(child.AllergenCodes.Contains).ToList()))
                    .Where(c => c.Matched.Count > 0)
                    .Select(c => new AllergyWarningChildResponse(
                        c.Child.ChildId,
                        c.Child.FullName,
                        c.Matched,
                        IsAcknowledged(latest.GetValueOrDefault((c.Child.ChildId, date)), day, c.Matched)))
                    .ToList();

                return new AllergyWarningDayResponse(date, day.DayOfWeek, warnedChildren);
            })
            .ToList();
    }

    // Ngày của thực đơn tuần chứa date. Tuần bắt đầu từ thứ Hai, DayOfWeek theo ISO 8601 như FR-MENU-01
    private async Task<MenuDayAllergens?> FindMenuDayAsync(DateOnly date)
    {
        var dayOfWeek = IsoDayOfWeek(date);
        var days = await _allergyWarningRepository.GetMenuDaysAsync(date.AddDays(1 - dayOfWeek));
        return days.FirstOrDefault(d => d.DayOfWeek == dayOfWeek);
    }

    private static int IsoDayOfWeek(DateOnly date)
        => date.DayOfWeek == DayOfWeek.Sunday ? 7 : (int)date.DayOfWeek;

    // Lần xác nhận gần nhất của từng (trẻ, ngày); repository trả cũ trước nên lần sau ghi đè lần trước
    private async Task<IReadOnlyDictionary<(Guid ChildId, DateOnly Date), AllergyAcknowledgementRecord>> GetLatestAcknowledgementsAsync(
        IReadOnlyList<ChildAllergenMatch> children, DateOnly fromDate, DateOnly toDate)
    {
        var latest = new Dictionary<(Guid ChildId, DateOnly Date), AllergyAcknowledgementRecord>();
        if (children.Count == 0)
            return latest;

        var acknowledgements = await _allergyWarningRepository.GetAcknowledgementsAsync(
            children.Select(c => c.ChildId).ToList(), fromDate, toDate);

        foreach (var acknowledgement in acknowledgements)
            latest[(acknowledgement.ChildId, acknowledgement.AckDate)] = acknowledgement;

        return latest;
    }

    // D39 mục 19: đã xác nhận khi lần xác nhận của ngày đó tạo sau menu_entries.updated_at, nên Kế toán sửa thực
    // đơn sau lần xác nhận thì cảnh báo về chưa xác nhận (AC-HEALTH-22). Thêm điều kiện lần đó đã gồm mọi dị
    // nguyên đang trùng: Y tế thêm thành phần gây dị ứng cho trẻ sau khi giáo viên xác nhận thì thực đơn không đổi, nhưng
    // giáo viên chưa thấy thành phần gây dị ứng mới. Chỉ xét lần gần nhất, để trạng thái luôn khớp lần xác nhận hiện ra
    private static bool IsAcknowledged(
        AllergyAcknowledgementRecord? acknowledgement, MenuDayAllergens menuDay, IReadOnlyList<string> matchedCodes)
        => acknowledgement is not null
            && acknowledgement.AcknowledgedAt > menuDay.UpdatedAt
            && matchedCodes.All(acknowledgement.AllergenCodes.Contains);

    private static AllergyAcknowledgementResponse ToResponse(AllergyAcknowledgementRecord acknowledgement)
        => new(acknowledgement.AllergenCodes, acknowledgement.TeacherFullName, acknowledgement.AcknowledgedAt);
}
