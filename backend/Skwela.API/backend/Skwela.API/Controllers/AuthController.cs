
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Skwela.API.Data;
using Skwela.API.DTOs;
using Skwela.API.Models;
using Skwela.API.Services;
using System.ComponentModel.DataAnnotations;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;

namespace Skwela.API.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class AuthController : ControllerBase
    {
        private readonly SkwelaDbContext _context;
        private readonly IConfiguration _configuration;
        private readonly IEmailService _emailService;
        private readonly ILogger<AuthController> _logger;

        public AuthController(
            SkwelaDbContext context,
            IConfiguration configuration,
            IEmailService emailService,
            ILogger<AuthController> logger)
        {
            _context = context;
            _configuration = configuration;
            _emailService = emailService;
            _logger = logger;
        }

        // REGISTER
        [HttpPost("register")]
        public async Task<IActionResult> Register(RegisterRequest request)
        {
            if (!ModelState.IsValid)
                return BadRequest(ModelState);

            string email = request.Email.Trim().ToLowerInvariant();

            bool existingUser = await _context.Users
                .AnyAsync(u => u.Email == email);

            if (existingUser)
            {
                return BadRequest(new
                {
                    message = "Email is already registered."
                });
            }

            var user = new User
            {
                FullName = request.FullName.Trim(),
                Email = email,
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(
                    request.Password
                ),
                CreatedAt = DateTime.UtcNow
            };

            _context.Users.Add(user);
            await _context.SaveChangesAsync();

            return Ok(new
            {
                success = true,
                message = "Registration successful!",
                user = new
                {
                    user.Id,
                    user.FullName,
                    user.Email
                }
            });
        }

        // LOGIN
        [HttpPost("login")]
        public async Task<IActionResult> Login(LoginRequest request)
        {
            if (!ModelState.IsValid)
                return BadRequest(ModelState);

            string email = request.Email.Trim().ToLowerInvariant();

            var user = await _context.Users
                .FirstOrDefaultAsync(u => u.Email == email);

            if (user == null ||
                !BCrypt.Net.BCrypt.Verify(
                    request.Password,
                    user.PasswordHash))
            {
                return Unauthorized(new
                {
                    success = false,
                    message = "Invalid email or password."
                });
            }

            var claims = new[]
            {
                new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
                new Claim(ClaimTypes.Name, user.FullName),
                new Claim(ClaimTypes.Email, user.Email)
            };

            var key = new SymmetricSecurityKey(
                Encoding.UTF8.GetBytes(
                    _configuration["Jwt:Key"]!
                )
            );

            var credentials = new SigningCredentials(
                key,
                SecurityAlgorithms.HmacSha256
            );

            var token = new JwtSecurityToken(
                issuer: _configuration["Jwt:Issuer"],
                audience: _configuration["Jwt:Audience"],
                claims: claims,
                expires: DateTime.UtcNow.AddHours(2),
                signingCredentials: credentials
            );

            string jwtToken = new JwtSecurityTokenHandler()
                .WriteToken(token);

            return Ok(new
            {
                success = true,
                message = "Login successful!",
                token = jwtToken,
                user = new
                {
                    user.Id,
                    user.FullName,
                    user.Email
                }
            });
        }

        // REQUEST PASSWORD RESET CODE
        [HttpPost("forgot-password")]
        public async Task<IActionResult> ForgotPassword(
            ForgotPasswordRequest request)
        {
            if (!ModelState.IsValid)
                return BadRequest(ModelState);

            string email = request.Email.Trim().ToLowerInvariant();

            const string responseMessage =
                "If an account with that email exists, a verification code will be sent.";

            _logger.LogInformation(
                "Password reset requested."
            );

            var user = await _context.Users
                .FirstOrDefaultAsync(u => u.Email == email);

            if (user == null)
            {
                _logger.LogWarning(
                    "Password reset stopped because no matching account was found."
                );

                return Ok(new
                {
                    success = true,
                    message = responseMessage
                });
            }

            _logger.LogInformation(
                "Password reset account found. User ID: {UserId}",
                user.Id
            );

            // Prevent repeated requests within 60 seconds.
            if (user.PasswordResetCodeLastSentAt.HasValue &&
                user.PasswordResetCodeLastSentAt.Value >
                DateTime.UtcNow.AddSeconds(-60))
            {
                _logger.LogWarning(
                    "Password reset stopped by the 60-second resend cooldown. User ID: {UserId}",
                    user.Id
                );

                return Ok(new
                {
                    success = true,
                    message = responseMessage
                });
            }

            // Generate a cryptographically secure 6-digit code.
            string verificationCode = RandomNumberGenerator
                .GetInt32(0, 1_000_000)
                .ToString("D6");

            // Store only the SHA256 hash.
            string codeHash = Convert.ToHexString(
                SHA256.HashData(
                    Encoding.UTF8.GetBytes(verificationCode)
                )
            );

            user.PasswordResetCodeHash = codeHash;
            user.PasswordResetCodeExpiry =
                DateTime.UtcNow.AddMinutes(5);
            user.PasswordResetCodeAttempts = 0;
            user.PasswordResetCodeLastSentAt = DateTime.UtcNow;

            // Clear old reset-link credentials.
            user.PasswordResetTokenHash = null;
            user.PasswordResetTokenExpiry = null;

            await _context.SaveChangesAsync();

            _logger.LogInformation(
                "Verification code generated. Attempting Gmail SMTP delivery. User ID: {UserId}",
                user.Id
            );

            try
            {
                await _emailService.SendPasswordResetCodeEmailAsync(
                    user.Email,
                    user.FullName,
                    verificationCode
                );

                _logger.LogInformation(
                    "Password reset verification email sent successfully. User ID: {UserId}",
                    user.Id
                );
            }
            catch (Exception ex)
            {
                _logger.LogError(
                    ex,
                    "Gmail SMTP delivery failed. User ID: {UserId}",
                    user.Id
                );

                // Clear the verification code after delivery failure.
                user.PasswordResetCodeHash = null;
                user.PasswordResetCodeExpiry = null;
                user.PasswordResetCodeAttempts = 0;
                user.PasswordResetCodeLastSentAt = null;

                await _context.SaveChangesAsync();
            }

            return Ok(new
            {
                success = true,
                message = responseMessage
            });
        }

        // VERIFY PASSWORD RESET CODE
        [HttpPost("verify-reset-code")]
        public async Task<IActionResult> VerifyResetCode(
            VerifyResetCodeRequest request)
        {
            if (!ModelState.IsValid)
                return BadRequest(ModelState);

            string email = request.Email.Trim().ToLowerInvariant();

            var user = await _context.Users
                .FirstOrDefaultAsync(u => u.Email == email);

            if (user == null ||
                string.IsNullOrWhiteSpace(user.PasswordResetCodeHash) ||
                user.PasswordResetCodeExpiry == null ||
                user.PasswordResetCodeExpiry <= DateTime.UtcNow)
            {
                return BadRequest(new
                {
                    success = false,
                    message = "Invalid or expired verification code."
                });
            }

            if (user.PasswordResetCodeAttempts >= 5)
            {
                return BadRequest(new
                {
                    success = false,
                    message = "Too many incorrect attempts. Request a new code."
                });
            }

            user.PasswordResetCodeAttempts++;

            string submittedCodeHash = Convert.ToHexString(
                SHA256.HashData(
                    Encoding.UTF8.GetBytes(request.Code.Trim())
                )
            );

            byte[] storedHash = Convert.FromHexString(
                user.PasswordResetCodeHash
            );

            byte[] submittedHash = Convert.FromHexString(
                submittedCodeHash
            );

            bool validCode = CryptographicOperations.FixedTimeEquals(
                storedHash,
                submittedHash
            );

            if (!validCode)
            {
                if (user.PasswordResetCodeAttempts >= 5)
                {
                    user.PasswordResetCodeHash = null;
                    user.PasswordResetCodeExpiry = null;
                    user.PasswordResetCodeAttempts = 0;
                    user.PasswordResetCodeLastSentAt = null;
                }

                await _context.SaveChangesAsync();

                return BadRequest(new
                {
                    success = false,
                    message = "Incorrect verification code."
                });
            }

            // Keep the verified code temporarily.
            // The reset endpoint consumes it immediately.
            await _context.SaveChangesAsync();

            return Ok(new
            {
                success = true,
                message = "Verification code accepted."
            });
        }

        // RESET PASSWORD USING VERIFIED CODE
        [HttpPost("reset-password")]
        public async Task<IActionResult> ResetPassword(
            ResetPasswordRequest request)
        {
            if (!ModelState.IsValid)
                return BadRequest(ModelState);

            if (request.NewPassword.Length < 8)
            {
                return BadRequest(new
                {
                    success = false,
                    message = "Password must be at least 8 characters."
                });
            }

            string email = request.Email.Trim().ToLowerInvariant();

            var user = await _context.Users
                .FirstOrDefaultAsync(u => u.Email == email);

            if (user == null ||
                string.IsNullOrWhiteSpace(user.PasswordResetCodeHash) ||
                user.PasswordResetCodeExpiry == null ||
                user.PasswordResetCodeExpiry <= DateTime.UtcNow)
            {
                return BadRequest(new
                {
                    success = false,
                    message = "Verification code is invalid or expired."
                });
            }

            string submittedCodeHash = Convert.ToHexString(
                SHA256.HashData(
                    Encoding.UTF8.GetBytes(request.Code.Trim())
                )
            );

            byte[] storedHash = Convert.FromHexString(
                user.PasswordResetCodeHash
            );

            byte[] submittedHash = Convert.FromHexString(
                submittedCodeHash
            );

            if (!CryptographicOperations.FixedTimeEquals(
                storedHash,
                submittedHash))
            {
                return BadRequest(new
                {
                    success = false,
                    message = "Verification code is incorrect."
                });
            }

            // Update password using BCrypt.
            user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(
                request.NewPassword
            );

            // Invalidate all reset credentials.
            user.PasswordResetCodeHash = null;
            user.PasswordResetCodeExpiry = null;
            user.PasswordResetCodeAttempts = 0;
            user.PasswordResetCodeLastSentAt = null;

            user.PasswordResetTokenHash = null;
            user.PasswordResetTokenExpiry = null;

            await _context.SaveChangesAsync();

            return Ok(new
            {
                success = true,
                message = "Your password has been reset successfully."
            });
        }
    }

    // FORGOT PASSWORD REQUEST
    public class ForgotPasswordRequest
    {
        [Required]
        [EmailAddress]
        public string Email { get; set; } = string.Empty;
    }

    // VERIFY RESET CODE REQUEST
    public class VerifyResetCodeRequest
    {
        [Required]
        [EmailAddress]
        public string Email { get; set; } = string.Empty;

        [Required]
        [RegularExpression(@"^\d{6}$")]
        public string Code { get; set; } = string.Empty;
    }

    // RESET PASSWORD REQUEST
    public class ResetPasswordRequest
    {
        [Required]
        [EmailAddress]
        public string Email { get; set; } = string.Empty;

        [Required]
        [RegularExpression(@"^\d{6}$")]
        public string Code { get; set; } = string.Empty;

        [Required]
        [MinLength(8)]
        public string NewPassword { get; set; } = string.Empty;
    }
}
