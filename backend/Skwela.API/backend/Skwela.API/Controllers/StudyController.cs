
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
    public class StudyController : ControllerBase
    {
        private readonly SkwelaDbContext _context;
        private readonly IWebHostEnvironment _environment;

        private const long MaxFileSize = 20 * 1024 * 1024;

        private static readonly string[] AllowedExtensions =
        {
            ".pdf",
            ".docx",
            ".txt"
        };

        public StudyController(
            SkwelaDbContext context,
            IWebHostEnvironment environment)
        {
            _context = context;
            _environment = environment;
        }

        private int GetUserId()
        {
            var userId = User.FindFirst(ClaimTypes.NameIdentifier)?.Value
                ?? User.FindFirst("sub")?.Value;

            return int.TryParse(userId, out int id) ? id : 0;
        }

        private string GetStorageFolder(int userId)
        {
            return Path.Combine(
                _environment.ContentRootPath,
                "App_Data",
                "StudyFiles",
                userId.ToString()
            );
        }

        // GET: api/Study/files
        [HttpGet("files")]
        public async Task<IActionResult> GetFiles()
        {
            int userId = GetUserId();

            if (userId == 0)
                return Unauthorized();

            var files = await _context.StudyFiles
                .Where(f => f.UserId == userId)
                .OrderByDescending(f => f.UploadedAt)
                .Select(f => new
                {
                    f.Id,
                    f.FileName,
                    f.ContentType,
                    f.FileSize,
                    f.UploadedAt
                })
                .ToListAsync();

            return Ok(files);
        }

        // POST: api/Study/upload
        [HttpPost("upload")]
        [Consumes("multipart/form-data")]
        [RequestSizeLimit(21 * 1024 * 1024)]
        public async Task<IActionResult> UploadFile(IFormFile file)
        {
            int userId = GetUserId();

            if (userId == 0)
                return Unauthorized();

            if (file == null || file.Length == 0)
            {
                return BadRequest(new
                {
                    message = "Please select a file."
                });
            }

            if (file.Length > MaxFileSize)
            {
                return BadRequest(new
                {
                    message = "File size must not exceed 20 MB."
                });
            }

            string extension = Path.GetExtension(file.FileName)
                .ToLowerInvariant();

            if (!AllowedExtensions.Contains(extension))
            {
                return BadRequest(new
                {
                    message = "Only PDF, DOCX, and TXT files are supported."
                });
            }

            string folder = GetStorageFolder(userId);

            Directory.CreateDirectory(folder);

            string storedFileName = $"{Guid.NewGuid()}{extension}";
            string storagePath = Path.Combine(folder, storedFileName);

            try
            {
                await using (var stream = new FileStream(
                    storagePath,
                    FileMode.CreateNew))
                {
                    await file.CopyToAsync(stream);
                }

                var studyFile = new StudyFile
                {
                    UserId = userId,
                    FileName = Path.GetFileName(file.FileName),
                    ContentType = file.ContentType,
                    FileSize = file.Length,
                    StoragePath = storagePath,
                    UploadedAt = DateTime.UtcNow
                };

                _context.StudyFiles.Add(studyFile);

                await _context.SaveChangesAsync();

                return Ok(new
                {
                    message = "File uploaded successfully.",
                    studyFile.Id,
                    studyFile.FileName,
                    studyFile.ContentType,
                    studyFile.FileSize,
                    studyFile.UploadedAt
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

        // GET: api/Study/files/5/download
        [HttpGet("files/{id}/download")]
        public async Task<IActionResult> DownloadFile(int id)
        {
            int userId = GetUserId();

            if (userId == 0)
                return Unauthorized();

            var studyFile = await _context.StudyFiles
                .FirstOrDefaultAsync(f =>
                    f.Id == id && f.UserId == userId);

            if (studyFile == null)
            {
                return NotFound(new
                {
                    message = "Study file not found."
                });
            }

            if (!System.IO.File.Exists(studyFile.StoragePath))
            {
                return NotFound(new
                {
                    message = "The physical study file could not be found."
                });
            }

            var fileStream = new FileStream(
                studyFile.StoragePath,
                FileMode.Open,
                FileAccess.Read,
                FileShare.Read
            );

            return File(
                fileStream,
                studyFile.ContentType,
                studyFile.FileName
            );
        }

        // DELETE: api/Study/files/5
        [HttpDelete("files/{id}")]
        public async Task<IActionResult> DeleteFile(int id)
        {
            int userId = GetUserId();

            if (userId == 0)
                return Unauthorized();

            var file = await _context.StudyFiles
                .FirstOrDefaultAsync(f =>
                    f.Id == id && f.UserId == userId);

            if (file == null)
            {
                return NotFound(new
                {
                    message = "Study file not found."
                });
            }

            if (System.IO.File.Exists(file.StoragePath))
            {
                System.IO.File.Delete(file.StoragePath);
            }

            _context.StudyFiles.Remove(file);

            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Study file deleted successfully."
            });
        }
    }
}
