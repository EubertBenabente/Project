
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

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            modelBuilder.Entity<User>()
                .HasIndex(u => u.Email)
                .IsUnique();
        }
    }
}
