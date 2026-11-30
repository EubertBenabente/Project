
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Skwela.API.Data;
using Skwela.API.Models;
using System.Security.Claims;

namespace Skwela.API.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    public class GwaController : ControllerBase
    {
        private readonly SkwelaDbContext _context;

        public GwaController(SkwelaDbContext context)
        {
            _context = context;
        }

        private int GetUserId()
        {
            var userId = User.FindFirst(ClaimTypes.NameIdentifier)?.Value
                ?? User.FindFirst("sub")?.Value;

            return int.TryParse(userId, out int id) ? id : 0;
        }

        // GET: api/Gwa
        [HttpGet]
        public async Task<IActionResult> GetRecords()
        {
            int userId = GetUserId();

            if (userId == 0)
                return Unauthorized();

            var records = await _context.GwaRecords
                .Where(g => g.UserId == userId)
                .Include(g => g.Subjects)
                .OrderByDescending(g => g.CreatedAt)
                .ToListAsync();

            return Ok(records);
        }

        // GET: api/Gwa/5
        [HttpGet("{id}")]
        public async Task<IActionResult> GetRecord(int id)
        {
            int userId = GetUserId();

            if (userId == 0)
                return Unauthorized();

            var record = await _context.GwaRecords
                .Include(g => g.Subjects)
                .FirstOrDefaultAsync(g => g.Id == id && g.UserId == userId);

            if (record == null)
                return NotFound(new { message = "GWA record not found." });

            return Ok(record);
        }

        // POST: api/Gwa
        [HttpPost]
        public async Task<IActionResult> CreateRecord([FromBody] GwaRecord request)
        {
            int userId = GetUserId();

            if (userId == 0)
                return Unauthorized();

            if (string.IsNullOrWhiteSpace(request.Semester))
                return BadRequest(new { message = "Semester is required." });

            if (request.Subjects == null || !request.Subjects.Any())
                return BadRequest(new { message = "At least one subject is required." });

            if (request.Subjects.Any(s =>
                string.IsNullOrWhiteSpace(s.SubjectName) ||
                s.Units <= 0 ||
                s.Grade < 1 || s.Grade > 5))
            {
                return BadRequest(new { message = "Please check your subject names, units, and grades." });
            }

            decimal totalUnits = request.Subjects.Sum(s => s.Units);

            if (totalUnits <= 0)
                return BadRequest(new { message = "Total units must be greater than zero." });

            decimal calculatedGwa = Math.Round(
                request.Subjects.Sum(s => s.Grade * s.Units) / totalUnits,
                2);

            var record = new GwaRecord
            {
                UserId = userId,
                Semester = request.Semester.Trim(),
                GWA = calculatedGwa,
                CreatedAt = DateTime.UtcNow,
                Subjects = request.Subjects.Select(s => new GwaSubject
                {
                    SubjectName = s.SubjectName.Trim(),
                    Units = s.Units,
                    Grade = s.Grade
                }).ToList()
            };

            _context.GwaRecords.Add(record);
            await _context.SaveChangesAsync();

            return CreatedAtAction(
                nameof(GetRecord),
                new { id = record.Id },
                record);
        }

        // DELETE: api/Gwa/5
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteRecord(int id)
        {
            int userId = GetUserId();

            if (userId == 0)
                return Unauthorized();

            var record = await _context.GwaRecords
                .FirstOrDefaultAsync(g => g.Id == id && g.UserId == userId);

            if (record == null)
                return NotFound(new { message = "GWA record not found." });

            _context.GwaRecords.Remove(record);
            await _context.SaveChangesAsync();

            return Ok(new { message = "GWA record deleted successfully." });
        }
    }
}
