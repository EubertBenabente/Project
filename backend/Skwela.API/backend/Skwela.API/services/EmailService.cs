
using System;
using System.Net;
using System.Net.Mail;
using System.Threading.Tasks;
using Microsoft.Extensions.Configuration;

namespace Skwela.API.Services
{
    public interface IEmailService
    {
        Task SendPasswordResetCodeEmailAsync(
            string email,
            string fullName,
            string verificationCode
        );
    }

    public class EmailService : IEmailService
    {
        private readonly IConfiguration _configuration;

        public EmailService(IConfiguration configuration)
        {
            _configuration = configuration;
        }

        public async Task SendPasswordResetCodeEmailAsync(
            string email,
            string fullName,
            string verificationCode
        )
        {
            string host =
                _configuration["EMAIL_HOST"]
                ?? throw new InvalidOperationException(
                    "EMAIL_HOST is not configured."
                );

            string username =
                _configuration["EMAIL_USERNAME"]
                ?? throw new InvalidOperationException(
                    "EMAIL_USERNAME is not configured."
                );

            string password =
                _configuration["EMAIL_PASSWORD"]
                ?? throw new InvalidOperationException(
                    "EMAIL_PASSWORD is not configured."
                );

            string from =
                _configuration["EMAIL_FROM"]
                ?? username;

            int port = int.TryParse(
                _configuration["EMAIL_PORT"],
                out int configuredPort
            )
                ? configuredPort
                : 587;

            string safeName = WebUtility.HtmlEncode(
                string.IsNullOrWhiteSpace(fullName)
                    ? "Skwela User"
                    : fullName
            );

            string safeCode = WebUtility.HtmlEncode(
                verificationCode
            );

            using var message = new MailMessage
            {
                From = new MailAddress(from, "Skwela"),
                Subject = "Your Skwela Password Reset Code",
                IsBodyHtml = true,
                Body = $@"
                    <!DOCTYPE html>
                    <html>
                    <body style='font-family: Arial, sans-serif; color: #333; line-height: 1.6; background-color: #f5f7fb; padding: 20px;'>

                        <div style='max-width: 560px; margin: 30px auto; padding: 35px; background-color: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px;'>

                            <h2 style='color: #2563eb; text-align: center;'>
                                Skwela Password Reset
                            </h2>

                            <p>Hello {safeName},</p>

                            <p>
                                We received a request to reset your Skwela account password.
                                Use the verification code below to continue.
                            </p>

                            <div style='text-align: center; margin: 30px 0; padding: 20px; background-color: #eff6ff; border-radius: 10px;'>

                                <p style='margin: 0 0 10px; color: #64748b; font-size: 13px;'>
                                    YOUR VERIFICATION CODE
                                </p>

                                <h1 style='margin: 0; color: #2563eb; font-size: 36px; letter-spacing: 10px;'>
                                    {safeCode}
                                </h1>

                            </div>

                            <p>
                                This verification code will expire in 5 minutes.
                            </p>

                            <p>
                                Do not share this code with anyone.
                            </p>

                            <p>
                                If you did not request a password reset,
                                you can safely ignore this email.
                            </p>

                            <p>
                                Regards,<br />
                                Skwela Team
                            </p>

                        </div>

                    </body>
                    </html>"
            };

            message.To.Add(email);

            using var smtpClient = new SmtpClient(host, port)
            {
                Credentials = new NetworkCredential(
                    username,
                    password
                ),
                EnableSsl = true,
                DeliveryMethod = SmtpDeliveryMethod.Network,
                UseDefaultCredentials = false
            };

            await smtpClient.SendMailAsync(message);
        }
    }
}
