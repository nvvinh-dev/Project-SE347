namespace NhaTre.Domain.Entities;

// FR-HEALTH-08: danh mục thành phần gây dị ứng (D39 mục 19): 10 mục cố định và các mục "Khác" thêm sau,
// id smallint như roles
public class Allergen
{
    public short Id { get; set; }
    public string Code { get; set; } = null!; // Allergens: mã cố định hoặc "Other" + id, duy nhất
    public string Name { get; set; } = null!;
    public short SortOrder { get; set; } // mục thêm sau có sort_order = id, xếp sau 10 mục cố định
}
