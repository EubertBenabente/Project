
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Skwela.API.Models
{
    public class GwaSubject
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public int GwaRecordId { get; set; }

        [Required]
        [MaxLength(150)]
        public string SubjectName { get; set; } = string.Empty;

        [Column(TypeName = "decimal(4,2)")]
        public decimal Units { get; set; }

        [Column(TypeName = "decimal(4,2)")]
        public decimal Grade { get; set; }

        public GwaRecord? GwaRecord { get; set; }
    }
}
