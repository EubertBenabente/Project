
using Microsoft.EntityFrameworkCore;
using Skwela.API.Data;
using Skwela.API.Services;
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

            if (connection.TokenExpiresAtUtc >
                DateTime.UtcNow.AddMinutes(5))
            {
                return _protection.Unprotect(
                    connection.ProtectedAccessToken);
            }

            string refreshToken = _protection.Unprotect(
                connection.ProtectedRefreshToken);

            var client = _httpClientFactory.CreateClient();

            var response = await client.PostAsync(
                "https://oauth2.googleapis.com/token",
                new FormUrlEncodedContent(
                    new Dictionary<string, string>
                    {
                        ["client_id"] = _configuration["Google:ClientId"]!,
                        ["client_secret"] = _configuration["Google:ClientSecret"]!,
                        ["refresh_token"] = refreshToken,
                        ["grant_type"] = "refresh_token"
                    }));

            if (!response.IsSuccessStatusCode)
                throw new InvalidOperationException(
                    "Google authentication expired. Please reconnect your account.");

            var tokenData = await response.Content
                .ReadFromJsonAsync<RefreshTokenResponse>();

            if (tokenData == null ||
                string.IsNullOrWhiteSpace(tokenData.AccessToken))
                throw new InvalidOperationException(
                    "Google did not return a valid access token.");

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
            string? accessToken = await GetAccessTokenAsync(userId);

            if (accessToken == null)
                return null;

            var client = _httpClientFactory.CreateClient();

            client.DefaultRequestHeaders.Authorization =
                new AuthenticationHeaderValue(
                    "Bearer", accessToken);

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
