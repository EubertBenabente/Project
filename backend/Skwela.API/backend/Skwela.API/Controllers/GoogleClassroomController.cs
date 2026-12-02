
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Skwela.API.Data;
using Skwela.API.Models;
using Skwela.API.Services;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Skwela.API.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class GoogleClassroomController : ControllerBase
    {
        private readonly SkwelaDbContext _context;
        private readonly IConfiguration _configuration;
        private readonly GoogleTokenProtectionService _tokenProtection;
        private readonly GoogleClassroomService _classroomService;
        private readonly IDataProtector _stateProtector;
        private readonly IHttpClientFactory _httpClientFactory;
        private readonly IMemoryCache _cache;

        private const string FrontendUrl = "http://localhost:5173";

        private static readonly TimeSpan AssignmentCacheDuration =
            TimeSpan.FromMinutes(3);

        public GoogleClassroomController(
            SkwelaDbContext context,
            IConfiguration configuration,
            GoogleTokenProtectionService tokenProtection,
            GoogleClassroomService classroomService,
            IDataProtectionProvider protectionProvider,
            IHttpClientFactory httpClientFactory,
            IMemoryCache cache)
        {
            _context = context;
            _configuration = configuration;
            _tokenProtection = tokenProtection;
            _classroomService = classroomService;
            _httpClientFactory = httpClientFactory;
            _cache = cache;

            _stateProtector = protectionProvider.CreateProtector(
                "Skwela.GoogleClassroom.OAuthState.v1"
            );
        }

        // CONNECT GOOGLE CLASSROOM
        [Authorize]
        [HttpGet("connect")]
        public IActionResult Connect()
        {
            if (!TryGetUserId(out int userId))
                return Unauthorized();

            string? clientId = _configuration["Google:ClientId"];
            string? redirectUri = _configuration["Google:RedirectUri"];

            string[] scopes =
                _configuration.GetSection("Google:Scopes")
                    .Get<string[]>() ?? Array.Empty<string>();

            if (string.IsNullOrWhiteSpace(clientId) ||
                string.IsNullOrWhiteSpace(redirectUri) ||
                scopes.Length == 0)
            {
                return StatusCode(500, new
                {
                    message = "Google OAuth configuration is incomplete."
                });
            }

            var stateData = new OAuthState
            {
                UserId = userId,
                ExpiresAt = DateTimeOffset.UtcNow
                    .AddMinutes(10).ToUnixTimeSeconds()
            };

            string state = _stateProtector.Protect(
                JsonSerializer.Serialize(stateData)
            );

            string authorizationUrl =
                "https://accounts.google.com/o/oauth2/v2/auth" +
                $"?client_id={Uri.EscapeDataString(clientId)}" +
                $"&redirect_uri={Uri.EscapeDataString(redirectUri)}" +
                "&response_type=code" +
                "&access_type=offline" +
                "&prompt=select_account%20consent" +
                $"&scope={Uri.EscapeDataString(string.Join(" ", scopes))}" +
                $"&state={Uri.EscapeDataString(state)}";

            return Ok(new
            {
                authorizationUrl
            });
        }

        // GOOGLE OAUTH CALLBACK
        [AllowAnonymous]
        [HttpGet("callback")]
        public async Task<IActionResult> Callback(
            [FromQuery] string? code,
            [FromQuery] string? state,
            [FromQuery] string? error)
        {
            if (!string.IsNullOrEmpty(error))
            {
                return Redirect(
                    $"{FrontendUrl}/homepage?googleClassroom=denied"
                );
            }

            if (string.IsNullOrWhiteSpace(code) ||
                string.IsNullOrWhiteSpace(state))
            {
                return BadRequest("Invalid Google OAuth response.");
            }

            OAuthState? stateData;

            try
            {
                string protectedState = _stateProtector.Unprotect(state);

                stateData = JsonSerializer.Deserialize<OAuthState>(
                    protectedState
                );
            }
            catch
            {
                return BadRequest("Invalid or expired OAuth state.");
            }

            if (stateData == null ||
                stateData.UserId <= 0 ||
                stateData.ExpiresAt <
                DateTimeOffset.UtcNow.ToUnixTimeSeconds())
            {
                return BadRequest("OAuth state has expired.");
            }

            try
            {
                string? clientId = _configuration["Google:ClientId"];
                string? clientSecret = _configuration["Google:ClientSecret"];
                string? redirectUri = _configuration["Google:RedirectUri"];

                if (string.IsNullOrWhiteSpace(clientId) ||
                    string.IsNullOrWhiteSpace(clientSecret) ||
                    string.IsNullOrWhiteSpace(redirectUri))
                {
                    return Redirect(
                        $"{FrontendUrl}/homepage?googleClassroom=error"
                    );
                }

                var client = _httpClientFactory.CreateClient();

                // Exchange authorization code for tokens
                var tokenResponse = await client.PostAsync(
                    "https://oauth2.googleapis.com/token",
                    new FormUrlEncodedContent(
                        new Dictionary<string, string>
                        {
                            ["code"] = code,
                            ["client_id"] = clientId,
                            ["client_secret"] = clientSecret,
                            ["redirect_uri"] = redirectUri,
                            ["grant_type"] = "authorization_code"
                        }
                    )
                );

                if (!tokenResponse.IsSuccessStatusCode)
                {
                    return Redirect(
                        $"{FrontendUrl}/homepage?googleClassroom=error"
                    );
                }

                var tokenData =
                    await tokenResponse.Content.ReadFromJsonAsync<GoogleTokenResponse>();

                if (tokenData == null ||
                    string.IsNullOrWhiteSpace(tokenData.AccessToken))
                {
                    return Redirect(
                        $"{FrontendUrl}/homepage?googleClassroom=error"
                    );
                }

                // Get the selected Google account
                client.DefaultRequestHeaders.Authorization =
                    new AuthenticationHeaderValue(
                        "Bearer",
                        tokenData.AccessToken
                    );

                var profileResponse = await client.GetAsync(
                    "https://www.googleapis.com/oauth2/v2/userinfo"
                );

                if (!profileResponse.IsSuccessStatusCode)
                {
                    return Redirect(
                        $"{FrontendUrl}/homepage?googleClassroom=error"
                    );
                }

                var profile =
                    await profileResponse.Content.ReadFromJsonAsync<GoogleProfileResponse>();

                if (profile == null ||
                    string.IsNullOrWhiteSpace(profile.Email))
                {
                    return Redirect(
                        $"{FrontendUrl}/homepage?googleClassroom=error"
                    );
                }

                // Find only the connection belonging to this Skwela user
                var connection = await _context
                    .GoogleClassroomConnections
                    .FirstOrDefaultAsync(g =>
                        g.UserId == stateData.UserId
                    );

                string refreshToken = tokenData.RefreshToken ?? string.Empty;

                // Reuse an existing refresh token only when the
                // selected Google email matches the existing connection.
                if (string.IsNullOrWhiteSpace(refreshToken) &&
                    connection != null &&
                    string.Equals(
                        connection.GoogleEmail,
                        profile.Email,
                        StringComparison.OrdinalIgnoreCase
                    ))
                {
                    try
                    {
                        refreshToken = _tokenProtection.Unprotect(
                            connection.ProtectedRefreshToken
                        );
                    }
                    catch
                    {
                        refreshToken = string.Empty;
                    }
                }

                // Never reuse a refresh token from a different Google account.
                if (string.IsNullOrWhiteSpace(refreshToken))
                {
                    return Redirect(
                        $"{FrontendUrl}/homepage?googleClassroom=error"
                    );
                }

                if (connection == null)
                {
                    connection = new GoogleClassroomConnection
                    {
                        UserId = stateData.UserId,
                        CreatedAt = DateTime.UtcNow
                    };

                    _context.GoogleClassroomConnections.Add(connection);
                }

                connection.GoogleEmail = profile.Email;

                connection.ProtectedAccessToken =
                    _tokenProtection.Protect(tokenData.AccessToken);

                connection.ProtectedRefreshToken =
                    _tokenProtection.Protect(refreshToken);

                connection.TokenExpiresAtUtc =
                    DateTime.UtcNow.AddSeconds(tokenData.ExpiresIn);

                connection.UpdatedAt = DateTime.UtcNow;

                await _context.SaveChangesAsync();

                _cache.Remove(
                    $"GoogleClassroom_Assignments_{stateData.UserId}"
                );

                return Redirect(
                    $"{FrontendUrl}/homepage?googleClassroom=connected"
                );
            }
            catch
            {
                return Redirect(
                    $"{FrontendUrl}/homepage?googleClassroom=error"
                );
            }
        }

        // GET CONNECTION STATUS
        [Authorize]
        [HttpGet("status")]
        public async Task<IActionResult> GetStatus()
        {
            if (!TryGetUserId(out int userId))
                return Unauthorized();

            var connection = await _context
                .GoogleClassroomConnections
                .Where(g => g.UserId == userId)
                .Select(g => new
                {
                    g.GoogleEmail,
                    g.CreatedAt,
                    g.UpdatedAt
                })
                .FirstOrDefaultAsync();

            return Ok(new
            {
                connected = connection != null,
                connection
            });
        }

        // DISCONNECT GOOGLE CLASSROOM
        [Authorize]
        [HttpDelete("disconnect")]
        public async Task<IActionResult> Disconnect()
        {
            if (!TryGetUserId(out int userId))
                return Unauthorized();

            var connection = await _context
                .GoogleClassroomConnections
                .FirstOrDefaultAsync(g => g.UserId == userId);

            if (connection == null)
            {
                return Ok(new
                {
                    message = "Google Classroom is already disconnected."
                });
            }

            // Remove only this Skwela user's connection.
            _context.GoogleClassroomConnections.Remove(connection);

            await _context.SaveChangesAsync();

            // Clear only this user's cached assignments.
            _cache.Remove(
                $"GoogleClassroom_Assignments_{userId}"
            );

            return Ok(new
            {
                message = "Google Classroom disconnected successfully."
            });
        }

        // GET ACTIVE GOOGLE CLASSROOM COURSES
        [Authorize]
        [HttpGet("courses")]
        public async Task<IActionResult> GetCourses()
        {
            if (!TryGetUserId(out int userId))
                return Unauthorized();

            try
            {
                using var client =
                    await _classroomService.CreateAuthenticatedClientAsync(userId);

                if (client == null)
                {
                    return BadRequest(new
                    {
                        message = "Connect your Google Classroom account first."
                    });
                }

                var response = await client.GetAsync(
                    "https://classroom.googleapis.com/v1/courses?studentId=me&courseStates=ACTIVE"
                );

                if (!response.IsSuccessStatusCode)
                {
                    string details =
                        await response.Content.ReadAsStringAsync();

                    return StatusCode((int)response.StatusCode, new
                    {
                        message = "Unable to retrieve Google Classroom courses.",
                        details
                    });
                }

                var data =
                    await response.Content.ReadFromJsonAsync<JsonElement>();

                return Ok(data);
            }
            catch (Exception ex)
            {
                return StatusCode(500, new
                {
                    message = "An error occurred while retrieving courses.",
                    details = ex.Message
                });
            }
        }

        // GET PENDING ASSIGNMENTS
        [Authorize]
        [HttpGet("assignments")]
        public async Task<IActionResult> GetAssignments()
        {
            if (!TryGetUserId(out int userId))
                return Unauthorized();

            string cacheKey =
                $"GoogleClassroom_Assignments_{userId}";

            if (_cache.TryGetValue(cacheKey, out object? cachedAssignments))
            {
                return Ok(cachedAssignments);
            }

            try
            {
                using var client =
                    await _classroomService.CreateAuthenticatedClientAsync(userId);

                if (client == null)
                {
                    return BadRequest(new
                    {
                        message = "Connect your Google Classroom account first."
                    });
                }

                var assignments = new List<object>();
                int pendingCount = 0;

                var courses = new List<JsonElement>();
                string? coursePageToken = null;

                do
                {
                    string coursesUrl =
                        "https://classroom.googleapis.com/v1/courses" +
                        "?studentId=me&courseStates=ACTIVE&pageSize=100";

                    if (!string.IsNullOrEmpty(coursePageToken))
                    {
                        coursesUrl +=
                            $"&pageToken={Uri.EscapeDataString(coursePageToken)}";
                    }

                    var coursesResponse =
                        await client.GetAsync(coursesUrl);

                    if (!coursesResponse.IsSuccessStatusCode)
                    {
                        string details =
                            await coursesResponse.Content.ReadAsStringAsync();

                        return StatusCode(
                            (int)coursesResponse.StatusCode,
                            new
                            {
                                message = "Unable to retrieve Google Classroom courses.",
                                details
                            }
                        );
                    }

                    var coursesData =
                        await coursesResponse.Content.ReadFromJsonAsync<JsonElement>();

                    if (coursesData.TryGetProperty(
                        "courses", out var courseItems))
                    {
                        foreach (var course in courseItems.EnumerateArray())
                        {
                            courses.Add(course.Clone());
                        }
                    }

                    coursePageToken =
                        coursesData.TryGetProperty(
                            "nextPageToken", out var nextCoursePage)
                                ? nextCoursePage.GetString()
                                : null;

                } while (!string.IsNullOrEmpty(coursePageToken));

                foreach (var course in courses)
                {
                    string courseId =
                        course.TryGetProperty("id", out var id)
                            ? id.GetString() ?? string.Empty
                            : string.Empty;

                    string courseName =
                        course.TryGetProperty("name", out var name)
                            ? name.GetString() ?? "Unnamed course"
                            : "Unnamed course";

                    if (string.IsNullOrWhiteSpace(courseId))
                        continue;

                    string? courseworkPageToken = null;

                    do
                    {
                        string courseworkUrl =
                            "https://classroom.googleapis.com/v1/courses/" +
                            Uri.EscapeDataString(courseId) +
                            "/courseWork?courseWorkStates=PUBLISHED&pageSize=100";

                        if (!string.IsNullOrEmpty(courseworkPageToken))
                        {
                            courseworkUrl +=
                                $"&pageToken={Uri.EscapeDataString(courseworkPageToken)}";
                        }

                        var courseworkResponse =
                            await client.GetAsync(courseworkUrl);

                        if (!courseworkResponse.IsSuccessStatusCode)
                        {
                            string details =
                                await courseworkResponse.Content.ReadAsStringAsync();

                            return StatusCode(
                                (int)courseworkResponse.StatusCode,
                                new
                                {
                                    message = $"Unable to retrieve assignments for {courseName}.",
                                    details
                                }
                            );
                        }

                        var courseworkData =
                            await courseworkResponse.Content
                                .ReadFromJsonAsync<JsonElement>();

                        if (courseworkData.TryGetProperty(
                            "courseWork", out var coursework))
                        {
                            foreach (var item in coursework.EnumerateArray())
                            {
                                string courseworkId =
                                    item.TryGetProperty("id", out var workId)
                                        ? workId.GetString() ?? string.Empty
                                        : string.Empty;

                                if (string.IsNullOrWhiteSpace(courseworkId))
                                    continue;

                                string submissionUrl =
                                    "https://classroom.googleapis.com/v1/courses/" +
                                    Uri.EscapeDataString(courseId) +
                                    "/courseWork/" +
                                    Uri.EscapeDataString(courseworkId) +
                                    "/studentSubmissions?userId=me&pageSize=100";

                                var submissionResponse =
                                    await client.GetAsync(submissionUrl);

                                if (!submissionResponse.IsSuccessStatusCode)
                                {
                                    string details =
                                        await submissionResponse.Content.ReadAsStringAsync();

                                    return StatusCode(
                                        (int)submissionResponse.StatusCode,
                                        new
                                        {
                                            message = "Unable to check assignment submission status. Reconnect Google Classroom and grant the submission permission.",
                                            details
                                        }
                                    );
                                }

                                var submissionData =
                                    await submissionResponse.Content
                                        .ReadFromJsonAsync<JsonElement>();

                                if (!submissionData.TryGetProperty(
                                    "studentSubmissions", out var submissions))
                                {
                                    continue;
                                }

                                foreach (var submission in submissions.EnumerateArray())
                                {
                                    string status =
                                        submission.TryGetProperty(
                                            "state", out var submissionState)
                                                ? submissionState.GetString() ?? "UNKNOWN"
                                                : "UNKNOWN";

                                    bool isPending =
                                        status == "NEW" ||
                                        status == "CREATED" ||
                                        status == "RECLAIMED_BY_STUDENT";

                                    if (!isPending)
                                        continue;

                                    string statusLabel = status switch
                                    {
                                        "NEW" => "Not Started",
                                        "CREATED" => "Not Submitted",
                                        "RECLAIMED_BY_STUDENT" => "Reclaimed",
                                        _ => status
                                    };

                                    pendingCount++;

                                    assignments.Add(new
                                    {
                                        courseId,
                                        courseName,
                                        submissionStatus = status,
                                        statusLabel,
                                        isPending = true,
                                        isSubmitted = false,
                                        isReturned = false,
                                        assignment = item.Clone()
                                    });
                                }
                            }
                        }

                        courseworkPageToken =
                            courseworkData.TryGetProperty(
                                "nextPageToken", out var nextWorkPage)
                                    ? nextWorkPage.GetString()
                                    : null;

                    } while (!string.IsNullOrEmpty(courseworkPageToken));
                }

                var result = new
                {
                    totalAssignments = assignments.Count,
                    pendingAssignments = pendingCount,
                    assignments
                };

                _cache.Set(
                    cacheKey,
                    result,
                    AssignmentCacheDuration
                );

                return Ok(result);
            }
            catch (Exception ex)
            {
                return StatusCode(500, new
                {
                    message = "An error occurred while retrieving Google Classroom assignments.",
                    details = ex.Message
                });
            }
        }

        private bool TryGetUserId(out int userId)
        {
            string? id = User.FindFirstValue(
                ClaimTypes.NameIdentifier
            );

            return int.TryParse(id, out userId);
        }

        private class OAuthState
        {
            public int UserId { get; set; }
            public long ExpiresAt { get; set; }
        }

        private class GoogleTokenResponse
        {
            [JsonPropertyName("access_token")]
            public string AccessToken { get; set; } = string.Empty;

            [JsonPropertyName("refresh_token")]
            public string? RefreshToken { get; set; }

            [JsonPropertyName("expires_in")]
            public int ExpiresIn { get; set; }
        }

        private class GoogleProfileResponse
        {
            [JsonPropertyName("email")]
            public string Email { get; set; } = string.Empty;
        }
    }
}
