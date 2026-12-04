
using System;
using System.ComponentModel.DataAnnotations;

namespace Skwela.API.Models
{
    public class User
    {
        public int Id { get; set; }

        [Required]
        [MaxLength(100)]
        public string FullName { get; set; } = string.Empty;

        [Required]
        [MaxLength(150)]
        public string Email { get; set; } = string.Empty;

        [Required]
        public string PasswordHash { get; set; } = string.Empty;

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        // Password Reset Link
        [MaxLength(64)]
        public string? PasswordResetTokenHash { get; set; }

        public DateTime? PasswordResetTokenExpiry { get; set; }

        // Password Reset Verification Code
        [MaxLength(64)]
        public string? PasswordResetCodeHash { get; set; }

        public DateTime? PasswordResetCodeExpiry { get; set; }

        public int PasswordResetCodeAttempts { get; set; } = 0;

        public DateTime? PasswordResetCodeLastSentAt { get; set; }
    }
}
