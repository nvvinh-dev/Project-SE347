using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using NhaTre.Application.Interfaces;
using NhaTre.Infrastructure.Persistence;
using NhaTre.Infrastructure.Services;
using NhaTre.Application.Services;
using NhaTre.Infrastructure.Persistence.Repositories;
using NhaTre.API.Middleware;
using NhaTre.API.Services;
using NhaTre.API.Filters;
using Serilog;
using FluentValidation;
using NhaTre.Application.Validators.Auth;
using NhaTre.Application.DTOs.Auth;
using NhaTre.Application.Validators.Children;
using NhaTre.Application.DTOs.Children;
using NhaTre.Application.Validators.Tuition;
using NhaTre.Application.DTOs.Tuition;
using NhaTre.Application.Validators.MockBank;
using NhaTre.Application.DTOs.MockBank;
using NhaTre.Application.Validators.Users;
using NhaTre.Application.DTOs.Users;
using NhaTre.Application.Validators.Classes;
using NhaTre.Application.DTOs.Classes;
using NhaTre.Application.Validators.Teachers;
using NhaTre.Application.DTOs.Teachers;
using NhaTre.Application.Validators.Attendance;
using NhaTre.Application.DTOs.Attendance;
using NhaTre.Application.Validators.Pickup;
using NhaTre.Application.DTOs.Pickup;
using NhaTre.Application.Validators.Health;
using NhaTre.Application.DTOs.Health;
using NhaTre.Application.Validators.Incidents;
using NhaTre.Application.DTOs.Incidents;
using NhaTre.Application.Validators.Media;
using NhaTre.Application.DTOs.Media;
using NhaTre.Application.Validators.Notifications;
using NhaTre.Application.DTOs.Notifications;
using NhaTre.Application.Validators.Menu;
using NhaTre.Application.DTOs.Menu;
using NhaTre.Application.Validators.Complaints;
using NhaTre.Application.DTOs.Complaints;
using NhaTre.Application.Validators.AbsenceFollowUps;
using NhaTre.Application.DTOs.AbsenceFollowUps;
using NhaTre.Application.Validators.AllergyWarnings;
using NhaTre.Application.DTOs.AllergyWarnings;
using NhaTre.Application.Common;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.AspNetCore.RateLimiting;
using System.Threading.RateLimiting;
Log.Logger = new LoggerConfiguration()
    .MinimumLevel.Information()
    .MinimumLevel.Override("Microsoft.EntityFrameworkCore", Serilog.Events.LogEventLevel.Warning)
    .WriteTo.Console()
    .WriteTo.File(
        "Logs/log-.txt",
        rollingInterval: RollingInterval.Day,
        retainedFileCountLimit: 14) // giữ log 14 ngày gần nhất, tự xóa file cũ hơn
    .CreateLogger();
var builder = WebApplication.CreateBuilder(args);
builder.Host.UseSerilog();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("v1", new Microsoft.OpenApi.OpenApiInfo
    {
        Title = "Nhà Trẻ Management API",
        Version = "v1",
        Description = "API cho hệ thống quản lý nhà trẻ"
    });

    // Cho phép Swagger UI có ô nhập "Bearer <token>" để test các API cần đăng nhập
    options.AddSecurityDefinition("Bearer", new Microsoft.OpenApi.OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = Microsoft.OpenApi.SecuritySchemeType.Http,
        Scheme = "Bearer",
        BearerFormat = "JWT",
        In = Microsoft.OpenApi.ParameterLocation.Header,
        Description = "Nhập token JWT (không cần gõ chữ 'Bearer ' phía trước, Swagger tự thêm)"
    });

    // Áp scheme "Bearer" ở trên cho MỌI endpoint, để Swagger UI tự đính header
    // Authorization sau khi bấm nút Authorize. Thiếu phần này thì nút Authorize
    // vẫn hiện nhưng "Try it out" không gửi token — xem ghi chú ở D9.
    // Phải truyền `document` vào reference thì tên "Bearer" mới được phân giải khi
    // sinh swagger.json — đó cũng là lý do overload này nhận lambda chứ không nhận
    // thẳng một OpenApiSecurityRequirement. Thiếu tham số document thì security
    // serialize ra rỗng `[ { } ]` và Swagger UI vẫn không đính token.
    options.AddSecurityRequirement(document => new Microsoft.OpenApi.OpenApiSecurityRequirement
    {
        {
            new Microsoft.OpenApi.OpenApiSecuritySchemeReference("Bearer", document),
            new List<string>()   // scope rỗng: JWT của dự án không dùng OAuth scope
        }
    });
});
builder.Services.AddControllers();

// D38: [ApiController] mặc định tự trả ProblemDetails khi model binding thất bại
// (JSON sai kiểu, thiếu field bắt buộc) — tức là một khuôn response KHÁC ApiResponse<T>
// mà Frontend phải xử lý riêng. Ép nó về đúng khuôn chung.
builder.Services.Configure<ApiBehaviorOptions>(options =>
{
    options.InvalidModelStateResponseFactory = context =>
    {
        // CỐ Ý không trả thẳng ErrorMessage của ModelState ra ngoài: với lỗi parse JSON,
        // .NET nhét cả tên class DTO và vị trí byte vào đó (VD: "The JSON value could not
        // be converted to NhaTre.Application.DTOs.Auth.LoginRequest. Path: $.email...").
        // Lộ cấu trúc nội bộ cho client là vi phạm NFR-SEC-03 — chỉ trả tên trường.
        //
        // Body không đọc được (JSON hỏng, sai kiểu, rỗng) thì ngoài lỗi thật ở khóa "$..." .NET
        // còn thêm một lỗi mang tên tham số [FromBody] của action ("request"). Tên tham số là chi
        // tiết nội bộ, không phải trường client gửi, nên bỏ khóa đó.
        var bodyParameterNames = context.ActionDescriptor.Parameters
            .Where(parameter => parameter.BindingInfo?.BindingSource == BindingSource.Body)
            .Select(parameter => parameter.Name)
            .ToHashSet();

        var errors = context.ModelState
            .Where(entry => entry.Value is not null && entry.Value.Errors.Count > 0)
            .Where(entry => !bodyParameterNames.Contains(entry.Key))
            .Select(entry =>
            {
                // Lỗi sai kiểu có khóa theo tên trong JSON ("$.role"), còn lỗi thiếu trường của
                // record có khóa theo tên property C# ("Role"). Đổi từng đoạn về camelCase (JSON
                // mặc định của dự án) để cả hai cùng là tên client gửi
                var field = string.Join('.', entry.Key.TrimStart('$', '.').Split('.')
                    .Select(JsonNamingPolicy.CamelCase.ConvertName));
                return string.IsNullOrEmpty(field)
                    ? "Dữ liệu gửi lên không đọc được (sai định dạng hoặc vượt quá dung lượng cho phép)."
                    : $"Trường '{field}' bị thiếu hoặc sai kiểu dữ liệu.";
            })
            .Distinct()
            .ToList();

        return new BadRequestObjectResult(ApiResponse<object>.Fail(errors));
    };

    // Không tự bọc các lỗi client KHÔNG có body (404 sai route, 405 sai method,
    // 415 sai Content-Type) thành ProblemDetails — để UseStatusCodePages phía dưới
    // bọc chúng thành ApiResponse. Các lỗi ta tự trả kèm body (NotFound(ApiResponse...))
    // không bị ảnh hưởng.
    options.SuppressMapClientErrors = true;
});

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("DefaultConnection"))
        .UseSnakeCaseNamingConvention());

builder.Services.AddScoped<IPasswordHasher, PasswordHasherService>();
builder.Services.AddScoped<ITokenService, TokenService>();
builder.Services.AddScoped<IAuthRepository, AuthRepository>();
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<IValidator<LoginRequest>, LoginRequestValidator>();
builder.Services.AddScoped<IChildRepository, ChildRepository>();
builder.Services.AddScoped<IChildService, ChildService>();
builder.Services.AddScoped<IValidator<ChildProfileRequest>, ChildProfileRequestValidator>();
builder.Services.AddScoped<IChildGuardianRepository, ChildGuardianRepository>();
builder.Services.AddScoped<IChildGuardianService, ChildGuardianService>();
builder.Services.AddScoped<IValidator<LinkGuardianRequest>, LinkGuardianRequestValidator>();
builder.Services.AddScoped<INotificationRepository, NotificationRepository>();
builder.Services.AddScoped<INotificationService, NotificationService>();
builder.Services.AddScoped<IValidator<NotificationListQuery>, NotificationListQueryValidator>();
builder.Services.AddScoped<IValidator<SchoolClosureRequest>, SchoolClosureRequestValidator>();
builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<IRequestContext, HttpRequestContext>();
builder.Services.AddScoped<ISecurityEventRepository, SecurityEventRepository>();
builder.Services.AddScoped<ISecurityEventService, SecurityEventService>(); // D50
builder.Services.AddScoped<ITuitionRepository, TuitionRepository>();
builder.Services.AddScoped<ITuitionService, TuitionService>();
// D21 mục 1: tài khoản nhận học phí của trường, thiếu trường nào thì dừng lúc khởi động như Jwt:Key
var paymentAccount = builder.Configuration.GetSection("PaymentAccount").Get<PaymentAccountSettings>();
if (paymentAccount is null
    || new[] { paymentAccount.BankBin, paymentAccount.BankName, paymentAccount.AccountNumber, paymentAccount.AccountName }
        .Any(string.IsNullOrWhiteSpace))
    throw new InvalidOperationException("Thiếu cấu hình PaymentAccount (BankBin, BankName, AccountNumber, AccountName).");
builder.Services.AddSingleton(paymentAccount);
builder.Services.AddScoped<IValidator<TuitionFeeRequest>, TuitionFeeRequestValidator>();
builder.Services.AddScoped<IValidator<InvoiceRequest>, InvoiceRequestValidator>();
builder.Services.AddScoped<IValidator<BulkInvoiceRequest>, BulkInvoiceRequestValidator>();
builder.Services.AddScoped<IValidator<RecordPaymentRequest>, RecordPaymentRequestValidator>();
builder.Services.AddScoped<IValidator<BankTransactionNotification>, BankTransactionNotificationValidator>();
builder.Services.AddScoped<IValidator<MatchBankTransactionRequest>, MatchBankTransactionRequestValidator>();
builder.Services.AddScoped<IValidator<DismissBankTransactionRequest>, DismissBankTransactionRequestValidator>();
// D21 mục 2, D46: khóa ký webhook ngân hàng (FR-TUITION-08), thiếu hoặc ngắn hơn 32 byte thì dừng lúc khởi
// động như Jwt:Key. Bộ lọc BankWebhookSignatureFilter nhận khóa qua DI
var bankWebhookKey = builder.Configuration["BankWebhook:SecretKey"];
if (string.IsNullOrWhiteSpace(bankWebhookKey) || Encoding.UTF8.GetByteCount(bankWebhookKey) < 32)
    throw new InvalidOperationException("Thiếu cấu hình BankWebhook:SecretKey trong user-secrets (tối thiểu 32 byte).");
builder.Services.AddSingleton(new BankWebhookSettings(Encoding.UTF8.GetBytes(bankWebhookKey)));
// D57: Ngân hàng giả lập chỉ tồn tại khi chạy Development VÀ bật MockBank:Enabled. Thiếu một trong hai thì gỡ
// MockBankController khỏi danh sách controller: POST /api/mock-bank/transfers trả 404 như đường dẫn lạ (AC-SEC-04)
if (builder.Environment.IsDevelopment() && builder.Configuration.GetValue<bool>("MockBank:Enabled"))
{
    // Bật thì phải có địa chỉ webhook đầy đủ, thiếu thì dừng lúc khởi động như PaymentAccount
    if (!Uri.TryCreate(builder.Configuration["MockBank:WebhookUrl"], UriKind.Absolute, out var mockBankWebhookUrl)
        || (mockBankWebhookUrl.Scheme != Uri.UriSchemeHttp && mockBankWebhookUrl.Scheme != Uri.UriSchemeHttps))
        throw new InvalidOperationException("Bật MockBank:Enabled thì MockBank:WebhookUrl phải là địa chỉ http(s) đầy đủ của webhook ngân hàng.");
    builder.Services.AddSingleton(new MockBankSettings(mockBankWebhookUrl, Encoding.UTF8.GetBytes(bankWebhookKey)));
    builder.Services.AddHttpClient<IMockBankWebhookClient, MockBankWebhookClient>(client => client.Timeout = TimeSpan.FromSeconds(10));
    builder.Services.AddScoped<IMockBankService, MockBankService>();
    builder.Services.AddScoped<IValidator<MockBankTransferRequest>, MockBankTransferRequestValidator>();
}
else
{
    builder.Services.AddControllers().ConfigureApplicationPartManager(manager =>
        manager.FeatureProviders.Add(new MockBankControllerRemover()));
}
builder.Services.AddScoped<IUserRepository, UserRepository>();
builder.Services.AddScoped<IUserService, UserService>();
builder.Services.AddScoped<IValidator<CreateUserRequest>, CreateUserRequestValidator>();
builder.Services.AddScoped<IValidator<UpdateUserRequest>, UpdateUserRequestValidator>();
builder.Services.AddScoped<IValidator<ResetPasswordRequest>, ResetPasswordRequestValidator>();
builder.Services.AddScoped<IValidator<ChangeRoleRequest>, ChangeRoleRequestValidator>();
builder.Services.AddScoped<IClassRepository, ClassRepository>();
builder.Services.AddScoped<IClassService, ClassService>();
builder.Services.AddScoped<IValidator<SaveClassRequest>, SaveClassRequestValidator>();
builder.Services.AddScoped<IValidator<AssignClassRequest>, AssignClassRequestValidator>();
builder.Services.AddScoped<IValidator<BatchAssignClassRequest>, BatchAssignClassRequestValidator>();
builder.Services.AddScoped<IValidator<AssignHomeroomTeacherRequest>, AssignHomeroomTeacherRequestValidator>();
builder.Services.AddScoped<IValidator<AssignAssistantTeachersRequest>, AssignAssistantTeachersRequestValidator>();
builder.Services.AddScoped<ITeacherRepository, TeacherRepository>();
builder.Services.AddScoped<ITeacherService, TeacherService>();
builder.Services.AddScoped<IValidator<CreateTeacherRequest>, CreateTeacherRequestValidator>();
builder.Services.AddScoped<IAttendanceRepository, AttendanceRepository>();
builder.Services.AddScoped<IAttendanceService, AttendanceService>();
builder.Services.AddScoped<IValidator<CheckInRequest>, CheckInRequestValidator>();
builder.Services.AddScoped<IValidator<BatchCheckInRequest>, BatchCheckInRequestValidator>();
builder.Services.AddScoped<IPickupRepository, PickupRepository>();
builder.Services.AddScoped<IPickupService, PickupService>();
builder.Services.AddScoped<IValidator<CreatePickupRequest>, CreatePickupRequestValidator>();
builder.Services.AddScoped<IValidator<CreatePickupPersonRequest>, CreatePickupPersonRequestValidator>();
builder.Services.AddScoped<IValidator<PickupPersonRequest>, PickupPersonRequestValidator>();
builder.Services.AddScoped<IValidator<UploadedPhoto>, FacePhotoValidator>();
builder.Services.AddScoped<IHealthRepository, HealthRepository>();
builder.Services.AddScoped<IHealthService, HealthService>();
builder.Services.AddScoped<IValidator<QuickHealthStatusRequest>, QuickHealthStatusRequestValidator>();
builder.Services.AddScoped<IValidator<BatchQuickHealthStatusRequest>, BatchQuickHealthStatusRequestValidator>();
builder.Services.AddScoped<IValidator<GrowthMeasurementRequest>, GrowthMeasurementRequestValidator>();
builder.Services.AddScoped<IValidator<UpdateHealthNotesRequest>, UpdateHealthNotesRequestValidator>();
builder.Services.AddScoped<IValidator<UpdateChildAllergensRequest>, UpdateChildAllergensRequestValidator>();
builder.Services.AddScoped<IValidator<CreateAllergenRequest>, CreateAllergenRequestValidator>();
builder.Services.AddScoped<IDashboardRepository, DashboardRepository>();
builder.Services.AddScoped<IDashboardService, DashboardService>();
builder.Services.AddScoped<IIncidentRepository, IncidentRepository>();
builder.Services.AddScoped<IIncidentService, IncidentService>();
builder.Services.AddScoped<IValidator<CreateIncidentRequest>, CreateIncidentRequestValidator>();
builder.Services.AddScoped<IValidator<AttachIncidentPhotosRequest>, AttachIncidentPhotosRequestValidator>();
builder.Services.AddScoped<IMediaRepository, MediaRepository>();
builder.Services.AddScoped<IMediaService, MediaService>();
builder.Services.AddScoped<IValidator<ShareActivityPhotosRequest>, ShareActivityPhotosRequestValidator>();
builder.Services.AddScoped<IValidator<ActivityPhotoListQuery>, ActivityPhotoListQueryValidator>();
builder.Services.AddScoped<IMenuRepository, MenuRepository>();
builder.Services.AddScoped<IMenuService, MenuService>();
builder.Services.AddScoped<IValidator<CreateWeeklyMenuRequest>, CreateWeeklyMenuRequestValidator>();
builder.Services.AddScoped<IValidator<UpdateWeeklyMenuRequest>, UpdateWeeklyMenuRequestValidator>();
builder.Services.AddScoped<IComplaintRepository, ComplaintRepository>();
builder.Services.AddScoped<IComplaintService, ComplaintService>();
builder.Services.AddScoped<IValidator<CreateComplaintRequest>, CreateComplaintRequestValidator>();
builder.Services.AddScoped<IValidator<ComplaintListQuery>, ComplaintListQueryValidator>();
builder.Services.AddScoped<IValidator<HandleComplaintRequest>, HandleComplaintRequestValidator>();
builder.Services.AddScoped<IAbsenceFollowUpRepository, AbsenceFollowUpRepository>();
builder.Services.AddScoped<IAbsenceFollowUpService, AbsenceFollowUpService>();
builder.Services.AddScoped<IValidator<CreateAbsenceFollowUpRequest>, CreateAbsenceFollowUpRequestValidator>();
builder.Services.AddScoped<IAllergyWarningRepository, AllergyWarningRepository>();
builder.Services.AddScoped<IAllergyWarningService, AllergyWarningService>();
builder.Services.AddScoped<IValidator<CreateAllergyAcknowledgementRequest>, CreateAllergyAcknowledgementRequestValidator>();
builder.Services.AddHttpClient<IFileStorageService, SupabaseFileStorageService>(); // D22, D53: Supabase:Url và Supabase:ServiceKey đọc lúc gọi, không chặn khởi động
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
builder.Services.AddProblemDetails();
var jwtSection = builder.Configuration.GetSection("Jwt");
var jwtKey = jwtSection["Key"]
    ?? throw new InvalidOperationException("Thiếu cấu hình Jwt:Key trong user-secrets.");

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.MapInboundClaims = false; // giữ nguyên tên claim gốc ("sub", "role"), không đổi thành URI dài

        // D38: mặc định JWT middleware trả 401/403 với BODY RỖNG — Frontend đọc
        // res.data.message sẽ nổ. Ghi đè để 2 trường hợp này cũng theo ApiResponse<T>.
        options.Events = new JwtBearerEvents
        {
            OnChallenge = async context =>
            {
                context.HandleResponse(); // chặn hành vi mặc định (401 rỗng + header WWW-Authenticate)
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                context.Response.ContentType = "application/json";

                // Phân biệt token hết hạn với token thiếu/sai, để Frontend hiện đúng
                // thông báo cho giáo viên hết ca thay vì một lỗi chung chung.
                var message = context.AuthenticateFailure is SecurityTokenExpiredException
                    ? "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại."
                    : "Chưa đăng nhập hoặc token không hợp lệ.";

                await context.Response.WriteAsJsonAsync(ApiResponse<object>.Fail(message));
            },

            OnForbidden = async context =>
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                context.Response.ContentType = "application/json";
                await context.Response.WriteAsJsonAsync(
                    ApiResponse<object>.Fail("Bạn không có quyền thực hiện hành động này."));
            }
        };

        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwtSection["Issuer"],

            ValidateAudience = true,
            ValidAudience = jwtSection["Audience"],

            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey)),

            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromMinutes(1), // mặc định .NET là 5 phút — rút ngắn cho chặt hơn

            ValidAlgorithms = new[] { SecurityAlgorithms.HmacSha256 }, // chặn algorithm-confusion attack

            RoleClaimType = "role", // khớp đúng tên claim đã phát hành ở TokenService
            NameClaimType = System.IdentityModel.Tokens.Jwt.JwtRegisteredClaimNames.Sub,
        };
    });

builder.Services.AddAuthorization();

// D20: CORS chỉ mở cho đúng origin của frontend — KHÔNG dùng AllowAnyOrigin.
// Danh sách origin đọc từ cấu hình "Cors:AllowedOrigins", nên khi deploy chỉ cần
// thêm origin vào appsettings (hoặc biến môi trường), không phải sửa code.
const string FrontendCorsPolicy = "FrontendPolicy";
var allowedOrigins = builder.Configuration
    .GetSection("Cors:AllowedOrigins")
    .Get<string[]>()
    ?? throw new InvalidOperationException("Thiếu cấu hình Cors:AllowedOrigins trong appsettings.");

// D20: rate limit cho /api/auth/login — chặn dò mật khẩu bằng cách thử hàng loạt.
// Chỉ áp cho endpoint đăng nhập (gắn [EnableRateLimiting] ở AuthController), KHÔNG áp
// toàn hệ thống: giáo viên điểm danh cả lớp sẽ bắn nhiều request hợp lệ liên tiếp.
const string LoginRateLimitPolicy = "LoginPolicy";

// D54: webhook ngân hàng cũng gọi được khi chưa có JWT — chặn dội request để dò chữ ký hay làm đầy log.
// Gắn bằng [EnableRateLimiting] ở BankWebhooksController.
const string WebhookRateLimitPolicy = "WebhookPolicy";

builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

    options.AddPolicy(LoginRateLimitPolicy, httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            // Đếm riêng theo IP: 1 người nhập sai nhiều lần không làm khóa cả trường.
            partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 5,                  // 5 lần thử...
                Window = TimeSpan.FromMinutes(1), // ...trong mỗi 1 phút
                QueueLimit = 0                    // vượt ngưỡng là từ chối ngay, không xếp hàng
            }));

    options.AddPolicy(WebhookRateLimitPolicy, httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 60,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0
            }));

    // Giữ đúng khuôn ApiResponse<T> cho cả response 429 (D38). Message theo policy của endpoint: câu
    // "thử đăng nhập" chỉ đúng với LoginPolicy.
    options.OnRejected = async (context, cancellationToken) =>
    {
        var policyName = context.HttpContext.GetEndpoint()?.Metadata
            .GetMetadata<EnableRateLimitingAttribute>()?.PolicyName;
        var message = policyName == WebhookRateLimitPolicy
            ? "Gửi quá nhiều yêu cầu. Vui lòng đợi 1 phút rồi thử lại."
            : "Bạn đã thử đăng nhập quá nhiều lần. Vui lòng đợi 1 phút rồi thử lại.";

        context.HttpContext.Response.ContentType = "application/json";
        await context.HttpContext.Response.WriteAsJsonAsync(ApiResponse<object>.Fail(message), cancellationToken);
    };
});

builder.Services.AddCors(options =>
{
    options.AddPolicy(FrontendCorsPolicy, policy =>
        policy.WithOrigins(allowedOrigins)
              .AllowAnyHeader()    // gồm cả Authorization — frontend đính "Bearer <token>" ở mọi request
              .AllowAnyMethod());  // GET/POST/PUT/DELETE + preflight OPTIONS

    // Cố ý KHÔNG gọi AllowCredentials: dự án không dùng cookie, token đi trong
    // header Authorization (D20). Bật lên sẽ cấm luôn việc dùng wildcard sau này
    // mà không đem lại lợi ích gì.
});

var app = builder.Build();
app.UseMiddleware<SecurityHeadersMiddleware>(); // D55: đứng đầu pipeline để mọi response đều mang header, kể cả 307/429/500
app.UseExceptionHandler();

// D38: bọc nốt các response do framework sinh ra mà KHÔNG có body — 404 (route không
// tồn tại), 405 (sai HTTP method), 415 (sai Content-Type). Không đụng tới response đã
// có body sẵn (ApiResponse từ Controller, 401/403 ở JwtBearerEvents phía trên).
app.UseStatusCodePages(async statusCodeContext =>
{
    var response = statusCodeContext.HttpContext.Response;
    response.ContentType = "application/json";

    var message = response.StatusCode switch
    {
        StatusCodes.Status404NotFound => "Không tìm thấy đường dẫn yêu cầu.",
        StatusCodes.Status405MethodNotAllowed => "Phương thức HTTP không được hỗ trợ cho đường dẫn này.",
        StatusCodes.Status415UnsupportedMediaType => "Định dạng dữ liệu không được hỗ trợ (kiểm tra lại Content-Type của request).",
        _ => "Yêu cầu không hợp lệ."
    };

    await response.WriteAsJsonAsync(ApiResponse<object>.Fail(message));
});
// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI(options =>
    {
        options.SwaggerEndpoint("/swagger/v1/swagger.json", "Nhà Trẻ API v1");
    });
}

app.UseHttpsRedirection();
app.UseCors(FrontendCorsPolicy); // phải đứng TRƯỚC Authentication/Authorization để preflight OPTIONS không bị chặn bởi 401
app.UseRateLimiter();            // đứng trước Authentication: chặn sớm, không tốn công verify token cho request bị từ chối
app.UseAuthentication();
app.UseMiddleware<NhaTre.API.Middleware.ActiveUserMiddleware>();
app.UseAuthorization();
app.MapControllers();
using (var scope = app.Services.CreateScope())
{
    var dbContext = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();
    await NhaTre.Infrastructure.Persistence.DbInitializer.SeedAsync(dbContext, passwordHasher);
}
app.Run();

Log.CloseAndFlush();
