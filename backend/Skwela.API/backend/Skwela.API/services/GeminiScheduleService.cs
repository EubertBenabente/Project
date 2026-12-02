
using Microsoft.AspNetCore.Http;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

namespace Skwela.API.Services
{
    public class GeminiScheduleService
    {
        private readonly IHttpClientFactory _httpClientFactory;

        private const string Model =
            "nvidia/nemotron-3.5-super-vl:free";

        private const int MaxAttempts = 2;

        public GeminiScheduleService(
            IHttpClientFactory httpClientFactory,
            IConfiguration configuration)
        {
            _httpClientFactory = httpClientFactory;
        }

        public async Task<string> ExtractScheduleAsync(
            IFormFile file,
            CancellationToken cancellationToken = default)
        {
            if (file == null || file.Length == 0)
                throw new ArgumentException(
                    "Please upload a schedule file.");

            if (file.Length > 10 * 1024 * 1024)
                throw new ArgumentException(
                    "File size must not exceed 10 MB.");

            string mimeType =
                file.ContentType.ToLowerInvariant();

            string[] allowedTypes =
            {
                "image/jpeg",
                "image/png",
                "image/webp",
                "application/pdf"
            };

            if (!allowedTypes.Contains(mimeType))
                throw new ArgumentException(
                    "Only JPG, PNG, WEBP, and PDF files are supported.");

            string? apiKey =
                Environment.GetEnvironmentVariable(
                    "OPENROUTER_API_KEY");

            if (string.IsNullOrWhiteSpace(apiKey))
                throw new InvalidOperationException(
                    "OpenRouter API key is not configured. Check your backend .env file.");

            await using var memoryStream = new MemoryStream();

            await file.CopyToAsync(
                memoryStream,
                cancellationToken);

            string base64File =
                Convert.ToBase64String(
                    memoryStream.ToArray());

            string prompt = """
                Analyze the uploaded class schedule carefully.

                Extract every visible class schedule entry.

                Identify:
                - Day of the week
                - Subject or course name
                - Start time
                - End time
                - Room
                - Instructor

                RULES:
                1. Extract only information visible in the uploaded file.
                2. Do not invent or assume missing information.
                3. Use Monday, Tuesday, Wednesday, Thursday,
                   Friday, Saturday, or Sunday for days.
                4. Use 24-hour time format HH:mm.
                5. If information is missing or unreadable,
                   use an empty string.
                6. Include every visible schedule entry.
                7. Do not combine different subjects.
                8. Do not duplicate schedule entries.
                9. Check the schedule carefully before responding.
                10. Return valid JSON only.
                11. Do not include explanations or Markdown.

                RETURN THIS JSON STRUCTURE:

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

            object filePart;

            if (mimeType == "application/pdf")
            {
                filePart = new
                {
                    type = "file",
                    file = new
                    {
                        filename =
                            string.IsNullOrWhiteSpace(file.FileName)
                                ? "schedule.pdf"
                                : file.FileName,

                        file_data =
                            $"data:{mimeType};base64,{base64File}"
                    }
                };
            }
            else
            {
                filePart = new
                {
                    type = "image_url",
                    image_url = new
                    {
                        url =
                            $"data:{mimeType};base64,{base64File}"
                    }
                };
            }

            var userContent = new object[]
            {
                new
                {
                    type = "text",
                    text = prompt
                },
                filePart
            };

            // FIXED: ALWAYS SEND AN ARRAY, NEVER NULL
            object[] plugins =
                mimeType == "application/pdf"
                    ? new object[]
                    {
                        new
                        {
                            id = "file-parser",
                            pdf = new
                            {
                                engine = "cloudflare-ai"
                            }
                        }
                    }
                    : Array.Empty<object>();

            var requestBody = new
            {
                model = Model,

                messages = new object[]
                {
                    new
                    {
                        role = "system",
                        content =
                            "You are Skwela's AI Schedule Assistant. " +
                            "Read uploaded class schedules accurately. " +
                            "Extract all visible schedule entries. " +
                            "Do not invent missing information. " +
                            "Return valid JSON immediately. " +
                            "Do not include reasoning or Markdown."
                    },
                    new
                    {
                        role = "user",
                        content = userContent
                    }
                },

                temperature = 0.1,
                max_tokens = 4096,

                reasoning = new
                {
                    enabled = false
                },

                response_format = new
                {
                    type = "json_object"
                },

                plugins
            };

            // REUSE THE EXISTING OPENROUTER HTTP CLIENT
            var client =
                _httpClientFactory.CreateClient(
                    "OpenRouterStudy");

            for (int attempt = 1;
                 attempt <= MaxAttempts;
                 attempt++)
            {
                cancellationToken.ThrowIfCancellationRequested();

                try
                {
                    using var request =
                        new HttpRequestMessage(
                            HttpMethod.Post,
                            "chat/completions");

                    request.Headers.Authorization =
                        new AuthenticationHeaderValue(
                            "Bearer",
                            apiKey);

                    request.Content =
                        JsonContent.Create(requestBody);

                    using var response =
                        await client.SendAsync(
                            request,
                            HttpCompletionOption.ResponseHeadersRead,
                            cancellationToken);

                    string responseContent =
                        await response.Content.ReadAsStringAsync(
                            cancellationToken);

                    if (response.IsSuccessStatusCode)
                    {
                        return ExtractScheduleResponse(
                            responseContent);
                    }

                    // HANDLE RATE LIMIT
                    if (response.StatusCode ==
                        HttpStatusCode.TooManyRequests)
                    {
                        string error =
                            GetErrorMessage(responseContent);

                        Console.WriteLine(
                            $"Schedule AI rate limit: {error}");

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

                    if (temporaryError &&
                        attempt < MaxAttempts)
                    {
                        TimeSpan delay =
                            TimeSpan.FromSeconds(3);

                        Console.WriteLine(
                            $"OpenRouter temporary error. Attempt {attempt}/{MaxAttempts}. Retrying in {delay.TotalSeconds} seconds.");

                        await Task.Delay(
                            delay,
                            cancellationToken);

                        continue;
                    }

                    string apiError =
                        GetErrorMessage(responseContent);

                    Console.WriteLine(
                        $"Schedule AI API error: {(int)response.StatusCode} {apiError}");

                    throw new InvalidOperationException(
                        $"OpenRouter API error ({(int)response.StatusCode}): {apiError}");
                }
                catch (GeminiRateLimitException)
                {
                    throw;
                }
                catch (TaskCanceledException)
                    when (!cancellationToken.IsCancellationRequested)
                {
                    throw new TimeoutException(
                        "Schedule extraction took too long. Please try again.");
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

                    Console.WriteLine(
                        $"OpenRouter connection error. Attempt {attempt}/{MaxAttempts}: {ex.Message}");

                    await Task.Delay(
                        TimeSpan.FromSeconds(3),
                        cancellationToken);
                }
            }

            throw new InvalidOperationException(
                "Schedule extraction failed after multiple attempts. Please try again.");
        }

        // EXTRACT API ERROR MESSAGE
        private static string GetErrorMessage(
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
                // Ignore invalid JSON.
            }

            return responseContent;
        }

        // EXTRACT OPENROUTER RESPONSE
        private static string ExtractScheduleResponse(
            string responseContent)
        {
            try
            {
                using var responseJson =
                    JsonDocument.Parse(responseContent);

                var root = responseJson.RootElement;

                if (root.TryGetProperty(
                    "error",
                    out var error))
                {
                    throw new InvalidOperationException(
                        "OpenRouter error: " +
                        GetErrorMessage(responseContent));
                }

                if (!root.TryGetProperty(
                    "choices",
                    out var choices) ||
                    choices.ValueKind != JsonValueKind.Array ||
                    choices.GetArrayLength() == 0)
                {
                    throw new InvalidOperationException(
                        "OpenRouter did not return a schedule. Response: " +
                        responseContent[..Math.Min(
                            responseContent.Length, 2000)]);
                }

                var choice = choices[0];

                string finishReason = "unknown";

                if (choice.TryGetProperty(
                    "finish_reason",
                    out var finish))
                {
                    finishReason = finish.ToString();
                }

                if (!choice.TryGetProperty(
                    "message",
                    out var message))
                {
                    throw new InvalidOperationException(
                        "OpenRouter returned no message.");
                }

                if (!message.TryGetProperty(
                    "content",
                    out var content) ||
                    content.ValueKind == JsonValueKind.Null)
                {
                    throw new InvalidOperationException(
                        $"OpenRouter returned empty content. Finish reason: {finishReason}.");
                }

                string extractedText;

                if (content.ValueKind == JsonValueKind.String)
                {
                    extractedText =
                        content.GetString() ?? "";
                }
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

                    extractedText =
                        string.Join("\n", parts);
                }
                else
                {
                    throw new InvalidOperationException(
                        "OpenRouter returned an unsupported content format.");
                }

                if (string.IsNullOrWhiteSpace(extractedText))
                {
                    throw new InvalidOperationException(
                        $"OpenRouter returned empty schedule data. Finish reason: {finishReason}.");
                }

                // REMOVE POSSIBLE MARKDOWN CODE FENCES
                extractedText = extractedText.Trim();

                if (extractedText.StartsWith("```"))
                {
                    int firstLine =
                        extractedText.IndexOf('\n');

                    if (firstLine >= 0)
                    {
                        extractedText =
                            extractedText[(firstLine + 1)..];
                    }

                    int lastFence =
                        extractedText.LastIndexOf("```");

                    if (lastFence >= 0)
                    {
                        extractedText =
                            extractedText[..lastFence];
                    }
                }

                extractedText = extractedText.Trim();

                using var extractedJson =
                    JsonDocument.Parse(extractedText);

                var scheduleRoot =
                    extractedJson.RootElement;

                if (!scheduleRoot.TryGetProperty(
                    "schedules",
                    out var schedules) ||
                    schedules.ValueKind != JsonValueKind.Array)
                {
                    throw new InvalidOperationException(
                        "The extracted schedule has an invalid format.");
                }

                return scheduleRoot.GetRawText();
            }
            catch (JsonException ex)
            {
                throw new InvalidOperationException(
                    $"OpenRouter returned invalid schedule JSON. Details: {ex.Message}. Response: " +
                    responseContent[..Math.Min(
                        responseContent.Length, 2000)]);
            }
        }
    }
}
