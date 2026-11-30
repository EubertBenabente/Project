using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Skwela.API.Services;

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
            IFormFile file,
            CancellationToken cancellationToken)
        {
            try
            {
                if (file == null || file.Length == 0)
                {
                    return BadRequest(new
                    {
                        message = "Please upload a schedule file."
                    });
                }

                string extractedSchedule =
                    await _geminiScheduleService.ExtractScheduleAsync(
                        file,
                        cancellationToken
                    );

                return Ok(new
                {
                    message = "Schedule extracted successfully.",
                    data = System.Text.Json.JsonDocument.Parse(
                        extractedSchedule
                    ).RootElement
                });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new
                {
                    message = ex.Message
                });
            }
                    catch (Exception ex)
            {
                Console.WriteLine("SCHEDULE AI ERROR:");
                Console.WriteLine(ex.ToString());

                return StatusCode(500, new
                {
                    message = "An unexpected error occurred while extracting the schedule.",
                    details = ex.Message
                });
            }
        }
    }
}