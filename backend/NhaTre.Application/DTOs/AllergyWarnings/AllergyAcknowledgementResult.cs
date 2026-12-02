namespace NhaTre.Application.DTOs.AllergyWarnings;

// Xác nhận thất bại theo hai kiểu khác status code (404 ngoài phạm vi, 409 trẻ không có cảnh báo hôm nay),
// nên Service trả kết quả kèm lý do để Controller chọn status code
public enum AllergyAcknowledgementOutcome
{
    Success,
    ChildNotFound,
    NoWarningToday
}

public record AllergyAcknowledgementResult(
    AllergyAcknowledgementOutcome Outcome,
    AllergyAcknowledgementResponse? Acknowledgement = null);
