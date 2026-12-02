
using System.ComponentModel.DataAnnotations;

namespace Skwela.API.Models
{
    public class StudyReviewer
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public int UserId { get; set; }

        public int? StudyFileId { get; set; }

        [Required]
        [MaxLength(255)]
        public string Title { get; set; } = string.Empty;

        [Required]
        public string SectionsJson { get; set; } = "[]";

        public string? PdfFileName { get; set; }

        public string? PdfStoragePath { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
