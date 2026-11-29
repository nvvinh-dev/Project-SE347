using NhaTre.Application.DTOs.AllergyWarnings;

namespace NhaTre.Application.Interfaces;

public interface IAllergyWarningService
{
    Task<IReadOnlyList<HomeroomAllergyWarningResponse>> GetTodayForTeacherAsync(Guid teacherUserId);
    Task<AllergyAcknowledgementResult> AcknowledgeAsync(CreateAllergyAcknowledgementRequest request, Guid teacherUserId);
    Task<IReadOnlyList<AllergyWarningDayResponse>> GetWeekAsync(DateOnly weekStartDate);
}
