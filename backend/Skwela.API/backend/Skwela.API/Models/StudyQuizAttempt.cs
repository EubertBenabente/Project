using System.ComponentModel.DataAnnotations;

namespace Skwela.API.Models
{
    public class StudyQuizAttempt
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public int UserId { get; set; }

        [Required]
        public int StudyQuizId { get; set; }

        public int Score { get; set; }

        public int TotalQuestions { get; set; }

        public string AnswersJson { get; set; } = "[]";

        public DateTime CompletedAt { get; set; } = DateTime.UtcNow;
    }
}