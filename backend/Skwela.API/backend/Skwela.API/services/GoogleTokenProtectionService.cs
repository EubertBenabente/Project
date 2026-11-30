
using Microsoft.AspNetCore.DataProtection;

namespace Skwela.API.Services
{
    public class GoogleTokenProtectionService
    {
        private readonly IDataProtector _protector;

        public GoogleTokenProtectionService(
            IDataProtectionProvider provider)
        {
            _protector = provider.CreateProtector(
                "Skwela.GoogleClassroom.Tokens.v1"
            );
        }

        public string Protect(string token)
        {
            return _protector.Protect(token);
        }

        public string Unprotect(string protectedToken)
        {
            return _protector.Unprotect(protectedToken);
        }
    }
}
