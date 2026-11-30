
using Microsoft.EntityFrameworkCore;
using Skwela.API.Models;

namespace Skwela.API.Data
{
    public class SkwelaDbContext : DbContext
    {
        public SkwelaDbContext(
            DbContextOptions<SkwelaDbContext> options)
            : base(options)
        {
        }

        public DbSet<User> Users { get; set; }
        public DbSet<GoogleClassroomConnection> GoogleClassroomConnections { get; set; }
        public DbSet<GwaRecord> GwaRecords { get; set; }
        public DbSet<GwaSubject> GwaSubjects { get; set; }

        public DbSet<StudyFile> StudyFiles { get; set; }
        public DbSet<StudyReviewer> StudyReviewers { get; set; }
        public DbSet<StudyQuiz> StudyQuizzes { get; set; }
        public DbSet<StudyQuizAttempt> StudyQuizAttempts { get; set; }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            modelBuilder.Entity<User>()
                .HasIndex(u => u.Email)
                .IsUnique();

            modelBuilder.Entity<GoogleClassroomConnection>()
                .HasOne<User>()
                .WithOne()
                .HasForeignKey<GoogleClassroomConnection>(g => g.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<GoogleClassroomConnection>()
                .HasIndex(g => g.UserId)
                .IsUnique();

            // GWA relationships
            modelBuilder.Entity<GwaRecord>()
                .HasOne<User>()
                .WithMany()
                .HasForeignKey(g => g.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<GwaRecord>()
                .HasMany(g => g.Subjects)
                .WithOne(s => s.GwaRecord)
                .HasForeignKey(s => s.GwaRecordId)
                .OnDelete(DeleteBehavior.Cascade);

            // Study file relationship
            modelBuilder.Entity<StudyFile>()
                .HasOne<User>()
                .WithMany()
                .HasForeignKey(s => s.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            // Study reviewer relationship
            modelBuilder.Entity<StudyReviewer>()
                .HasOne<User>()
                .WithMany()
                .HasForeignKey(s => s.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            // Study quiz relationship
            modelBuilder.Entity<StudyQuiz>()
                .HasOne<User>()
                .WithMany()
                .HasForeignKey(s => s.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            // Study quiz attempt relationships
            modelBuilder.Entity<StudyQuizAttempt>()
                .HasOne<User>()
                .WithMany()
                .HasForeignKey(s => s.UserId)
                .OnDelete(DeleteBehavior.NoAction);

            modelBuilder.Entity<StudyQuizAttempt>()
                .HasOne<StudyQuiz>()
                .WithMany()
                .HasForeignKey(s => s.StudyQuizId)
                .OnDelete(DeleteBehavior.Cascade);
        }
    }
}
