using System.ComponentModel.DataAnnotations;

namespace Skwela.API.Models
{
    public class StudyQuiz
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public int UserId { get; set; }

        public int? StudyFileId { get; set; }

        [Required]
        [MaxLength(255)]
        public string SourceName { get; set; } = string.Empty;

        [Required]
        [MaxLength(50)]
        public string Format { get; set; } = string.Empty;

        [Required]
        [MaxLength(50)]
        public string Difficulty { get; set; } = string.Empty;

        public int QuestionCount { get; set; }

        [Required]
        public string QuestionsJson { get; set; } = "[]";

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}