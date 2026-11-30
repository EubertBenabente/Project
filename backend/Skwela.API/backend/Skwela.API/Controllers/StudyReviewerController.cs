
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Skwela.API.Data;
using Skwela.API.Models;
using System.Security.Claims;
using System.Text.Json;

namespace Skwela.API.Controllers
{
    [Authorize]
    [Route("api/Study")]
    [ApiController]
    public class StudyReviewerController : ControllerBase
    {
        private readonly SkwelaDbContext _context;

        public StudyReviewerController(SkwelaDbContext context)
        {
            _context = context;
        }

        private int GetUserId()
        {
            var userId =
                User.FindFirstValue(ClaimTypes.NameIdentifier)
                ?? User.FindFirstValue("sub");

            if (!int.TryParse(userId, out var id))
            {
                throw new UnauthorizedAccessException();
            }

            return id;
        }

        // GET: api/Study/reviewers
        [HttpGet("reviewers")]
        public async Task<IActionResult> GetReviewers()
        {
            var userId = GetUserId();

            var reviewers = await _context.StudyReviewers
                .Where(r => r.UserId == userId)
                .OrderByDescending(r => r.CreatedAt)
                .Select(r => new
                {
                    id = r.Id,
                    title = r.Title,
                    sections = r.SectionsJson,
                    studyFileId = r.StudyFileId,
                    createdAt = r.CreatedAt
                })
                .ToListAsync();

            var result = reviewers.Select(r => new
            {
                r.id,
                r.title,
                sections = JsonSerializer.Deserialize<JsonElement>(
                    r.sections
                ),
                r.studyFileId,
                r.createdAt
            });

            return Ok(result);
        }

        // POST: api/Study/reviewers
        [HttpPost("reviewers")]
        public async Task<IActionResult> SaveReviewer(
            [FromBody] SaveReviewerRequest request)
        {
            var userId = GetUserId();

            if (string.IsNullOrWhiteSpace(request.Title))
            {
                return BadRequest(new
                {
                    message = "Reviewer title is required."
                });
            }

            if (request.Sections.ValueKind != JsonValueKind.Array)
            {
                return BadRequest(new
                {
                    message = "Reviewer sections must be an array."
                });
            }

            if (request.StudyFileId.HasValue)
            {
                var fileExists = await _context.StudyFiles.AnyAsync(
                    f => f.Id == request.StudyFileId.Value
                    && f.UserId == userId
                );

                if (!fileExists)
                {
                    return NotFound(new
                    {
                        message = "Study file not found."
                    });
                }
            }

            var reviewer = new StudyReviewer
            {
                UserId = userId,
                StudyFileId = request.StudyFileId,
                Title = request.Title.Trim(),
                SectionsJson = request.Sections.GetRawText(),
                CreatedAt = DateTime.UtcNow
            };

            _context.StudyReviewers.Add(reviewer);
            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Reviewer saved successfully.",
                id = reviewer.Id,
                title = reviewer.Title,
                sections = request.Sections,
                studyFileId = reviewer.StudyFileId,
                createdAt = reviewer.CreatedAt
            });
        }

        // DELETE: api/Study/reviewers/{id}
        [HttpDelete("reviewers/{id:int}")]
        public async Task<IActionResult> DeleteReviewer(int id)
        {
            var userId = GetUserId();

            var reviewer = await _context.StudyReviewers
                .FirstOrDefaultAsync(r =>
                    r.Id == id && r.UserId == userId
                );

            if (reviewer == null)
            {
                return NotFound(new
                {
                    message = "Reviewer not found."
                });
            }

            _context.StudyReviewers.Remove(reviewer);
            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Reviewer deleted successfully."
            });
        }
    }

    public class SaveReviewerRequest
    {
        public string Title { get; set; } = string.Empty;

        public int? StudyFileId { get; set; }

        public JsonElement Sections { get; set; }
    }
}
