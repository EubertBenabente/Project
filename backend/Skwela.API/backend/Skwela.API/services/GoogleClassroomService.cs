
using Microsoft.EntityFrameworkCore;
using Skwela.API.Data;
using System.Net.Http.Headers;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Skwela.API.Services
{
    public class GoogleClassroomService
    {
        private readonly SkwelaDbContext _context;
        private readonly GoogleTokenProtectionService _protection;
        private readonly IHttpClientFactory _httpClientFactory;
        private readonly IConfiguration _configuration;

        public GoogleClassroomService(
            SkwelaDbContext context,
            GoogleTokenProtectionService protection,
            IHttpClientFactory httpClientFactory,
            IConfiguration configuration)
        {
            _context = context;
            _protection = protection;
            _httpClientFactory = httpClientFactory;
            _configuration = configuration;
        }

        public async Task<string?> GetAccessTokenAsync(int userId)
        {
            var connection = await _context.GoogleClassroomConnections
                .FirstOrDefaultAsync(g => g.UserId == userId);

            if (connection == null)
                return null;

            // Reuse the current access token if it is still valid.
            if (connection.TokenExpiresAtUtc >
                DateTime.UtcNow.AddMinutes(5))
            {
                try
                {
                    return _protection.Unprotect(
                        connection.ProtectedAccessToken);
                }
                catch
                {
                    throw new InvalidOperationException(
                        "Unable to decrypt your Google access token. Please reconnect Google Classroom.");
                }
            }

            // Validate OAuth configuration.
            string? clientId = _configuration["Google:ClientId"];
            string? clientSecret = _configuration["Google:ClientSecret"];

            if (string.IsNullOrWhiteSpace(clientId) ||
                string.IsNullOrWhiteSpace(clientSecret))
            {
                throw new InvalidOperationException(
                    "Google OAuth client configuration is missing.");
            }

            // Decrypt the stored refresh token.
            string refreshToken;

            try
            {
                refreshToken = _protection.Unprotect(
                    connection.ProtectedRefreshToken);
            }
            catch
            {
                throw new InvalidOperationException(
                    "Unable to decrypt your Google refresh token. Please reconnect Google Classroom.");
            }

            if (string.IsNullOrWhiteSpace(refreshToken))
            {
                throw new InvalidOperationException(
                    "Your Google refresh token is missing. Please reconnect Google Classroom.");
            }

            using var client = _httpClientFactory.CreateClient();

            using var requestContent = new FormUrlEncodedContent(
                new Dictionary<string, string>
                {
                    ["client_id"] = clientId,
                    ["client_secret"] = clientSecret,
                    ["refresh_token"] = refreshToken,
                    ["grant_type"] = "refresh_token"
                });

            using var response = await client.PostAsync(
                "https://oauth2.googleapis.com/token",
                requestContent);

            string responseBody =
                await response.Content.ReadAsStringAsync();

            // Report Google's actual OAuth error.
            if (!response.IsSuccessStatusCode)
            {
                string googleError = "unknown_error";
                string errorDescription =
                    "Google rejected the token refresh request.";

                try
                {
                    using var document =
                        JsonDocument.Parse(responseBody);

                    var root = document.RootElement;

                    if (root.TryGetProperty("error", out var error))
                    {
                        googleError = error.GetString()
                            ?? googleError;
                    }

                    if (root.TryGetProperty(
                        "error_description", out var description))
                    {
                        errorDescription = description.GetString()
                            ?? errorDescription;
                    }
                }
                catch
                {
                    errorDescription =
                        "Google returned an unreadable error response.";
                }

                throw new InvalidOperationException(
                    $"Google token refresh failed. " +
                    $"HTTP {(int)response.StatusCode}. " +
                    $"Error: {googleError}. " +
                    $"Details: {errorDescription}");
            }

            RefreshTokenResponse? tokenData;

            try
            {
                tokenData = JsonSerializer.Deserialize<RefreshTokenResponse>(
                    responseBody);
            }
            catch
            {
                throw new InvalidOperationException(
                    "Google returned an invalid token response.");
            }

            if (tokenData == null ||
                string.IsNullOrWhiteSpace(tokenData.AccessToken) ||
                tokenData.ExpiresIn <= 0)
            {
                throw new InvalidOperationException(
                    "Google did not return a valid access token.");
            }

            // Store the refreshed access token.
            connection.ProtectedAccessToken =
                _protection.Protect(tokenData.AccessToken);

            connection.TokenExpiresAtUtc =
                DateTime.UtcNow.AddSeconds(tokenData.ExpiresIn);

            connection.UpdatedAt = DateTime.UtcNow;

            await _context.SaveChangesAsync();

            return tokenData.AccessToken;
        }

        public async Task<HttpClient?> CreateAuthenticatedClientAsync(
            int userId)
        {
            string? accessToken =
                await GetAccessTokenAsync(userId);

            if (string.IsNullOrWhiteSpace(accessToken))
                return null;

            var client = _httpClientFactory.CreateClient();

            client.DefaultRequestHeaders.Authorization =
                new AuthenticationHeaderValue(
                    "Bearer",
                    accessToken);

            return client;
        }

        private class RefreshTokenResponse
        {
            [JsonPropertyName("access_token")]
            public string AccessToken { get; set; } = string.Empty;

            [JsonPropertyName("expires_in")]
            public int ExpiresIn { get; set; }
        }
    }
}
