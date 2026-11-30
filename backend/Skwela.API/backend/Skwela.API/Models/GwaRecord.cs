
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Skwela.API.Models
{
    public class GwaRecord
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public int UserId { get; set; }

        [Required]
        [MaxLength(50)]
        public string Semester { get; set; } = string.Empty;

        [Column(TypeName = "decimal(4,2)")]
        public decimal GWA { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        public ICollection<GwaSubject> Subjects { get; set; }
            = new List<GwaSubject>();
    }
}
