
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Skwela.API.Services
{
    public class GeminiStudyService
    {
        private readonly IHttpClientFactory _httpClientFactory;
        private readonly IConfiguration _configuration;

        private const string Model = "gemini-3.8-flash";
        private const int MaxAttempts = 3;

        public GeminiStudyService(
            IHttpClientFactory httpClientFactory,
            IConfiguration configuration)
        {
            _httpClientFactory = httpClientFactory;
            _configuration = configuration;
        }

        // GENERATE QUIZ
        public async Task<string> GenerateQuizAsync(
            string sourceText,
            string format,
            int count,
            string difficulty,
            CancellationToken cancellationToken = default)
        {
            ValidateInput(sourceText);

            if (count < 1 || count > 20)
                throw new ArgumentException(
                    "Question count must be between 1 and 20.");

            if (!new[] { "MCQ", "True / False", "Mixed" }
                .Contains(format))
                throw new ArgumentException("Invalid quiz format.");

            if (!new[] { "Easy", "Moderate", "Challenging" }
                .Contains(difficulty))
                throw new ArgumentException("Invalid difficulty.");

            string prompt = $$"""
                Create a study quiz based only on the source material.

                SETTINGS:
                - Format: {{format}}
                - Number of questions: {{count}}
                - Difficulty: {{difficulty}}

                RULES:
                1. Test understanding of the source material.
                2. Do not invent facts.
                3. Avoid duplicate questions.
                4. MCQ questions must have exactly four options.
                5. True / False questions must have exactly two options: True and False.
                6. Every correct answer must match one of the options.
                7. Include a short explanation for every answer.
                8. For Mixed format, include both MCQ and True / False questions.
                9. Return exactly the requested number of questions.
                10. Return valid JSON only. No Markdown.

                JSON STRUCTURE:
                {
                  "title": "Study Quiz",
                  "questions": [
                    {
                      "type": "MCQ",
                      "prompt": "Question text",
                      "options": ["Option A", "Option B", "Option C", "Option D"],
                      "answer": "Option A",
                      "explanation": "Explanation based on the source."
                    }
                  ]
                }

                SOURCE MATERIAL:
                {{sourceText}}
                """;

            return await SendToGeminiAsync(
                prompt,
                0.3,
                cancellationToken);
        }

        // GENERATE REVIEWER
        public async Task<string> GenerateReviewerAsync(
            string sourceText,
            CancellationToken cancellationToken = default)
        {
            ValidateInput(sourceText);

            string prompt = $$"""
                Create a complete and organized study reviewer
                based only on the source material.

                Include these sections when relevant:

                1. Title
                2. Overview
                3. Key Concepts
                4. Important Definitions
                5. Main Topics and Explanations
                6. Important Facts to Remember
                7. Summary

                RULES:
                - Use clear and student-friendly language.
                - Explain important concepts accurately.
                - Organize related information under headings.
                - Use bullet points for important details.
                - Preserve important names, terms, dates, and facts.
                - Do not invent information.
                - Do not repeat the same information unnecessarily.
                - Return valid JSON only. No Markdown outside JSON.

                JSON STRUCTURE:
                {
                  "title": "Study Reviewer",
                  "sections": [
                    {
                      "heading": "Overview",
                      "content": "Explanation of the topic."
                    },
                    {
                      "heading": "Key Concepts",
                      "content": "Important concepts and definitions."
                    }
                  ]
                }

                SOURCE MATERIAL:
                {{sourceText}}
                """;

            return await SendToGeminiAsync(
                prompt,
                0.3,
                cancellationToken);
        }

        // SEND REQUEST TO GEMINI WITH RETRIES
        private async Task<string> SendToGeminiAsync(
            string prompt,
            double temperature,
            CancellationToken cancellationToken)
        {
            string? apiKey = _configuration["Gemini:ApiKey"];

            if (string.IsNullOrWhiteSpace(apiKey))
                throw new InvalidOperationException(
                    "Gemini API key is not configured.");

            var requestBody = new
            {
                contents = new[]
                {
                    new
                    {
                        parts = new[]
                        {
                            new
                            {
                                text = prompt
                            }
                        }
                    }
                },
                generationConfig = new
                {
                    temperature,
                    responseMimeType = "application/json"
                }
            };

            var client = _httpClientFactory.CreateClient();

            client.Timeout = TimeSpan.FromSeconds(180);

            string requestUrl =
                $"https://generativelanguage.googleapis.com/v1beta/models/{Model}:generateContent";

            for (int attempt = 1; attempt <= MaxAttempts; attempt++)
            {
                cancellationToken.ThrowIfCancellationRequested();

                try
                {
                    using var request = new HttpRequestMessage(
                        HttpMethod.Post,
                        requestUrl
                    );

                    request.Headers.Add("x-goog-api-key", apiKey);
                    request.Content = JsonContent.Create(requestBody);

                    using var response = await client.SendAsync(
                        request,
                        cancellationToken
                    );

                    string responseContent =
                        await response.Content.ReadAsStringAsync(
                            cancellationToken
                        );

                    if (response.IsSuccessStatusCode)
                    {
                        return ExtractGeminiResponse(responseContent);
                    }

                    bool temporaryError =
                        response.StatusCode == HttpStatusCode.TooManyRequests ||
                        response.StatusCode == HttpStatusCode.InternalServerError ||
                        response.StatusCode == HttpStatusCode.BadGateway ||
                        response.StatusCode == HttpStatusCode.ServiceUnavailable ||
                        response.StatusCode == HttpStatusCode.GatewayTimeout;

                    if (temporaryError && attempt < MaxAttempts)
                    {
                        TimeSpan delay = GetRetryDelay(
                            response,
                            attempt
                        );

                        Console.WriteLine(
                            $"Gemini temporarily unavailable. Attempt {attempt}/{MaxAttempts}. Retrying in {delay.TotalSeconds} seconds."
                        );

                        await Task.Delay(
                            delay,
                            cancellationToken
                        );

                        continue;
                    }

                    if (response.StatusCode == HttpStatusCode.ServiceUnavailable ||
                        response.StatusCode == HttpStatusCode.GatewayTimeout)
                    {
                        throw new InvalidOperationException(
                            "Gemini is currently experiencing high demand. Please try generating your quiz again later."
                        );
                    }

                    if (response.StatusCode == HttpStatusCode.TooManyRequests)
                    {
                        throw new InvalidOperationException(
                            "Gemini request limit reached. Please wait before generating another quiz."
                        );
                    }

                    throw new InvalidOperationException(
                        $"Gemini API error ({(int)response.StatusCode}): {responseContent}"
                    );
                }
                catch (HttpRequestException ex)
                    when (attempt < MaxAttempts)
                {
                    TimeSpan delay = TimeSpan.FromSeconds(
                        Math.Pow(2, attempt)
                    );

                    Console.WriteLine(
                        $"Gemini connection error. Attempt {attempt}/{MaxAttempts}. Retrying in {delay.TotalSeconds} seconds. Error: {ex.Message}"
                    );

                    await Task.Delay(
                        delay,
                        cancellationToken
                    );
                }
                catch (TaskCanceledException)
                    when (!cancellationToken.IsCancellationRequested)
                {
                    throw new TimeoutException(
                        "Gemini took too long to respond. Please try again."
                    );
                }
            }

            throw new InvalidOperationException(
                "Gemini could not generate a response after multiple attempts. Please try again later."
            );
        }

        // CALCULATE RETRY DELAY
        private static TimeSpan GetRetryDelay(
            HttpResponseMessage response,
            int attempt)
        {
            var retryAfter = response.Headers.RetryAfter;

            if (retryAfter?.Delta is TimeSpan delta &&
                delta > TimeSpan.Zero)
            {
                return delta > TimeSpan.FromSeconds(15)
                    ? TimeSpan.FromSeconds(15)
                    : delta;
            }

            if (retryAfter?.Date is DateTimeOffset retryDate)
            {
                TimeSpan remaining = retryDate - DateTimeOffset.UtcNow;

                if (remaining > TimeSpan.Zero)
                {
                    return remaining > TimeSpan.FromSeconds(15)
                        ? TimeSpan.FromSeconds(15)
                        : remaining;
                }
            }

            return TimeSpan.FromSeconds(
                Math.Pow(2, attempt)
            );
        }

        // EXTRACT GEMINI RESPONSE
        private static string ExtractGeminiResponse(
            string responseContent)
        {
            using var responseJson =
                JsonDocument.Parse(responseContent);

            var root = responseJson.RootElement;

            if (!root.TryGetProperty(
                "candidates",
                out var candidates) ||
                candidates.ValueKind != JsonValueKind.Array ||
                candidates.GetArrayLength() == 0)
            {
                throw new InvalidOperationException(
                    "Gemini did not return a response. Please try again."
                );
            }

            var candidate = candidates[0];

            if (!candidate.TryGetProperty(
                "content",
                out var content) ||
                !content.TryGetProperty(
                    "parts",
                    out var parts))
            {
                throw new InvalidOperationException(
                    "Gemini returned an incomplete response."
                );
            }

            string result = string.Join(
                "",
                parts.EnumerateArray()
                    .Where(part =>
                        part.TryGetProperty("text", out _))
                    .Select(part =>
                        part.GetProperty("text").GetString())
                    .Where(text =>
                        !string.IsNullOrWhiteSpace(text))
            );

            if (string.IsNullOrWhiteSpace(result))
                throw new InvalidOperationException(
                    "Gemini returned an empty response."
                );

            using var resultJson = JsonDocument.Parse(result);

            return resultJson.RootElement.GetRawText();
        }

        // VALIDATE SOURCE TEXT
        private static void ValidateInput(string sourceText)
        {
            if (string.IsNullOrWhiteSpace(sourceText))
                throw new ArgumentException(
                    "Study material cannot be empty.");

            if (sourceText.Length > 100000)
                throw new ArgumentException(
                    "Study material is too long. Maximum length is 100,000 characters.");
        }
    }
}
