
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Skwela.API.Services;
using System.Text.Json;

namespace Skwela.API.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    public class ScheduleAIController : ControllerBase
    {
        private readonly GeminiScheduleService _geminiScheduleService;

        public ScheduleAIController(
            GeminiScheduleService geminiScheduleService)
        {
            _geminiScheduleService = geminiScheduleService;
        }

        [HttpPost("extract")]
        [Consumes("multipart/form-data")]
        public async Task<IActionResult> ExtractSchedule(
            IFormFile? file,
            CancellationToken cancellationToken)
        {
            try
            {
                if (file == null || file.Length == 0)
                {
                    return BadRequest(new
                    {
                        success = false,
                        message = "Please upload a schedule file."
                    });
                }

                string extractedSchedule =
                    await _geminiScheduleService.ExtractScheduleAsync(
                        file,
                        cancellationToken
                    );

                using JsonDocument document =
                    JsonDocument.Parse(extractedSchedule);

                JsonElement data =
                    document.RootElement.Clone();

                if (!data.TryGetProperty(
                    "schedules",
                    out JsonElement schedules) ||
                    schedules.ValueKind != JsonValueKind.Array ||
                    schedules.GetArrayLength() == 0)
                {
                    return BadRequest(new
                    {
                        success = false,
                        message = "No schedule entries were extracted."
                    });
                }

                return Ok(new
                {
                    success = true,
                    message = "Schedule extracted successfully.",
                    data
                });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new
                {
                    success = false,
                    message = ex.Message
                });
            }
            catch (Exception ex)
            {
                Console.WriteLine("SCHEDULE AI ERROR:");
                Console.WriteLine(ex);

                return StatusCode(500, new
                {
                    success = false,
                    message = "An unexpected error occurred while extracting the schedule.",
                    details = ex.Message
                });
            }
        }
    }
}
