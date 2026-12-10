using Microsoft.EntityFrameworkCore;
using Npgsql;
using NhaTre.Application.Interfaces;
using NhaTre.Domain.Constants;
using NhaTre.Domain.Entities;

namespace NhaTre.Infrastructure.Persistence.Repositories;

public class HealthRepository : IHealthRepository
{
    private readonly AppDbContext _dbContext;

    public HealthRepository(AppDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    // Phạm vi nằm ngay trong câu truy vấn: trẻ chưa xếp lớp (class_id null) hay lớp chưa có
    // giáo viên phụ trách đều không khớp. Chỉ đọc, không theo dõi: ghi sức khỏe không sửa hồ sơ trẻ
    public async Task<Child?> FindChildInHomeroomClassAsync(Guid childId, Guid teacherUserId)
    {
        var scope = _dbContext.ClassIdsInScope(teacherUserId);

        return await _dbContext.Children
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == childId
                && scope.Contains(c.ClassId));
    }

    // Cùng phạm vi lớp phụ trách như trên. Trùng họ tên thì sắp tiếp theo id để thứ tự không đổi
    // giữa các lần gọi
    public async Task<IReadOnlyList<Child>> GetChildrenInHomeroomClassesAsync(Guid teacherUserId)
    {
        var scope = _dbContext.ClassIdsInScope(teacherUserId);

        return await _dbContext.Children
            .AsNoTracking()
            .Where(c => scope.Contains(c.ClassId))
            .OrderBy(c => c.FullName)
            .ThenBy(c => c.Id)
            .ToListAsync();
    }

    // Lấy theo lớp hiện tại của trẻ, cùng cách xác định phạm vi với lúc tạo
    public async Task<QuickHealthStatus?> FindQuickHealthStatusInHomeroomClassAsync(Guid id, Guid teacherUserId)
    {
        var scope = _dbContext.ClassIdsInScope(teacherUserId);

        return await _dbContext.QuickHealthStatuses
            .AsNoTracking()
            .Include(q => q.Child)
            .FirstOrDefaultAsync(q => q.Id == id
                && scope.Contains(q.Child.ClassId));
    }

    public void AddQuickHealthStatus(QuickHealthStatus quickHealthStatus)
    {
        _dbContext.QuickHealthStatuses.Add(quickHealthStatus);
    }

    // Cùng phạm vi như FindChildInHomeroomClassAsync, gom cả lô vào một câu truy vấn
    public async Task<IReadOnlyList<Child>> FindChildrenInHomeroomClassAsync(
        IReadOnlyCollection<Guid> childIds, Guid teacherUserId)
    {
        var scope = _dbContext.ClassIdsInScope(teacherUserId);

        return await _dbContext.Children
            .AsNoTracking()
            .Where(c => childIds.Contains(c.Id)
                && scope.Contains(c.ClassId))
            .ToListAsync();
    }

    public void AddQuickHealthStatuses(IReadOnlyList<QuickHealthStatus> quickHealthStatuses)
    {
        _dbContext.QuickHealthStatuses.AddRange(quickHealthStatuses);
    }

    public async Task<bool> ChildExistsAsync(Guid childId)
    {
        return await _dbContext.Children.AnyAsync(c => c.Id == childId);
    }

    public async Task<Child?> FindChildAsync(Guid childId)
    {
        return await _dbContext.Children
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == childId);
    }

    // Có theo dõi: EF chỉ sinh UPDATE cho cột đã đổi, nên ghi lưu ý không đụng họ tên, ngày sinh hay lớp
    // của trẻ (UC-HEALTH-05 A2)
    public async Task<Child?> FindChildForUpdateAsync(Guid childId)
    {
        return await _dbContext.Children
            .FirstOrDefaultAsync(c => c.Id == childId);
    }

    // Không lọc theo lớp nên không cần Include(Class). Trùng họ tên thì sắp tiếp theo id như danh sách
    // lớp phụ trách
    public async Task<IReadOnlyList<Child>> GetAllChildrenAsync()
    {
        return await _dbContext.Children
            .AsNoTracking()
            .OrderBy(c => c.FullName)
            .ThenBy(c => c.Id)
            .ToListAsync();
    }

    // Mới nhất trước, như lịch sử gộp Y tế xem (D39 mục 9). Trùng thời điểm thì sắp tiếp theo id để
    // thứ tự không đổi giữa các lần gọi
    public async Task<IReadOnlyList<GrowthMeasurement>> GetGrowthMeasurementsOfChildAsync(Guid childId)
    {
        return await _dbContext.GrowthMeasurements
            .AsNoTracking()
            .Where(g => g.ChildId == childId)
            .OrderByDescending(g => g.MeasuredAt)
            .ThenBy(g => g.Id)
            .ToListAsync();
    }

    public async Task<GrowthMeasurement?> FindGrowthMeasurementAsync(Guid id)
    {
        return await _dbContext.GrowthMeasurements
            .AsNoTracking()
            .FirstOrDefaultAsync(g => g.Id == id);
    }

    public void AddGrowthMeasurement(GrowthMeasurement growthMeasurement)
    {
        _dbContext.GrowthMeasurements.Add(growthMeasurement);
    }

    // Lịch sử gộp đọc thẳng bảng incidents thay vì đi qua IncidentRepository: repository viết theo
    // từng tính năng (D35), và tính năng này của Y tế không lọc theo lớp phụ trách như phía giáo viên.
    // Ảnh nạp kèm chỉ để đếm; lịch sử không ký URL (D39 mục 9)
    public async Task<IReadOnlyList<Incident>> GetIncidentsOfChildAsync(Guid childId)
    {
        return await _dbContext.Incidents
            .AsNoTracking()
            .Include(i => i.IncidentPhotos)
            .Where(i => i.ChildId == childId)
            .ToListAsync();
    }

    public async Task<IReadOnlyList<QuickHealthStatus>> GetQuickHealthStatusesOfChildAsync(Guid childId)
    {
        return await _dbContext.QuickHealthStatuses
            .AsNoTracking()
            .Where(q => q.ChildId == childId)
            .ToListAsync();
    }

    // Liên kết phụ huynh–trẻ nằm ngay trong câu truy vấn, như phạm vi lớp phụ trách ở phía giáo viên.
    // Không kèm Class: phụ huynh xem con mình không phụ thuộc lớp (D39 mục 10)
    public async Task<Child?> FindChildOfGuardianAsync(Guid childId, Guid parentUserId)
    {
        return await _dbContext.Children
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == childId
                && c.ChildGuardians.Any(cg => cg.GuardianUserId == parentUserId));
    }

    // Hai truy vấn dưới vẫn lọc liên kết dù Service đã tìm trẻ trong phạm vi trước, để liên kết bị gỡ
    // giữa hai lần đọc thì không trả dữ liệu. Trùng thời điểm thì sắp tiếp theo id để thứ tự không đổi
    // giữa các lần gọi
    public async Task<IReadOnlyList<QuickHealthStatus>> GetQuickHealthStatusesOfChildForGuardianAsync(
        Guid childId, Guid parentUserId)
    {
        return await _dbContext.QuickHealthStatuses
            .AsNoTracking()
            .Where(q => q.ChildId == childId
                && q.Child.ChildGuardians.Any(cg => cg.GuardianUserId == parentUserId))
            .OrderByDescending(q => q.RecordedAt)
            .ThenBy(q => q.Id)
            .ToListAsync();
    }

    public async Task<IReadOnlyList<GrowthMeasurement>> GetGrowthMeasurementsOfChildForGuardianAsync(
        Guid childId, Guid parentUserId)
    {
        return await _dbContext.GrowthMeasurements
            .AsNoTracking()
            .Where(g => g.ChildId == childId
                && g.Child.ChildGuardians.Any(cg => cg.GuardianUserId == parentUserId))
            .OrderByDescending(g => g.MeasuredAt)
            .ThenBy(g => g.Id)
            .ToListAsync();
    }

    // Danh mục có id cố định, không có API tạo, sửa hay xóa (D39 mục 19)
    public async Task<IReadOnlyList<Allergen>> GetAllergensAsync()
    {
        return await _dbContext.Allergens
            .AsNoTracking()
            .OrderBy(a => a.SortOrder)
            .ThenBy(a => a.Id)
            .ToListAsync();
    }

    // Mục "Khác" không bao giờ bị xóa nên mã đã có lúc kiểm thì vẫn còn lúc ghi
    public async Task<bool> AllergenCodesExistAsync(IReadOnlyCollection<string> allergenCodes)
    {
        var ids = allergenCodes.Select(Allergens.ToId).Distinct().ToList();
        if (ids.Count == 0)
            return true;

        var found = await _dbContext.Allergens.CountAsync(a => ids.Contains(a.Id));
        return found == ids.Count;
    }

    // lower() của PostgreSQL theo ctype en_US.UTF-8 nên hạ được cả chữ có dấu ("ĐẬU" → "đậu"), khớp với
    // unique index trên lower(name). Vế tham số hạ ở .NET (EF tính sẵn biểu thức không phụ thuộc bảng) nên dùng
    // ToLowerInvariant để kết quả không đổi theo culture của server
    public async Task<Allergen?> FindAllergenByNameAsync(string name)
    {
        var lowered = name.ToLowerInvariant();
        return await _dbContext.Allergens
            .AsNoTracking()
            .FirstOrDefaultAsync(a => a.Name.ToLower() == lowered);
    }

    public async Task<Allergen?> AddAllergenAsync(string name)
    {
        // Xin trước id từ identity của cột để ghi mã "Other" + id ngay trong lần thêm, không phải thêm rồi sửa
        var nextId = await _dbContext.Database
            .SqlQuery<long>($"SELECT nextval(pg_get_serial_sequence('allergens', 'id')) AS \"Value\"")
            .SingleAsync();
        var id = checked((short)nextId);

        var allergen = new Allergen { Id = id, Code = Allergens.FromId(id), Name = name, SortOrder = id };
        _dbContext.Allergens.Add(allergen);

        try
        {
            await _dbContext.SaveChangesAsync();
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Hai người cùng thêm một tên: unique index trên lower(name) chặn người sau
            _dbContext.Entry(allergen).State = EntityState.Detached;
            return null;
        }

        return allergen;
    }

    // Y tế: trẻ toàn trường (D43 mục 2), nên chỉ trẻ không tồn tại mới ra null
    public async Task<IReadOnlyList<Allergen>?> FindAllergensOfChildAsync(Guid childId)
        => await FindAllergensAsync(_dbContext.Children.Where(c => c.Id == childId));

    // Giáo viên: cùng phạm vi lớp phụ trách như FindChildInHomeroomClassAsync (D40 mục 2)
    public async Task<IReadOnlyList<Allergen>?> FindAllergensOfChildInHomeroomClassAsync(
        Guid childId, Guid teacherUserId)
    {
        var scope = _dbContext.ClassIdsInScope(teacherUserId);

        return await FindAllergensAsync(_dbContext.Children
            .Where(c => c.Id == childId && scope.Contains(c.ClassId)));
    }

    // Phụ huynh: cùng phạm vi child_guardians như FindChildOfGuardianAsync, không phụ thuộc lớp (D39 mục 10)
    public async Task<IReadOnlyList<Allergen>?> FindAllergensOfChildOfGuardianAsync(Guid childId, Guid parentUserId)
        => await FindAllergensAsync(_dbContext.Children
            .Where(c => c.Id == childId
                && c.ChildGuardians.Any(cg => cg.GuardianUserId == parentUserId)));

    public async Task<IReadOnlyList<Allergen>?> ReplaceAllergensOfChildAsync(
        Guid childId, IReadOnlyCollection<string> allergenCodes)
    {
        await using var transaction = await _dbContext.Database.BeginTransactionAsync();

        // Khóa dòng trẻ để hai lần ghi thành phần gây dị ứng cho cùng một trẻ chạy lần lượt. Không khóa thì hai request
        // cùng thêm một mã đều thấy mã đó chưa có, request sau vấp khóa chính (child_id, allergen_id) và trả
        // 500. EF Core không có toán tử FOR UPDATE nên viết SQL; giá trị truyền dạng tham số, không ghép chuỗi
        var lockedIds = await _dbContext.Database
            .SqlQuery<Guid>($"SELECT id AS \"Value\" FROM children WHERE id = {childId} FOR UPDATE")
            .ToListAsync();

        if (lockedIds.Count == 0)
            return null;

        var newIds = allergenCodes.Select(Allergens.ToId).ToHashSet();
        var currentIds = await _dbContext.ChildAllergens
            .Where(ca => ca.ChildId == childId)
            .Select(ca => ca.AllergenId)
            .ToListAsync();

        // Chỉ xóa mã bị bỏ và thêm mã mới chọn; mã giữ nguyên thì dòng giữ nguyên. Bảng nối không lưu lịch sử,
        // dòng bị bỏ thì xóa như class_teachers (D39 mục 19)
        var removedIds = currentIds.Where(id => !newIds.Contains(id)).ToList();
        if (removedIds.Count > 0)
        {
            await _dbContext.ChildAllergens
                .Where(ca => ca.ChildId == childId && removedIds.Contains(ca.AllergenId))
                .ExecuteDeleteAsync();
        }

        _dbContext.ChildAllergens.AddRange(newIds
            .Where(id => !currentIds.Contains(id))
            .Select(id => new ChildAllergen { ChildId = childId, AllergenId = id }));
        await _dbContext.SaveChangesAsync();

        // Đọc lại trước khi commit để trả đúng danh sách vừa ghi
        var allergens = await FindAllergensOfChildAsync(childId);
        await transaction.CommitAsync();
        return allergens;
    }

    // Trẻ đã lọc phạm vi kèm thành phần gây dị ứng của trẻ trong cùng một câu truy vấn, nên không có lúc kiểm phạm vi xong
    // thì liên kết hay lớp bị gỡ mà vẫn trả dữ liệu. Không có dòng trẻ nào thì null, phân biệt với trẻ trong phạm
    // vi chưa có thành phần gây dị ứng (danh sách rỗng). Entity Child không có navigation tới child_allergens nên nối bằng ChildId
    private async Task<IReadOnlyList<Allergen>?> FindAllergensAsync(IQueryable<Child> children)
    {
        var child = await children
            .AsNoTracking()
            .Select(c => new
            {
                Allergens = _dbContext.ChildAllergens
                    .Where(ca => ca.ChildId == c.Id)
                    .OrderBy(ca => ca.Allergen.SortOrder)
                    .Select(ca => ca.Allergen)
                    .ToList()
            })
            .FirstOrDefaultAsync();

        return child?.Allergens;
    }

    public async Task SaveChangesAsync()
    {
        await _dbContext.SaveChangesAsync();
    }

    public async Task<Guid?> FindTeacherIdAsync(Guid teacherUserId)
        => await _dbContext.FindTeacherIdAsync(teacherUserId);
}
