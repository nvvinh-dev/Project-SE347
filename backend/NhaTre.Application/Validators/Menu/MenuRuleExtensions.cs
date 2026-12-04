using FluentValidation;
using NhaTre.Application.Common;
using NhaTre.Application.DTOs.Menu;
using NhaTre.Domain.Constants;

namespace NhaTre.Application.Validators.Menu;

// Quy tắc dùng chung cho tạo và sửa thực đơn tuần, để hai validator không lệch nhau
internal static class MenuRuleExtensions
{
    private const int MaxDescriptionLength = 1000;

    // Nhà trường chỉ nấu ăn thứ Hai đến thứ Sáu (D39 mục 13); day_of_week vẫn theo ISO 8601, 1 = thứ Hai
    private const int MaxDays = 5;

    // Một ngày có tối đa chừng này thành phần gây dị ứng; danh mục có thể thêm mục "Khác" nên cần giới hạn riêng
    private const int MaxAllergensPerDay = 30;

    // Tuần bắt đầu từ thứ Hai, khớp ngày 1 của MenuEntryRequest.DayOfWeek
    public static IRuleBuilderOptions<T, DateOnly> WeekStartDate<T>(this IRuleBuilderInitial<T, DateOnly> rule)
        => rule.Cascade(CascadeMode.Stop)
            // DateOnly thiếu trong JSON nhận giá trị mặc định 01/01/0001, NotEmpty mới bắt được
            .NotEmpty().WithMessage("Ngày bắt đầu tuần không được để trống.")
            .Must(date => date.DayOfWeek == DayOfWeek.Monday)
            .WithMessage("Ngày bắt đầu tuần phải là thứ Hai.");

    // 1–5 ngày, chỉ thứ Hai đến thứ Sáu (D39 mục 13), mỗi ngày một lần. Báo lỗi theo tên ngày (hoặc số mục, đếm từ 1, khi số ngày sai) để Kế toán
    // biết sửa ô nào; không viết "ngày thứ 2" vì dễ đọc thành thứ Hai. Mô tả đo độ dài sau Trim vì
    // MenuService lưu bản đã trim
    public static IRuleBuilderOptionsConditions<T, IReadOnlyList<MenuEntryRequest>> MenuEntries<T>(
        this IRuleBuilderInitial<T, IReadOnlyList<MenuEntryRequest>> rule)
        => rule.Custom((entries, context) =>
        {
            if (entries is null || entries.Count == 0)
            {
                context.AddFailure("Thực đơn tuần phải có ít nhất một ngày.");
                return;
            }

            if (entries.Count > MaxDays)
            {
                context.AddFailure($"Thực đơn tuần có tối đa {MaxDays} ngày, từ thứ Hai đến thứ Sáu.");
                return;
            }

            var seenDays = new HashSet<int>();

            for (var i = 0; i < entries.Count; i++)
            {
                var entry = entries[i];
                var number = i + 1;

                if (entry is null)
                {
                    context.AddFailure($"Mục {number} của thực đơn không hợp lệ.");
                    continue;
                }

                string dayLabel;
                if (entry.DayOfWeek is < 1 or > MaxDays)
                {
                    context.AddFailure($"Mục {number} của thực đơn phải có ngày từ 1 (thứ Hai) đến 5 (thứ Sáu).");
                    dayLabel = $"ở mục {number}";
                }
                else
                {
                    dayLabel = DayNames.Of(entry.DayOfWeek);
                    if (!seenDays.Add(entry.DayOfWeek))
                        context.AddFailure($"Thực đơn {dayLabel} bị nhập hơn một lần.");
                }

                if (string.IsNullOrWhiteSpace(entry.Description))
                    context.AddFailure($"Thực đơn {dayLabel} không được để trống.");
                else if (entry.Description.Trim().Length > MaxDescriptionLength)
                    context.AddFailure($"Thực đơn {dayLabel} không được dài quá {MaxDescriptionLength} ký tự.");

                ValidateAllergenCodes(entry.AllergenCodes, dayLabel, context);
            }
        });

    // FR-MENU-03: mã phải đúng dạng mã danh mục và không lặp trong một ngày (D39 mục 19); mục "Khác" có thật
    // trong danh mục hay không thì MenuService đối chiếu database. Không chép mã sai vào câu báo lỗi vì đó
    // là chuỗi client tự gửi
    private static void ValidateAllergenCodes<T>(
        IReadOnlyList<string>? allergenCodes, string dayLabel, ValidationContext<T> context)
    {
        if (allergenCodes is null)
            return;

        if (allergenCodes.Any(code => !Allergens.IsWellFormed(code)))
            context.AddFailure($"Thành phần gây dị ứng của thực đơn {dayLabel} có mã không nằm trong danh mục.");

        var validCodes = allergenCodes.Where(Allergens.IsWellFormed).ToList();
        if (validCodes.Distinct().Count() != validCodes.Count)
            context.AddFailure($"Thành phần gây dị ứng của thực đơn {dayLabel} bị chọn hơn một lần.");

        if (allergenCodes.Count > MaxAllergensPerDay)
            context.AddFailure($"Thực đơn {dayLabel} có tối đa {MaxAllergensPerDay} thành phần gây dị ứng.");
    }
}
