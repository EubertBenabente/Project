
using Microsoft.AspNetCore.Http;
using System.Globalization;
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

        private static readonly string[] AllowedTypes =
        {
            "image/jpeg",
            "image/png",
            "image/webp",
            "application/pdf"
        };

        private static readonly JsonSerializerOptions JsonOptions = new()
        {
            PropertyNameCaseInsensitive = true,
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
            WriteIndented = false
        };

        public GeminiScheduleService(
            IHttpClientFactory httpClientFactory)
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
                (file.ContentType ?? "").ToLowerInvariant();

            if (!AllowedTypes.Contains(mimeType))
                throw new ArgumentException(
                    "Only JPG, PNG, WEBP, and PDF files are supported.");

            string? apiKey =
                Environment.GetEnvironmentVariable("OPENROUTER_API_KEY");

            if (string.IsNullOrWhiteSpace(apiKey))
                throw new InvalidOperationException(
                    "OpenRouter API key is not configured. Check your backend .env file.");

            await using var memoryStream = new MemoryStream();

            await file.CopyToAsync(
                memoryStream,
                cancellationToken);

            string base64File =
                Convert.ToBase64String(memoryStream.ToArray());

            object filePart = CreateFilePart(
                mimeType,
                base64File,
                file.FileName);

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

            string extractionPrompt = """
                Extract every class from this weekly timetable.

                IMPORTANT: Treat the timetable as a grid of rectangular cells.
                Do not estimate class duration from where the text appears.

                GRID ANALYSIS:
                1. Identify the weekday columns and the horizontal time rows.
                2. Read the time labels in the leftmost TIME column from top to bottom.
                3. For each weekday, inspect the horizontal border lines inside that
                   weekday column independently.
                4. A class cell starts at its top horizontal border and ends at its
                   bottom horizontal border. Map those borders to the time labels
                   on the left.
                5. A cell spanning multiple hourly rows with no internal horizontal
                   border is ONE class entry covering the entire span.
                6. A horizontal border inside a weekday column creates a new cell.
                   Output separate entries on each side of that border, even when
                   the subject, instructor, and room are identical.
                7. Do not merge adjacent cells just because their text is similar.
                8. Do not split a merged cell into hourly entries.
                9. Empty cells are free time and must not produce entries.
                10. Do not let a border in one weekday column determine the cell
                    boundaries of another weekday column.

                TIME RULES:
                - Return every time in 24-hour HH:mm format.
                - The timetable's morning rows use 07:00 through 12:00.
                - Rows after 12:00 are afternoon times. Interpret 1:00 as 13:00,
                  2:00 as 14:00, 3:00 as 15:00, 4:00 as 16:00, and 5:00 as 17:00.
                - The start time is the time at the cell's top border.
                - The end time is the time at the cell's bottom border.
                - Never use the position of the subject text to determine time.
                - End time must be later than start time.

                CELL CONTENT:
                - Extract day, subject, startTime, endTime, room, and instructor.
                - Associate all text inside a cell with that cell.
                - Preserve the subject, instructor, and room spelling as shown.
                - If a field is unreadable, return an empty string for that field.
                - Do not invent missing information.

                REQUIRED SECOND-PASS AUDIT BEFORE YOU ANSWER:
                - Review every weekday column again from top to bottom.
                - Compare each returned start and end time against the actual cell
                  borders and the left time labels.
                - Check that every visible class cell appears exactly once.
                - Check that two cells separated by a horizontal border remain
                  separate entries.
                - Check that a tall merged cell remains one entry.
                - Check that no class has been extended into a neighboring cell
                  or an empty period.
                - Check that entries on the same day do not overlap unless the
                  source clearly shows a genuine overlap.
                - Correct any mistake found during this audit before returning.

                Return JSON only. Do not include Markdown or explanations.

                Use exactly this structure:
                {
                  "schedules": [
                    {
                      "day": "Monday",
                      "subject": "PC-315L",
                      "startTime": "07:00",
                      "endTime": "11:00",
                      "room": "CL3",
                      "instructor": "Abrigana, W"
                    }
                  ]
                }
                """;

            string systemPrompt =
                "You are Skwela's timetable cell-reading engine. " +
                "Use visible grid borders, not text positions, to determine time spans. " +
                "Treat every weekday column independently. " +
                "Preserve merged cells as one entry and separately bordered cells as separate entries. " +
                "Audit all entries against the image before returning valid JSON.";

            var client =
                _httpClientFactory.CreateClient("OpenRouterStudy");

            string firstResponse =
                await SendOpenRouterRequestAsync(
                    client,
                    apiKey,
                    systemPrompt,
                    new object[]
                    {
                        new
                        {
                            type = "text",
                            text = extractionPrompt
                        },
                        filePart
                    },
                    plugins,
                    cancellationToken);

            ScheduleResult result =
                ParseScheduleResponse(firstResponse);

            NormalizeTimes(result);

            List<string> conflicts =
                FindOverlappingEntries(result);

            if (conflicts.Count > 0)
            {
                string correctionPrompt =
                    BuildCorrectionPrompt(
                        result,
                        conflicts);

                string correctedResponse =
                    await SendOpenRouterRequestAsync(
                        client,
                        apiKey,
                        systemPrompt,
                        new object[]
                        {
                            new
                            {
                                type = "text",
                                text = correctionPrompt
                            },
                            filePart
                        },
                        plugins,
                        cancellationToken);

                result =
                    ParseScheduleResponse(correctedResponse);

                NormalizeTimes(result);

                conflicts =
                    FindOverlappingEntries(result);

                if (conflicts.Count > 0)
                {
                    throw new InvalidOperationException(
                        "The AI could not resolve conflicting class times. " +
                        "Please upload a clearer timetable image. Conflicts: " +
                        string.Join(" | ", conflicts));
                }
            }

            ValidateEntries(result);

            // IMPORTANT:
            // Convert C# PascalCase properties into camelCase JSON.
            // This matches Homepage.jsx: result.data.schedules

            return JsonSerializer.Serialize(
                result,
                JsonOptions);
        }

        // ==========================================
        // FILE CONTENT
        // ==========================================

        private static object CreateFilePart(
            string mimeType,
            string base64File,
            string fileName)
        {
            if (mimeType == "application/pdf")
            {
                return new
                {
                    type = "file",
                    file = new
                    {
                        filename = string.IsNullOrWhiteSpace(fileName)
                            ? "schedule.pdf"
                            : fileName,

                        file_data =
                            $"data:{mimeType};base64,{base64File}"
                    }
                };
            }

            return new
            {
                type = "image_url",
                image_url = new
                {
                    url =
                        $"data:{mimeType};base64,{base64File}"
                }
            };
        }

        // ==========================================
        // CORRECTION PROMPT
        // ==========================================

        private static string BuildCorrectionPrompt(
            ScheduleResult result,
            List<string> conflicts)
        {
            string currentJson =
                JsonSerializer.Serialize(result, JsonOptions);

            string conflictText =
                string.Join(
                    "\n",
                    conflicts.Select(x => "- " + x));

            return $$"""
                Re-examine the attached original timetable image or PDF.
                The previous extraction contains conflicting time ranges.

                CONFLICTS FOUND:
                {{conflictText}}

                PREVIOUS EXTRACTED JSON:
                {{currentJson}}

                Correct the schedule by reading the actual horizontal cell borders
                in the original timetable. Do not simply shorten or move a class
                to make the overlap disappear. Use the top and bottom borders of
                each cell and the time labels in the left TIME column.

                Important:
                - Analyze each weekday column independently.
                - A border between two cells means two separate entries.
                - A merged cell without an internal border is one continuous entry.
                - Do not merge separate cells with the same subject.
                - Use 24-hour HH:mm times.
                - Convert afternoon 1:00 to 13:00, 2:00 to 14:00,
                  3:00 to 15:00, 4:00 to 16:00, and 5:00 to 17:00.
                - Keep all correct entries from the previous result.
                - Fix only values that do not match the original grid.
                - Return every visible class exactly once.
                - Do not invent information.

                Return valid JSON only using this exact structure:
                {
                  "schedules": [
                    {
                      "day": "Monday",
                      "subject": "PC-315L",
                      "startTime": "07:00",
                      "endTime": "11:00",
                      "room": "CL3",
                      "instructor": "Abrigana, W"
                    }
                  ]
                }
                """;
        }

        // ==========================================
        // OPENROUTER REQUEST
        // ==========================================

        private async Task<string> SendOpenRouterRequestAsync(
            HttpClient client,
            string apiKey,
            string systemPrompt,
            object[] userContent,
            object[] plugins,
            CancellationToken cancellationToken)
        {
            var requestBody = new
            {
                model = Model,

                messages = new object[]
                {
                    new
                    {
                        role = "system",
                        content = systemPrompt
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
                        return ExtractMessageContent(
                            responseContent);
                    }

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
                        await Task.Delay(
                            TimeSpan.FromSeconds(3),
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
                    Console.WriteLine(
                        "OpenRouter request timed out.");

                    throw new TimeoutException(
                        "Schedule extraction took too long. Please try again.");
                }
                catch (HttpRequestException ex)
                {
                    Console.WriteLine(
                        $"OpenRouter HTTP connection error. Attempt {attempt}/{MaxAttempts}: {ex}");

                    if (attempt >= MaxAttempts)
                    {
                        throw new InvalidOperationException(
                            "Could not connect to OpenRouter. Check your network connection and try again.",
                            ex);
                    }

                    await Task.Delay(
                        TimeSpan.FromSeconds(3),
                        cancellationToken);
                }
            }

            throw new InvalidOperationException(
                "Schedule extraction failed after multiple attempts. Please try again.");
        }

        // ==========================================
        // PARSE SCHEDULE RESPONSE
        // ==========================================

        private static ScheduleResult ParseScheduleResponse(
            string responseContent)
        {
            try
            {
                using var document =
                    JsonDocument.Parse(responseContent);

                JsonElement root =
                    document.RootElement;

                if (!root.TryGetProperty(
                    "schedules",
                    out JsonElement schedules) ||
                    schedules.ValueKind != JsonValueKind.Array)
                {
                    throw new InvalidOperationException(
                        "The extracted schedule has an invalid format.");
                }

                ScheduleResult? result =
                    JsonSerializer.Deserialize<ScheduleResult>(
                        root.GetRawText(),
                        JsonOptions);

                if (result?.Schedules == null)
                {
                    throw new InvalidOperationException(
                        "The AI returned an empty schedule response.");
                }

                return result;
            }
            catch (JsonException ex)
            {
                throw new InvalidOperationException(
                    $"OpenRouter returned invalid schedule JSON: {ex.Message}. " +
                    responseContent[
                        ..Math.Min(responseContent.Length, 2000)]);
            }
        }

        // ==========================================
        // EXTRACT MESSAGE CONTENT
        // ==========================================

        private static string ExtractMessageContent(
            string responseContent)
        {
            try
            {
                using var responseJson =
                    JsonDocument.Parse(responseContent);

                JsonElement root =
                    responseJson.RootElement;

                if (root.TryGetProperty("error", out _))
                {
                    throw new InvalidOperationException(
                        "OpenRouter error: " +
                        GetErrorMessage(responseContent));
                }

                if (!root.TryGetProperty(
                    "choices",
                    out JsonElement choices) ||
                    choices.ValueKind != JsonValueKind.Array ||
                    choices.GetArrayLength() == 0)
                {
                    throw new InvalidOperationException(
                        "OpenRouter did not return a schedule. Response: " +
                        responseContent[
                            ..Math.Min(responseContent.Length, 2000)]);
                }

                JsonElement choice =
                    choices[0];

                string finishReason =
                    choice.TryGetProperty(
                        "finish_reason",
                        out var finish)
                        ? finish.ToString()
                        : "unknown";

                if (!choice.TryGetProperty(
                    "message",
                    out JsonElement message) ||
                    !message.TryGetProperty(
                        "content",
                        out JsonElement content) ||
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

                    foreach (JsonElement part in
                        content.EnumerateArray())
                    {
                        if (part.ValueKind ==
                                JsonValueKind.Object &&
                            part.TryGetProperty(
                                "text",
                                out JsonElement text) &&
                            text.ValueKind ==
                                JsonValueKind.String)
                        {
                            parts.Add(
                                text.GetString() ?? "");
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

                extractedText =
                    extractedText.Trim();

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

                return extractedText.Trim();
            }
            catch (JsonException ex)
            {
                throw new InvalidOperationException(
                    $"OpenRouter returned an invalid response: {ex.Message}. " +
                    responseContent[
                        ..Math.Min(responseContent.Length, 2000)]);
            }
        }

        // ==========================================
        // NORMALIZE TIMES
        // ==========================================

        private static void NormalizeTimes(
            ScheduleResult result)
        {
            foreach (ScheduleEntry entry in result.Schedules)
            {
                entry.Day =
                    (entry.Day ?? "").Trim();

                entry.Subject =
                    (entry.Subject ?? "").Trim();

                entry.Room =
                    (entry.Room ?? "").Trim();

                entry.Instructor =
                    (entry.Instructor ?? "").Trim();

                entry.StartTime =
                    NormalizeTime(entry.StartTime);

                entry.EndTime =
                    NormalizeTime(entry.EndTime);
            }
        }

        private static string NormalizeTime(
            string? value)
        {
            if (string.IsNullOrWhiteSpace(value))
                return "";

            string input =
                value.Trim().ToUpperInvariant()
                    .Replace(".", "")
                    .Replace(" ", "");

            bool isPm =
                input.EndsWith(
                    "PM",
                    StringComparison.Ordinal);

            bool isAm =
                input.EndsWith(
                    "AM",
                    StringComparison.Ordinal);

            input = input
                .Replace("AM", "")
                .Replace("PM", "");

            string[] formats =
            {
                "H:mm",
                "HH:mm",
                "h:mm",
                "hh:mm",
                "H",
                "HH",
                "h",
                "hh"
            };

            if (!DateTime.TryParseExact(
                input,
                formats,
                CultureInfo.InvariantCulture,
                DateTimeStyles.None,
                out DateTime parsed))
            {
                return "";
            }

            int hour =
                parsed.Hour;

            if (isPm && hour < 12)
            {
                hour += 12;
            }
            else if (isAm && hour == 12)
            {
                hour = 0;
            }
            else if (!isAm &&
                     !isPm &&
                     hour >= 1 &&
                     hour <= 5)
            {
                hour += 12;
            }

            return $"{hour:00}:{parsed.Minute:00}";
        }

        // ==========================================
        // VALIDATE SCHEDULE ENTRIES
        // ==========================================

        private static void ValidateEntries(
            ScheduleResult result)
        {
            string[] validDays =
            {
                "Monday",
                "Tuesday",
                "Wednesday",
                "Thursday",
                "Friday",
                "Saturday",
                "Sunday"
            };

            if (result.Schedules.Count == 0)
            {
                throw new InvalidOperationException(
                    "The AI did not detect any classes in the uploaded timetable.");
            }

            foreach (ScheduleEntry entry in result.Schedules)
            {
                if (string.IsNullOrWhiteSpace(entry.Day) ||
                    !validDays.Contains(
                        entry.Day,
                        StringComparer.OrdinalIgnoreCase))
                {
                    throw new InvalidOperationException(
                        $"The AI returned an invalid weekday: '{entry.Day}'.");
                }

                if (!TimeSpan.TryParseExact(
                    entry.StartTime,
                    @"hh\:mm",
                    CultureInfo.InvariantCulture,
                    out TimeSpan start) ||
                    !TimeSpan.TryParseExact(
                    entry.EndTime,
                    @"hh\:mm",
                    CultureInfo.InvariantCulture,
                    out TimeSpan end))
                {
                    throw new InvalidOperationException(
                        $"The AI returned an invalid time for {entry.Subject} on {entry.Day}.");
                }

                if (end <= start)
                {
                    throw new InvalidOperationException(
                        $"The end time must be later than the start time for {entry.Subject} on {entry.Day}.");
                }

                if (string.IsNullOrWhiteSpace(entry.Subject))
                {
                    throw new InvalidOperationException(
                        $"The AI returned a class without a subject on {entry.Day}.");
                }
            }
        }

        // ==========================================
        // FIND OVERLAPPING ENTRIES
        // ==========================================

        private static List<string> FindOverlappingEntries(
            ScheduleResult result)
        {
            var conflicts = new List<string>();

            var groupedEntries = result.Schedules
                .Where(x =>
                    !string.IsNullOrWhiteSpace(x.Day) &&
                    TimeSpan.TryParseExact(
                        x.StartTime,
                        @"hh\:mm",
                        CultureInfo.InvariantCulture,
                        out _) &&
                    TimeSpan.TryParseExact(
                        x.EndTime,
                        @"hh\:mm",
                        CultureInfo.InvariantCulture,
                        out _))
                .GroupBy(
                    x => x.Day,
                    StringComparer.OrdinalIgnoreCase);

            foreach (var dayGroup in groupedEntries)
            {
                var entries = dayGroup
                    .OrderBy(x => TimeSpan.ParseExact(
                        x.StartTime,
                        @"hh\:mm",
                        CultureInfo.InvariantCulture))
                    .ToList();

                for (int i = 0; i < entries.Count; i++)
                {
                    TimeSpan currentEnd =
                        TimeSpan.ParseExact(
                            entries[i].EndTime,
                            @"hh\:mm",
                            CultureInfo.InvariantCulture);

                    for (int j = i + 1;
                         j < entries.Count;
                         j++)
                    {
                        TimeSpan nextStart =
                            TimeSpan.ParseExact(
                                entries[j].StartTime,
                                @"hh\:mm",
                                CultureInfo.InvariantCulture);

                        if (nextStart >= currentEnd)
                            break;

                        conflicts.Add(
                            $"{dayGroup.Key}: {entries[i].Subject} " +
                            $"{entries[i].StartTime}-{entries[i].EndTime} overlaps " +
                            $"{entries[j].Subject} " +
                            $"{entries[j].StartTime}-{entries[j].EndTime}");
                    }
                }
            }

            return conflicts;
        }

        // ==========================================
        // API ERROR MESSAGE
        // ==========================================

        private static string GetErrorMessage(
            string responseContent)
        {
            try
            {
                using var document =
                    JsonDocument.Parse(responseContent);

                if (document.RootElement.TryGetProperty(
                    "error",
                    out JsonElement error))
                {
                    if (error.ValueKind ==
                            JsonValueKind.Object &&
                        error.TryGetProperty(
                            "message",
                            out JsonElement message))
                    {
                        return message.GetString() ??
                            "Unknown OpenRouter API error.";
                    }

                    return error.GetRawText();
                }
            }
            catch (JsonException)
            {
                // The API response was not JSON.
            }

            return responseContent;
        }

        // ==========================================
        // SCHEDULE MODELS
        // ==========================================

        private sealed class ScheduleResult
        {
            public List<ScheduleEntry> Schedules
            {
                get;
                set;
            } = new();
        }

        private sealed class ScheduleEntry
        {
            public string Day { get; set; } = "";

            public string Subject { get; set; } = "";

            public string StartTime { get; set; } = "";

            public string EndTime { get; set; } = "";

            public string Room { get; set; } = "";

            public string Instructor { get; set; } = "";
        }
    }
}
