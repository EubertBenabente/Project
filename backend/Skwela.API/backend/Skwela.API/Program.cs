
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

// Register CORS
builder.Services.AddCors(options =>
{
    options.AddPolicy("ReactPolicy", policy =>
    {
        policy.WithOrigins(
            "http://localhost:5173",
            "http://localhost:5174",
            "https://mws79crr-5173.asse.devtunnels.ms"
        )
        .AllowAnyHeader()
        .AllowAnyMethod();
    });
});

// Register Data Protection
builder.Services.AddDataProtection()
    .SetApplicationName("Skwela");

// Register controllers
builder.Services.AddControllers();

// Register default HTTP client
builder.Services.AddHttpClient();

// Register shared OpenRouter HTTP client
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

// Register Gemini HTTP clients
builder.Services.AddHttpClient("GeminiStudy", client =>
{
    client.Timeout = TimeSpan.FromMinutes(3);
});

builder.Services.AddHttpClient("GeminiSchedule", client =>
{
    client.Timeout = TimeSpan.FromMinutes(3);
});

// Register Swagger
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

// Connect SQL Server
builder.Services.AddDbContext<SkwelaDbContext>(options =>
    options.UseSqlServer(
        builder.Configuration.GetConnectionString(
            "DefaultConnection"
        )
    )
);

// Configure JWT Authentication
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

// Register Authorization
builder.Services.AddAuthorization();

// Register application services
builder.Services.AddScoped<GoogleTokenProtectionService>();
builder.Services.AddScoped<GoogleClassroomService>();
builder.Services.AddScoped<GeminiScheduleService>();
builder.Services.AddScoped<GeminiStudyService>();
builder.Services.AddScoped<IEmailService, EmailService>();

// Register Memory Cache
builder.Services.AddMemoryCache();

var app = builder.Build();

// Enable Swagger
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

// Enable CORS
app.UseCors("ReactPolicy");

// Enable Authentication
app.UseAuthentication();
app.UseAuthorization();

// Register API controllers
app.MapControllers();

// Test API
app.MapGet("/api/test", () =>
{
    return Results.Ok(new
    {
        message =
            "Connected successfully to Skwela .NET Backend!"
    });
});

// Test Database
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

app.Run();
