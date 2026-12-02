
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using Skwela.API.Data;
using Skwela.API.Models;
using System.Security.Claims;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Skwela.API.Controllers
{
    [Authorize]
    [Route("api/Study")]
    [ApiController]
    public class StudyReviewerController : ControllerBase
    {
        private readonly SkwelaDbContext _context;
        private readonly IWebHostEnvironment _environment;

        public StudyReviewerController(
            SkwelaDbContext context,
            IWebHostEnvironment environment)
        {
            _context = context;
            _environment = environment;
        }

        private int GetUserId()
        {
            var userId =
                User.FindFirstValue(ClaimTypes.NameIdentifier)
                ?? User.FindFirstValue("sub");

            return int.TryParse(userId, out var id) ? id : 0;
        }

        private string GetStorageFolder(int userId)
        {
            return Path.Combine(
                _environment.ContentRootPath,
                "App_Data",
                "GeneratedReviewers",
                userId.ToString()
            );
        }

        private static string SanitizeFileName(string title)
        {
            var invalidCharacters = Path.GetInvalidFileNameChars();

            var safeName = new string(
                title.Select(character =>
                    invalidCharacters.Contains(character)
                        ? '_'
                        : character
                ).ToArray()
            );

            return string.IsNullOrWhiteSpace(safeName)
                ? "Study Reviewer"
                : safeName.Trim();
        }

        private static string FormatLabel(string value)
        {
            value = Regex.Replace(
                value,
                "([a-z0-9])([A-Z])",
                "$1 $2"
            );

            value = value.Replace("_", " ").Replace("-", " ");

            return System.Globalization.CultureInfo.InvariantCulture
                .TextInfo.ToTitleCase(value.Trim());
        }

        private static void RenderJson(
            IContainer container,
            JsonElement element,
            string? label = null,
            int depth = 0)
        {
            container.Column(column =>
            {
                column.Spacing(5);

                if (!string.IsNullOrWhiteSpace(label))
                {
                    column.Item()
                        .Text(label)
                        .FontSize(depth == 1 ? 12 : 10)
                        .Bold()
                        .FontColor("#1E293B");
                }

                switch (element.ValueKind)
                {
                    case JsonValueKind.Object:
                    {
                        foreach (var property in element.EnumerateObject())
                        {
                            column.Item().Element(child =>
                                RenderJson(
                                    child,
                                    property.Value,
                                    FormatLabel(property.Name),
                                    depth + 1
                                )
                            );
                        }

                        break;
                    }

                    case JsonValueKind.Array:
                    {
                        foreach (var item in element.EnumerateArray())
                        {
                            if (item.ValueKind == JsonValueKind.Object ||
                                item.ValueKind == JsonValueKind.Array)
                            {
                                column.Item()
                                    .PaddingLeft(8)
                                    .Element(child =>
                                        RenderJson(
                                            child,
                                            item,
                                            null,
                                            depth + 1
                                        )
                                    );
                            }
                            else
                            {
                                string value = GetJsonValue(item);

                                column.Item()
                                    .PaddingLeft(8)
                                    .Text($"• {value}")
                                    .FontSize(10)
                                    .FontColor("#334155");
                            }
                        }

                        break;
                    }

                    case JsonValueKind.String:
                    case JsonValueKind.Number:
                    case JsonValueKind.True:
                    case JsonValueKind.False:
                    {
                        column.Item()
                            .Text(GetJsonValue(element))
                            .FontSize(10)
                            .FontColor("#334155");

                        break;
                    }

                    case JsonValueKind.Null:
                        break;
                }
            });
        }

        private static string GetJsonValue(JsonElement element)
        {
            return element.ValueKind switch
            {
                JsonValueKind.String => element.GetString() ?? "",
                JsonValueKind.Number => element.ToString(),
                JsonValueKind.True => "Yes",
                JsonValueKind.False => "No",
                _ => ""
            };
        }

        private static void GenerateReviewerPdf(
            string title,
            JsonElement sections,
            string storagePath)
        {
            Document.Create(document =>
            {
                document.Page(page =>
                {
                    page.Size(PageSizes.A4);
                    page.Margin(40);

                    page.DefaultTextStyle(style =>
                        style.FontFamily("Lato")
                            .FontSize(10)
                            .FontColor("#334155")
                    );

                    page.Header().Column(header =>
                    {
                        header.Item()
                            .Text("SKWELA | STUDY REVIEWER")
                            .FontSize(9)
                            .Bold()
                            .FontColor("#64748B");

                        header.Item()
                            .PaddingTop(10)
                            .Text(title)
                            .FontSize(23)
                            .Bold()
                            .FontColor("#0F172A");

                        header.Item()
                            .PaddingTop(5)
                            .Text("Generated study material")
                            .FontSize(9)
                            .FontColor("#64748B");

                        header.Item()
                            .PaddingTop(12)
                            .LineHorizontal(1)
                            .LineColor("#CBD5E1");
                    });

                    page.Content()
                        .PaddingVertical(20)
                        .Column(content =>
                        {
                            content.Spacing(14);

                            int sectionNumber = 1;

                            foreach (var section in sections.EnumerateArray())
                            {
                                int currentNumber = sectionNumber++;

                                content.Item()
                                    .Border(1)
                                    .BorderColor("#E2E8F0")
                                    .Padding(12)
                                    .Column(sectionColumn =>
                                    {
                                        sectionColumn.Spacing(8);

                                        sectionColumn.Item()
                                            .Text($"SECTION {currentNumber}")
                                            .FontSize(9)
                                            .Bold()
                                            .FontColor("#64748B");

                                        sectionColumn.Item()
                                            .Element(container =>
                                                RenderJson(
                                                    container,
                                                    section
                                                )
                                            );
                                    });
                            }
                        });

                    page.Footer()
                        .AlignCenter()
                        .Text(text =>
                        {
                            text.Span("Skwela Study Reviewer  |  Page ")
                                .FontSize(8)
                                .FontColor("#94A3B8");

                            text.CurrentPageNumber()
                                .FontSize(8)
                                .FontColor("#94A3B8");
                        });
                });
            }).GeneratePdf(storagePath);
        }

        // GET: api/Study/reviewers
        [HttpGet("reviewers")]
        public async Task<IActionResult> GetReviewers()
        {
            int userId = GetUserId();

            if (userId == 0)
                return Unauthorized();

            var reviewers = await _context.StudyReviewers
                .Where(r => r.UserId == userId)
                .OrderByDescending(r => r.CreatedAt)
                .ToListAsync();

            var result = reviewers.Select(r => new
            {
                id = r.Id,
                title = r.Title,
                sections = JsonSerializer.Deserialize<JsonElement>(
                    r.SectionsJson
                ),
                studyFileId = r.StudyFileId,
                pdfFileName = r.PdfFileName,
                createdAt = r.CreatedAt
            });

            return Ok(result);
        }

        // POST: api/Study/reviewers
        [HttpPost("reviewers")]
        public async Task<IActionResult> SaveReviewer(
            [FromBody] SaveReviewerRequest request)
        {
            int userId = GetUserId();

            if (userId == 0)
                return Unauthorized();

            if (request == null ||
                string.IsNullOrWhiteSpace(request.Title))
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

            if (request.Sections.GetArrayLength() == 0)
            {
                return BadRequest(new
                {
                    message = "Reviewer must contain at least one section."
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

            string folder = GetStorageFolder(userId);

            Directory.CreateDirectory(folder);

            string safeTitle = SanitizeFileName(request.Title.Trim());
            string pdfFileName = $"{safeTitle}.pdf";

            string storedFileName = $"{Guid.NewGuid():N}.pdf";
            string storagePath = Path.Combine(
                folder,
                storedFileName
            );

            try
            {
                GenerateReviewerPdf(
                    request.Title.Trim(),
                    request.Sections,
                    storagePath
                );

                var reviewer = new StudyReviewer
                {
                    UserId = userId,
                    StudyFileId = request.StudyFileId,
                    Title = request.Title.Trim(),
                    SectionsJson = request.Sections.GetRawText(),
                    PdfFileName = pdfFileName,
                    PdfStoragePath = storagePath,
                    CreatedAt = DateTime.UtcNow
                };

                _context.StudyReviewers.Add(reviewer);

                await _context.SaveChangesAsync();

                return Ok(new
                {
                    message = "Reviewer PDF generated and saved successfully.",
                    id = reviewer.Id,
                    title = reviewer.Title,
                    sections = request.Sections,
                    studyFileId = reviewer.StudyFileId,
                    pdfFileName = reviewer.PdfFileName,
                    createdAt = reviewer.CreatedAt
                });
            }
            catch
            {
                if (System.IO.File.Exists(storagePath))
                {
                    System.IO.File.Delete(storagePath);
                }

                throw;
            }
        }

        // GET: api/Study/reviewers/5/download
        [HttpGet("reviewers/{id:int}/download")]
        public async Task<IActionResult> DownloadReviewer(int id)
        {
            int userId = GetUserId();

            if (userId == 0)
                return Unauthorized();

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

            if (string.IsNullOrWhiteSpace(reviewer.PdfStoragePath) ||
                !System.IO.File.Exists(reviewer.PdfStoragePath))
            {
                return NotFound(new
                {
                    message = "The generated PDF file could not be found. Please generate the reviewer again."
                });
            }

            return PhysicalFile(
                reviewer.PdfStoragePath,
                "application/pdf",
                reviewer.PdfFileName ?? "Study Reviewer.pdf"
            );
        }

        // DELETE: api/Study/reviewers/5
        [HttpDelete("reviewers/{id:int}")]
        public async Task<IActionResult> DeleteReviewer(int id)
        {
            int userId = GetUserId();

            if (userId == 0)
                return Unauthorized();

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

            if (!string.IsNullOrWhiteSpace(reviewer.PdfStoragePath) &&
                System.IO.File.Exists(reviewer.PdfStoragePath))
            {
                System.IO.File.Delete(reviewer.PdfStoragePath);
            }

            _context.StudyReviewers.Remove(reviewer);

            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Reviewer and generated PDF deleted successfully."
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
