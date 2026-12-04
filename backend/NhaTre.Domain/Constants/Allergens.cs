namespace NhaTre.Domain.Constants;

/// Danh mục thành phần gây dị ứng (D39 mục 19). Mười mục đầu cố định, id 1–10 theo đúng thứ tự dưới đây,
/// khớp dữ liệu khởi tạo của bảng allergens. Y tế hoặc Kế toán thêm được mục "Khác"; mục thêm sau có id từ
/// 11 trở đi và mã là "Other" + id (ví dụ "Other11"), nên đổi mã ↔ id không cần đọc database.
/// Không có API sửa hay xóa mục. Frontend hiển thị tên tiếng Việt lưu trong bảng.
/// KHÔNG gõ chuỗi tay ở Service hay Controller — luôn dùng hằng số và hàm ở đây.
public static class Allergens
{
    public const string Milk = "Milk";             // Sữa bò và sản phẩm từ sữa
    public const string Egg = "Egg";               // Trứng
    public const string Peanut = "Peanut";         // Đậu phộng
    public const string TreeNut = "TreeNut";       // Hạt cây (điều, óc chó, hạnh nhân...)
    public const string Soy = "Soy";               // Đậu nành
    public const string Wheat = "Wheat";           // Lúa mì, gluten
    public const string Fish = "Fish";             // Cá
    public const string Crustacean = "Crustacean"; // Giáp xác (tôm, cua)
    public const string Mollusc = "Mollusc";       // Nhuyễn thể (mực, nghêu, sò)
    public const string Sesame = "Sesame";         // Mè

    private const string OtherPrefix = "Other";

    // Thứ tự trong danh sách là id trong bảng allergens trừ 1 và cũng là sort_order
    public static readonly IReadOnlyList<string> Fixed = new[]
    {
        Milk, Egg, Peanut, TreeNut, Soy, Wheat, Fish, Crustacean, Mollusc, Sesame,
    };

    // Id đầu tiên của mục thêm sau; cột id là identity bắt đầu từ giá trị này
    public const short FirstOtherId = 11;

    /// Mã có đúng dạng: một trong mười mã cố định, hoặc "Other" + id từ 11 tới giới hạn smallint.
    /// Chỉ kiểm hình dạng; mục "Other" có thật trong danh mục hay không thì Service đối chiếu database.
    public static bool IsWellFormed(string? code) => code is not null && TryToId(code, out _);

    public static short ToId(string code)
    {
        if (!TryToId(code, out var id))
        {
            throw new ArgumentOutOfRangeException(nameof(code), code, "Mã thành phần gây dị ứng không hợp lệ.");
        }

        return id;
    }

    public static string FromId(short id)
    {
        if (id >= 1 && id <= Fixed.Count)
        {
            return Fixed[id - 1];
        }

        if (id >= FirstOtherId)
        {
            return OtherPrefix + id;
        }

        throw new ArgumentOutOfRangeException(nameof(id), id, "Id thành phần gây dị ứng không hợp lệ.");
    }

    private static bool TryToId(string code, out short id)
    {
        var index = Array.IndexOf((string[])Fixed, code);
        if (index >= 0)
        {
            id = (short)(index + 1);
            return true;
        }

        // Chỉ nhận chữ số ASCII, không số 0 đứng đầu, để mỗi id có đúng một mã
        var digits = code.StartsWith(OtherPrefix, StringComparison.Ordinal) ? code[OtherPrefix.Length..] : "";
        if (digits.Length is > 0 and <= 5
            && digits[0] != '0'
            && digits.All(char.IsAsciiDigit)
            && int.Parse(digits) is var value
            && value >= FirstOtherId && value <= short.MaxValue)
        {
            id = (short)value;
            return true;
        }

        id = 0;
        return false;
    }
}
