
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

namespace Skwela.API.Services
{
    public class GeminiRateLimitException : Exception
    {
        public GeminiRateLimitException(string message)
            : base(message)
        {
        }
    }

    public class GeminiStudyService
    {
        private readonly IHttpClientFactory _httpClientFactory;
        private readonly IConfiguration _configuration;

        private const string Model = "openrouter/free";
        private const int MaxAttempts = 2;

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

            return await SendToOpenRouterAsync(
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

            return await SendToOpenRouterAsync(
                prompt,
                0.3,
                cancellationToken);
        }

        // SEND REQUEST TO OPENROUTER
        private async Task<string> SendToOpenRouterAsync(
            string prompt,
            double temperature,
            CancellationToken cancellationToken)
        {
            string? apiKey =
                Environment.GetEnvironmentVariable(
                    "OPENROUTER_API_KEY");

            if (string.IsNullOrWhiteSpace(apiKey))
                throw new InvalidOperationException(
                    "OpenRouter API key is not configured. Check your backend .env file.");

            // UPDATED OPENROUTER REQUEST BODY
            var requestBody = new
            {
                model = Model,
                messages = new[]
                {
                    new
                    {
                        role = "system",
                        content =
                            "You are Skwela's AI study assistant. " +
                            "Create accurate educational content using only the supplied source material. " +
                            "Return the completed JSON immediately. " +
                            "Do not include analysis, reasoning, planning, or Markdown. " +
                            "Follow the requested JSON structure exactly."
                    },
                    new
                    {
                        role = "user",
                        content = prompt
                    }
                },
                temperature = 0.3,
                max_completion_tokens = 12000,
                reasoning_effort = "none",
                response_format = new
                {
                    type = "json_object"
                }
            };

            var client =
                _httpClientFactory.CreateClient("OpenRouterStudy");

            for (int attempt = 1; attempt <= MaxAttempts; attempt++)
            {
                cancellationToken.ThrowIfCancellationRequested();

                try
                {
                    using var request = new HttpRequestMessage(
                        HttpMethod.Post,
                        "chat/completions");

                    request.Headers.Authorization =
                        new AuthenticationHeaderValue(
                            "Bearer",
                            apiKey);

                    request.Headers.Add(
                        "X-Title",
                        "Skwela");

                    request.Content =
                        JsonContent.Create(requestBody);

                    using var response = await client.SendAsync(
                        request,
                        HttpCompletionOption.ResponseHeadersRead,
                        cancellationToken);

                    string responseContent =
                        await response.Content.ReadAsStringAsync(
                            cancellationToken);

                    if (response.IsSuccessStatusCode)
                    {
                        return ExtractOpenRouterResponse(
                            responseContent);
                    }

                    // HANDLE RATE LIMIT
                    if (response.StatusCode ==
                        HttpStatusCode.TooManyRequests)
                    {
                        string errorMessage =
                            GetOpenRouterErrorMessage(
                                responseContent);

                        Console.WriteLine(
                            $"OpenRouter rate limit: {errorMessage}");

                        throw new GeminiRateLimitException(
                            "OpenRouter request limit reached. Please wait before trying again.");
                    }

                    // HANDLE TEMPORARY SERVER ERRORS
                    bool temporaryError =
                        response.StatusCode ==
                            HttpStatusCode.InternalServerError ||
                        response.StatusCode ==
                            HttpStatusCode.BadGateway ||
                        response.StatusCode ==
                            HttpStatusCode.ServiceUnavailable ||
                        response.StatusCode ==
                            HttpStatusCode.GatewayTimeout;

                    if (temporaryError && attempt < MaxAttempts)
                    {
                        TimeSpan delay =
                            GetRetryDelay(response, attempt);

                        Console.WriteLine(
                            $"OpenRouter server error. Attempt {attempt}/{MaxAttempts}. Retrying in {delay.TotalSeconds} seconds.");

                        await Task.Delay(
                            delay,
                            cancellationToken);

                        continue;
                    }

                    string apiError =
                        GetOpenRouterErrorMessage(
                            responseContent);

                    Console.WriteLine(
                        $"OpenRouter API error: {(int)response.StatusCode} {apiError}");

                    throw new InvalidOperationException(
                        $"OpenRouter API error ({(int)response.StatusCode}): {apiError}");
                }
                catch (GeminiRateLimitException)
                {
                    throw;
                }
                catch (HttpRequestException ex)
                {
                    if (attempt >= MaxAttempts)
                    {
                        Console.WriteLine(
                            $"OpenRouter connection failed: {ex.Message}");

                        throw new InvalidOperationException(
                            "Could not connect to OpenRouter. Please try again later.",
                            ex);
                    }

                    TimeSpan delay =
                        TimeSpan.FromSeconds(
                            Math.Pow(2, attempt));

                    Console.WriteLine(
                        $"OpenRouter connection error. Attempt {attempt}/{MaxAttempts}. Retrying in {delay.TotalSeconds} seconds.");

                    await Task.Delay(
                        delay,
                        cancellationToken);
                }
                catch (TaskCanceledException)
                    when (!cancellationToken.IsCancellationRequested)
                {
                    throw new TimeoutException(
                        "OpenRouter took too long to respond. Please try again.");
                }
            }

            throw new InvalidOperationException(
                "OpenRouter could not generate a response after multiple attempts.");
        }

        // EXTRACT OPENROUTER ERROR MESSAGE
        private static string GetOpenRouterErrorMessage(
            string responseContent)
        {
            try
            {
                using var document =
                    JsonDocument.Parse(responseContent);

                if (document.RootElement.TryGetProperty(
                    "error",
                    out var error))
                {
                    if (error.TryGetProperty(
                        "message",
                        out var message))
                    {
                        return message.GetString() ??
                            "Unknown OpenRouter API error.";
                    }

                    return error.GetRawText();
                }
            }
            catch (JsonException)
            {
                // Ignore invalid error JSON.
            }

            return responseContent;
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
                TimeSpan remaining =
                    retryDate - DateTimeOffset.UtcNow;

                if (remaining > TimeSpan.Zero)
                {
                    return remaining > TimeSpan.FromSeconds(15)
                        ? TimeSpan.FromSeconds(15)
                        : remaining;
                }
            }

            return TimeSpan.FromSeconds(
                Math.Pow(2, attempt));
        }

        // EXTRACT OPENROUTER RESPONSE
        private static string ExtractOpenRouterResponse(
            string responseContent)
        {
            try
            {
                using var responseJson =
                    JsonDocument.Parse(responseContent);

                var root = responseJson.RootElement;

                // CHECK OPENROUTER ERROR
                if (root.TryGetProperty(
                    "error",
                    out var error))
                {
                    string errorMessage =
                        error.TryGetProperty(
                            "message",
                            out var message)
                            ? message.GetString() ??
                                "Unknown API error."
                            : error.GetRawText();

                    throw new InvalidOperationException(
                        $"OpenRouter error: {errorMessage}");
                }

                // CHECK CHOICES
                if (!root.TryGetProperty(
                    "choices",
                    out var choices) ||
                    choices.ValueKind != JsonValueKind.Array ||
                    choices.GetArrayLength() == 0)
                {
                    throw new InvalidOperationException(
                        "OpenRouter returned no choices. Response: " +
                        responseContent[..Math.Min(
                            responseContent.Length, 2000)]);
                }

                var choice = choices[0];

                // GET FINISH REASON
                string finishReason = "unknown";

                if (choice.TryGetProperty(
                    "finish_reason",
                    out var finishReasonElement))
                {
                    finishReason =
                        finishReasonElement.ToString();
                }

                // CHECK MESSAGE
                if (!choice.TryGetProperty(
                    "message",
                    out var responseMessage))
                {
                    throw new InvalidOperationException(
                        $"OpenRouter returned no message. " +
                        $"Finish reason: {finishReason}. Response: " +
                        responseContent[..Math.Min(
                            responseContent.Length, 2000)]);
                }

                // CHECK REFUSAL
                if (responseMessage.TryGetProperty(
                    "refusal",
                    out var refusal) &&
                    refusal.ValueKind == JsonValueKind.String)
                {
                    throw new InvalidOperationException(
                        "OpenRouter refused the request: " +
                        refusal.GetString());
                }

                // EXTRACT CONTENT
                if (!responseMessage.TryGetProperty(
                    "content",
                    out var content) ||
                    content.ValueKind == JsonValueKind.Null ||
                    content.ValueKind == JsonValueKind.Undefined)
                {
                    throw new InvalidOperationException(
                        $"OpenRouter returned empty content. " +
                        $"Finish reason: {finishReason}. " +
                        $"Message: {responseMessage.GetRawText()}");
                }

                string result;

                // STANDARD STRING RESPONSE
                if (content.ValueKind == JsonValueKind.String)
                {
                    result = content.GetString() ?? "";
                }
                // ARRAY CONTENT RESPONSE
                else if (content.ValueKind == JsonValueKind.Array)
                {
                    var parts = new List<string>();

                    foreach (var part in content.EnumerateArray())
                    {
                        if (part.ValueKind == JsonValueKind.Object &&
                            part.TryGetProperty(
                                "text",
                                out var text) &&
                            text.ValueKind == JsonValueKind.String)
                        {
                            parts.Add(text.GetString() ?? "");
                        }
                    }

                    result = string.Join("\n", parts);
                }
                else
                {
                    throw new InvalidOperationException(
                        $"Unsupported OpenRouter content format: {content.ValueKind}. " +
                        $"Finish reason: {finishReason}.");
                }

                if (string.IsNullOrWhiteSpace(result))
                {
                    throw new InvalidOperationException(
                        $"OpenRouter returned empty content. " +
                        $"Finish reason: {finishReason}. Response: " +
                        responseContent[..Math.Min(
                            responseContent.Length, 2000)]);
                }

                // VALIDATE GENERATED JSON
                try
                {
                    using var resultJson =
                        JsonDocument.Parse(result);

                    return resultJson.RootElement.GetRawText();
                }
                catch (JsonException ex)
                {
                    throw new InvalidOperationException(
                        $"OpenRouter returned invalid JSON. " +
                        $"Finish reason: {finishReason}. " +
                        $"Details: {ex.Message}. " +
                        $"Generated content: " +
                        result[..Math.Min(result.Length, 2000)]);
                }
            }
            catch (JsonException ex)
            {
                throw new InvalidOperationException(
                    $"Could not parse OpenRouter response. " +
                    $"Details: {ex.Message}. Response: " +
                    responseContent[..Math.Min(
                        responseContent.Length, 2000)]);
            }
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
