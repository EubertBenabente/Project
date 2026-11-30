
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Skwela.API.Services;

namespace Skwela.API.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    public class StudyAIController : ControllerBase
    {
        private readonly GeminiStudyService _geminiStudyService;

        public StudyAIController(
            GeminiStudyService geminiStudyService)
        {
            _geminiStudyService = geminiStudyService;
        }

        // GENERATE QUIZ
        [HttpPost("quiz")]
        public async Task<IActionResult> GenerateQuiz(
            [FromBody] GenerateQuizRequest request,
            CancellationToken cancellationToken)
        {
            try
            {
                if (request == null ||
                    string.IsNullOrWhiteSpace(request.SourceText))
                {
                    return BadRequest(new
                    {
                        message = "Please provide study material."
                    });
                }

                string result =
                    await _geminiStudyService.GenerateQuizAsync(
                        request.SourceText,
                        request.Format,
                        request.Count,
                        request.Difficulty,
                        cancellationToken
                    );

                return Ok(new
                {
                    message = "Quiz generated successfully.",
                    data = System.Text.Json.JsonDocument.Parse(
                        result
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
                Console.WriteLine("STUDY QUIZ AI ERROR:");
                Console.WriteLine(ex.ToString());

                return StatusCode(500, new
                {
                    message = "An error occurred while generating the quiz.",
                    details = ex.Message
                });
            }
        }

        // GENERATE REVIEWER
        [HttpPost("reviewer")]
        public async Task<IActionResult> GenerateReviewer(
            [FromBody] GenerateReviewerRequest request,
            CancellationToken cancellationToken)
        {
            try
            {
                if (request == null ||
                    string.IsNullOrWhiteSpace(request.SourceText))
                {
                    return BadRequest(new
                    {
                        message = "Please provide study material."
                    });
                }

                string result =
                    await _geminiStudyService.GenerateReviewerAsync(
                        request.SourceText,
                        cancellationToken
                    );

                return Ok(new
                {
                    message = "Reviewer generated successfully.",
                    data = System.Text.Json.JsonDocument.Parse(
                        result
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
                Console.WriteLine("STUDY REVIEWER AI ERROR:");
                Console.WriteLine(ex.ToString());

                return StatusCode(500, new
                {
                    message = "An error occurred while generating the reviewer.",
                    details = ex.Message
                });
            }
        }
    }

    // QUIZ REQUEST
    public class GenerateQuizRequest
    {
        public string SourceText { get; set; } = string.Empty;

        public string Format { get; set; } = "MCQ";

        public int Count { get; set; } = 10;

        public string Difficulty { get; set; } = "Moderate";
    }

    // REVIEWER REQUEST
    public class GenerateReviewerRequest
    {
        public string SourceText { get; set; } = string.Empty;
    }
}
