using Microsoft.EntityFrameworkCore;
using NhaTre.Application.DTOs.AllergyWarnings;
using NhaTre.Application.Interfaces;
using NhaTre.Domain.Constants;
using NhaTre.Domain.Entities;

namespace NhaTre.Infrastructure.Persistence.Repositories;

// FR-HEALTH-09: chỉ đọc thực đơn (bảng của Giang) và thành phần gây dị ứng của trẻ, chỉ ghi allergy_acknowledgements
public class AllergyWarningRepository : IAllergyWarningRepository
{
    private readonly AppDbContext _dbContext;

    public AllergyWarningRepository(AppDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    // MenuEntry không có navigation tới menu_entry_allergens nên nối bằng MenuEntryId; EF đọc các ngày và dị
    // nguyên của từng ngày trong một câu SQL
    public async Task<IReadOnlyList<MenuDayAllergens>> GetMenuDaysAsync(DateOnly weekStartDate)
    {
        var entries = await _dbContext.MenuEntries
            .AsNoTracking()
            .Where(e => e.WeeklyMenu.WeekStartDate == weekStartDate)
            .OrderBy(e => e.DayOfWeek)
            .Select(e => new
            {
                e.DayOfWeek,
                e.Description,
                e.UpdatedAt,
                AllergenIds = _dbContext.MenuEntryAllergens
                    .Where(ma => ma.MenuEntryId == e.Id)
                    .Select(ma => ma.AllergenId)
                    .ToList()
            })
            .ToListAsync();

        return entries
            .Select(e => new MenuDayAllergens(e.DayOfWeek, e.Description, e.UpdatedAt, ToCodes(e.AllergenIds)))
            .ToList();
    }

    // Phạm vi tính theo lớp hiện tại của trẻ, như FR-HEALTH-08
    public async Task<IReadOnlyList<ChildAllergenMatch>> GetChildrenInScopeWithAnyAllergenAsync(
        Guid teacherUserId, IReadOnlyCollection<string> allergenCodes)
    {
        var scope = _dbContext.ClassIdsInScope(teacherUserId);
        return await FindChildrenWithAnyAllergenAsync(
            _dbContext.Children.Where(c => scope.Contains(c.ClassId)), allergenCodes);
    }

    public async Task<IReadOnlyList<ChildAllergenMatch>> GetChildrenWithAnyAllergenAsync(IReadOnlyCollection<string> allergenCodes)
        => await FindChildrenWithAnyAllergenAsync(_dbContext.Children, allergenCodes);

    public async Task<IReadOnlyList<AllergyAcknowledgementRecord>> GetAcknowledgementsAsync(
        IReadOnlyCollection<Guid> childIds, DateOnly fromDate, DateOnly toDate)
    {
        if (childIds.Count == 0)
            return [];

        return await _dbContext.AllergyAcknowledgements
            .AsNoTracking()
            .Where(a => childIds.Contains(a.ChildId) && a.AckDate >= fromDate && a.AckDate <= toDate)
            .OrderBy(a => a.AcknowledgedAt)
            .ThenBy(a => a.Id)
            .Select(a => new AllergyAcknowledgementRecord(
                a.ChildId,
                a.AckDate,
                a.AllergenCodes,
                a.AcknowledgedByTeacher.User.FullName,
                a.AcknowledgedAt))
            .ToListAsync();
    }

    public async Task<bool> IsChildInScopeAsync(Guid childId, Guid teacherUserId)
    {
        var scope = _dbContext.ClassIdsInScope(teacherUserId);
        return await _dbContext.Children.AnyAsync(c => c.Id == childId && scope.Contains(c.ClassId));
    }

    public async Task<IReadOnlyList<string>> GetChildAllergenCodesAsync(Guid childId)
    {
        var ids = await _dbContext.ChildAllergens
            .AsNoTracking()
            .Where(ca => ca.ChildId == childId)
            .Select(ca => ca.AllergenId)
            .ToListAsync();

        return ToCodes(ids);
    }

    public async Task<Guid?> FindTeacherIdAsync(Guid teacherUserId)
        => await _dbContext.FindTeacherIdAsync(teacherUserId);

    public async Task<string?> FindUserFullNameAsync(Guid userId)
        => await _dbContext.Users
            .AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => u.FullName)
            .FirstOrDefaultAsync();

    public async Task AddAcknowledgementAsync(AllergyAcknowledgement acknowledgement)
    {
        _dbContext.AllergyAcknowledgements.Add(acknowledgement);
        await _dbContext.SaveChangesAsync();
    }

    // Chỉ đọc các dòng child_allergens có mã trong tập, nên mỗi trẻ chỉ mang các mã trùng với tập đó. Phạm vi
    // lọc bằng EXISTS trên children ngay trong cùng câu SQL. Xếp họ tên trong SQL như homeroom-children; trẻ trùng
    // họ tên xếp theo id để thứ tự không đổi giữa hai lần gọi. GroupBy giữ thứ tự xuất hiện đầu tiên của nhóm
    private async Task<IReadOnlyList<ChildAllergenMatch>> FindChildrenWithAnyAllergenAsync(
        IQueryable<Child> children, IReadOnlyCollection<string> allergenCodes)
    {
        var allergenIds = allergenCodes.Select(Allergens.ToId).ToList();

        var rows = await _dbContext.ChildAllergens
            .AsNoTracking()
            .Where(ca => allergenIds.Contains(ca.AllergenId) && children.Any(c => c.Id == ca.ChildId))
            .OrderBy(ca => ca.Child.FullName)
            .ThenBy(ca => ca.ChildId)
            .Select(ca => new { ca.ChildId, ca.Child.FullName, ca.AllergenId })
            .ToListAsync();

        return rows
            .GroupBy(r => new { r.ChildId, r.FullName })
            .Select(g => new ChildAllergenMatch(g.Key.ChildId, g.Key.FullName, ToCodes(g.Select(r => r.AllergenId))))
            .ToList();
    }

    // Id thành phần gây dị ứng là vị trí trong danh mục (Allergens), nên xếp theo id là xếp theo thứ tự danh mục
    private static IReadOnlyList<string> ToCodes(IEnumerable<short> allergenIds)
        => allergenIds.Order().Select(Allergens.FromId).ToList();
}
