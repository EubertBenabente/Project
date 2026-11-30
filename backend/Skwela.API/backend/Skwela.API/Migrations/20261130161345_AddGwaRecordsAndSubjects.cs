using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Skwela.API.Migrations
{
    /// <inheritdoc />
    public partial class AddGwaRecordsAndSubjects : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "GwaRecords",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    UserId = table.Column<int>(type: "int", nullable: false),
                    Semester = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    GWA = table.Column<decimal>(type: "decimal(4,2)", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_GwaRecords", x => x.Id);
                    table.ForeignKey(
                        name: "FK_GwaRecords_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "GwaSubjects",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    GwaRecordId = table.Column<int>(type: "int", nullable: false),
                    SubjectName = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    Units = table.Column<decimal>(type: "decimal(4,2)", nullable: false),
                    Grade = table.Column<decimal>(type: "decimal(4,2)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_GwaSubjects", x => x.Id);
                    table.ForeignKey(
                        name: "FK_GwaSubjects_GwaRecords_GwaRecordId",
                        column: x => x.GwaRecordId,
                        principalTable: "GwaRecords",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_GwaRecords_UserId",
                table: "GwaRecords",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_GwaSubjects_GwaRecordId",
                table: "GwaSubjects",
                column: "GwaRecordId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "GwaSubjects");

            migrationBuilder.DropTable(
                name: "GwaRecords");
        }
    }
}
