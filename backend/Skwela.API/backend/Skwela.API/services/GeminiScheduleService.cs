
using Microsoft.AspNetCore.Http;
using System.Net.Http.Json;
using System.Text.Json;

namespace Skwela.API.Services
{
    public class GeminiScheduleService
    {
        private readonly IHttpClientFactory _httpClientFactory;
        private readonly IConfiguration _configuration;

        private const string Model = "gemini-3.8-flash";

        public GeminiScheduleService(
            IHttpClientFactory httpClientFactory,
            IConfiguration configuration)
        {
            _httpClientFactory = httpClientFactory;
            _configuration = configuration;
        }

        public async Task<string> ExtractScheduleAsync(
            IFormFile file,
            CancellationToken cancellationToken = default)
        {
            if (file == null || file.Length == 0)
                throw new ArgumentException("Please upload a schedule file.");

            if (file.Length > 10 * 1024 * 1024)
                throw new ArgumentException("File size must not exceed 10 MB.");

            string mimeType = file.ContentType.ToLowerInvariant();

            string[] allowedTypes =
            {
                "image/jpeg",
                "image/png",
                "image/webp",
                "application/pdf"
            };

            if (!allowedTypes.Contains(mimeType))
                throw new ArgumentException(
                    "Only JPG, PNG, WEBP, and PDF files are supported."
                );

            string? apiKey = _configuration["Gemini:ApiKey"];

            if (string.IsNullOrWhiteSpace(apiKey))
                throw new InvalidOperationException(
                    "Gemini API key is not configured."
                );

            await using var memoryStream = new MemoryStream();

            await file.CopyToAsync(
                memoryStream,
                cancellationToken
            );

            string base64File = Convert.ToBase64String(
                memoryStream.ToArray()
            );

            string prompt = """
                Analyze this uploaded class schedule.

                Extract every class schedule entry accurately.

                Identify:
                - Day of the week
                - Subject or course name
                - Start time
                - End time
                - Room
                - Instructor

                Rules:
                1. Extract only information visible in the file.
                2. Do not invent missing information.
                3. Use Monday, Tuesday, Wednesday, Thursday,
                   Friday, Saturday, or Sunday for days.
                4. Use 24-hour time format HH:mm.
                5. If information is missing or unreadable,
                   use an empty string.
                6. Include every visible schedule entry.
                7. Do not include explanations or Markdown.

                Return valid JSON using this structure:

                {
                  "schedules": [
                    {
                      "day": "Monday",
                      "subject": "Database Management",
                      "startTime": "08:00",
                      "endTime": "10:00",
                      "room": "Lab 1",
                      "instructor": "Instructor Name"
                    }
                  ]
                }
                """;

            var requestBody = new
            {
                contents = new[]
                {
                    new
                    {
                        parts = new object[]
                        {
                            new
                            {
                                text = prompt
                            },
                            new
                            {
                                inlineData = new
                                {
                                    mimeType,
                                    data = base64File
                                }
                            }
                        }
                    }
                },
                generationConfig = new
                {
                    temperature = 0.1,
                    responseMimeType = "application/json"
                }
            };

            var client = _httpClientFactory.CreateClient();

            HttpResponseMessage? response = null;

            for (int attempt = 0; attempt < 3; attempt++)
            {
                using var request = new HttpRequestMessage(
                    HttpMethod.Post,
                    $"https://generativelanguage.googleapis.com/v1beta/models/{Model}:generateContent"
                );

                request.Headers.Add("x-goog-api-key", apiKey);

                request.Content = JsonContent.Create(requestBody);

                response?.Dispose();

                response = await client.SendAsync(
                    request,
                    cancellationToken
                );

                if (
                    response.StatusCode !=
                    System.Net.HttpStatusCode.ServiceUnavailable ||
                    attempt == 2
                )
                {
                    break;
                }

                int delaySeconds = (int)Math.Pow(2, attempt + 1);

                await Task.Delay(
                    TimeSpan.FromSeconds(delaySeconds),
                    cancellationToken
                );
            }

            using var finalResponse = response ??
                throw new InvalidOperationException(
                    "Gemini did not return a response."
                );

            string responseContent =
                await finalResponse.Content.ReadAsStringAsync(
                    cancellationToken
                );

            if (!finalResponse.IsSuccessStatusCode)
            {
                throw new InvalidOperationException(
                    $"Gemini API error: {responseContent}"
                );
            }

            using var responseJson = JsonDocument.Parse(
                responseContent
            );

            var root = responseJson.RootElement;

            if (!root.TryGetProperty(
                "candidates", out var candidates) ||
                candidates.GetArrayLength() == 0)
            {
                throw new InvalidOperationException(
                    "Gemini did not return a schedule."
                );
            }

            var parts = candidates[0]
                .GetProperty("content")
                .GetProperty("parts");

            string extractedText = string.Join(
                "",
                parts.EnumerateArray()
                    .Where(p => p.TryGetProperty("text", out _))
                    .Select(p => p.GetProperty("text").GetString())
                    .Where(t => !string.IsNullOrWhiteSpace(t))
            );

            if (string.IsNullOrWhiteSpace(extractedText))
            {
                throw new InvalidOperationException(
                    "Gemini returned an empty response."
                );
            }

            using var extractedJson = JsonDocument.Parse(
                extractedText
            );

            if (!extractedJson.RootElement.TryGetProperty(
                "schedules", out _))
            {
                throw new InvalidOperationException(
                    "The extracted schedule has an invalid format."
                );
            }

            return extractedText;
        }
    }
}
