
using System.Net.Security;
using System.Security.Authentication;
using System.Text;

using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;

using Skwela.API.Data;
using Skwela.API.Services;

DotNetEnv.Env.Load();

QuestPDF.Settings.License =
    QuestPDF.Infrastructure.LicenseType.Community;

var builder = WebApplication.CreateBuilder(args);

// ==========================================
// CORS CONFIGURATION
// ==========================================

builder.Services.AddCors(options =>
{
    options.AddPolicy("ReactPolicy", policy =>
    {
        policy
            .WithOrigins(
                "http://localhost:5173",
                "http://localhost:5174",
                "http://127.0.0.1:5173",
                "http://127.0.0.1:5174",
                "https://mws79crr-5173.asse.devtunnels.ms"
            )
            .AllowAnyHeader()
            .AllowAnyMethod();
    });
});

// ==========================================
// DATA PROTECTION
// ==========================================

builder.Services.AddDataProtection()
    .SetApplicationName("Skwela");

// ==========================================
// CONTROLLERS
// ==========================================

builder.Services.AddControllers();

// ==========================================
// HTTP CLIENTS
// ==========================================

builder.Services.AddHttpClient();

// OpenRouter HTTP Client
builder.Services
    .AddHttpClient("OpenRouterStudy", client =>
    {
        client.BaseAddress = new Uri(
            "https://openrouter.ai/api/v1/"
        );

        client.Timeout = TimeSpan.FromMinutes(3);

        client.DefaultRequestHeaders.Add(
            "X-Title",
            "Skwela"
        );
    })
    .ConfigurePrimaryHttpMessageHandler(() =>
        new SocketsHttpHandler
        {
            SslOptions = new SslClientAuthenticationOptions
            {
                EnabledSslProtocols = SslProtocols.Tls12
            },

            PooledConnectionLifetime =
                TimeSpan.FromMinutes(2),

            ConnectTimeout =
                TimeSpan.FromSeconds(30)
        });

// Gemini Study HTTP Client
builder.Services.AddHttpClient("GeminiStudy", client =>
{
    client.Timeout = TimeSpan.FromMinutes(3);
});

// Gemini Schedule HTTP Client
builder.Services.AddHttpClient("GeminiSchedule", client =>
{
    client.Timeout = TimeSpan.FromMinutes(3);
});

// ==========================================
// SWAGGER
// ==========================================

builder.Services.AddEndpointsApiExplorer();

builder.Services.AddSwaggerGen(options =>
{
    options.AddSecurityDefinition("Bearer",
        new OpenApiSecurityScheme
        {
            Name = "Authorization",
            Type = SecuritySchemeType.Http,
            Scheme = "bearer",
            BearerFormat = "JWT",
            In = ParameterLocation.Header,
            Description = "Enter your JWT token."
        });

    options.AddSecurityRequirement(
        new OpenApiSecurityRequirement
        {
            {
                new OpenApiSecurityScheme
                {
                    Reference = new OpenApiReference
                    {
                        Type = ReferenceType.SecurityScheme,
                        Id = "Bearer"
                    }
                },
                Array.Empty<string>()
            }
        });
});

// ==========================================
// SQL SERVER DATABASE
// ==========================================

builder.Services.AddDbContext<SkwelaDbContext>(options =>
    options.UseSqlServer(
        builder.Configuration.GetConnectionString(
            "DefaultConnection"
        )
    )
);

// ==========================================
// JWT AUTHENTICATION
// ==========================================

var jwtKey = builder.Configuration["Jwt:Key"]
    ?? throw new InvalidOperationException(
        "JWT signing key is missing from configuration."
    );

builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme =
        JwtBearerDefaults.AuthenticationScheme;

    options.DefaultChallengeScheme =
        JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(options =>
{
    options.TokenValidationParameters =
        new TokenValidationParameters
        {
            ValidateIssuerSigningKey = true,

            IssuerSigningKey =
                new SymmetricSecurityKey(
                    Encoding.UTF8.GetBytes(jwtKey)
                ),

            ValidateIssuer = true,

            ValidIssuer =
                builder.Configuration["Jwt:Issuer"],

            ValidateAudience = true,

            ValidAudience =
                builder.Configuration["Jwt:Audience"],

            ValidateLifetime = true,

            ClockSkew = TimeSpan.Zero
        };
});

// ==========================================
// AUTHORIZATION
// ==========================================

builder.Services.AddAuthorization();

// ==========================================
// APPLICATION SERVICES
// ==========================================

builder.Services.AddScoped<GoogleTokenProtectionService>();
builder.Services.AddScoped<GoogleClassroomService>();
builder.Services.AddScoped<GeminiScheduleService>();
builder.Services.AddScoped<GeminiStudyService>();
builder.Services.AddScoped<IEmailService, EmailService>();

// ==========================================
// MEMORY CACHE
// ==========================================

builder.Services.AddMemoryCache();

// ==========================================
// BUILD APPLICATION
// ==========================================

var app = builder.Build();

// ==========================================
// SWAGGER
// ==========================================

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

// ==========================================
// MIDDLEWARE ORDER
// ==========================================

app.UseRouting();

// CORS must run before authentication
// so preflight OPTIONS requests are handled correctly.
app.UseCors("ReactPolicy");

app.UseAuthentication();

app.UseAuthorization();

// ==========================================
// API CONTROLLERS
// ==========================================

app.MapControllers();

// ==========================================
// TEST API
// ==========================================

app.MapGet("/api/test", () =>
{
    return Results.Ok(new
    {
        message =
            "Connected successfully to Skwela .NET Backend!"
    });
});

// ==========================================
// TEST DATABASE
// ==========================================

app.MapGet("/api/test-db", async (SkwelaDbContext db) =>
{
    bool connected =
        await db.Database.CanConnectAsync();

    return Results.Ok(new
    {
        success = connected,

        message = connected
            ? "Successfully connected to SkwelaDB!"
            : "Database connection failed."
    });
});

// ==========================================
// RUN APPLICATION
// ==========================================

app.Run();
