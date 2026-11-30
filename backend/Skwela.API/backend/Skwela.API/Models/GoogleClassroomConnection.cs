
using System.ComponentModel.DataAnnotations;

namespace Skwela.API.Models
{
    public class GoogleClassroomConnection
    {
        public int Id { get; set; }

        public int UserId { get; set; }

        [MaxLength(255)]
        public string GoogleEmail { get; set; } = string.Empty;

        public string ProtectedAccessToken { get; set; } = string.Empty;

        public string ProtectedRefreshToken { get; set; } = string.Empty;

        public DateTime TokenExpiresAtUtc { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    }
}
