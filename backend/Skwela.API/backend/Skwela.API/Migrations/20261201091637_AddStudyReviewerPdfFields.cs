using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Skwela.API.Migrations
{
    /// <inheritdoc />
    public partial class AddStudyReviewerPdfFields : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "PdfFileName",
                table: "StudyReviewers",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "PdfStoragePath",
                table: "StudyReviewers",
                type: "nvarchar(max)",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "PdfFileName",
                table: "StudyReviewers");

            migrationBuilder.DropColumn(
                name: "PdfStoragePath",
                table: "StudyReviewers");
        }
    }
}
