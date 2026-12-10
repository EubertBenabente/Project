IF OBJECT_ID(N'[__EFMigrationsHistory]') IS NULL
BEGIN
    CREATE TABLE [__EFMigrationsHistory] (
        [MigrationId] nvarchar(150) NOT NULL,
        [ProductVersion] nvarchar(32) NOT NULL,
        CONSTRAINT [PK___EFMigrationsHistory] PRIMARY KEY ([MigrationId])
    );
END;
GO

BEGIN TRANSACTION;
GO

CREATE TABLE [Users] (
    [Id] int NOT NULL IDENTITY,
    [FullName] nvarchar(100) NOT NULL,
    [Email] nvarchar(150) NOT NULL,
    [PasswordHash] nvarchar(max) NOT NULL,
    [CreatedAt] datetime2 NOT NULL,
    CONSTRAINT [PK_Users] PRIMARY KEY ([Id])
);
GO

CREATE UNIQUE INDEX [IX_Users_Email] ON [Users] ([Email]);
GO

INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
VALUES (N'20261129163147_CreateUsersTable', N'8.0.22');
GO

COMMIT;
GO

BEGIN TRANSACTION;
GO

CREATE TABLE [GoogleClassroomConnections] (
    [Id] int NOT NULL IDENTITY,
    [UserId] int NOT NULL,
    [GoogleEmail] nvarchar(255) NOT NULL,
    [ProtectedAccessToken] nvarchar(max) NOT NULL,
    [ProtectedRefreshToken] nvarchar(max) NOT NULL,
    [TokenExpiresAtUtc] datetime2 NOT NULL,
    [CreatedAt] datetime2 NOT NULL,
    [UpdatedAt] datetime2 NOT NULL,
    CONSTRAINT [PK_GoogleClassroomConnections] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_GoogleClassroomConnections_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE CASCADE
);
GO

CREATE UNIQUE INDEX [IX_GoogleClassroomConnections_UserId] ON [GoogleClassroomConnections] ([UserId]);
GO

INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
VALUES (N'20261130094713_AddGoogleClassroomConnection', N'8.0.22');
GO

COMMIT;
GO

BEGIN TRANSACTION;
GO

CREATE TABLE [GwaRecords] (
    [Id] int NOT NULL IDENTITY,
    [UserId] int NOT NULL,
    [Semester] nvarchar(50) NOT NULL,
    [GWA] decimal(4,2) NOT NULL,
    [CreatedAt] datetime2 NOT NULL,
    CONSTRAINT [PK_GwaRecords] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_GwaRecords_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE CASCADE
);
GO

CREATE TABLE [GwaSubjects] (
    [Id] int NOT NULL IDENTITY,
    [GwaRecordId] int NOT NULL,
    [SubjectName] nvarchar(150) NOT NULL,
    [Units] decimal(4,2) NOT NULL,
    [Grade] decimal(4,2) NOT NULL,
    CONSTRAINT [PK_GwaSubjects] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_GwaSubjects_GwaRecords_GwaRecordId] FOREIGN KEY ([GwaRecordId]) REFERENCES [GwaRecords] ([Id]) ON DELETE CASCADE
);
GO

CREATE INDEX [IX_GwaRecords_UserId] ON [GwaRecords] ([UserId]);
GO

CREATE INDEX [IX_GwaSubjects_GwaRecordId] ON [GwaSubjects] ([GwaRecordId]);
GO

INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
VALUES (N'20261130161345_AddGwaRecordsAndSubjects', N'8.0.22');
GO

COMMIT;
GO

BEGIN TRANSACTION;
GO

CREATE TABLE [StudyFiles] (
    [Id] int NOT NULL IDENTITY,
    [UserId] int NOT NULL,
    [FileName] nvarchar(255) NOT NULL,
    [ContentType] nvarchar(100) NOT NULL,
    [FileSize] bigint NOT NULL,
    [StoragePath] nvarchar(max) NOT NULL,
    [UploadedAt] datetime2 NOT NULL,
    CONSTRAINT [PK_StudyFiles] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_StudyFiles_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE CASCADE
);
GO

CREATE TABLE [StudyQuizzes] (
    [Id] int NOT NULL IDENTITY,
    [UserId] int NOT NULL,
    [StudyFileId] int NULL,
    [SourceName] nvarchar(255) NOT NULL,
    [Format] nvarchar(50) NOT NULL,
    [Difficulty] nvarchar(50) NOT NULL,
    [QuestionCount] int NOT NULL,
    [QuestionsJson] nvarchar(max) NOT NULL,
    [CreatedAt] datetime2 NOT NULL,
    CONSTRAINT [PK_StudyQuizzes] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_StudyQuizzes_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE CASCADE
);
GO

CREATE TABLE [StudyReviewers] (
    [Id] int NOT NULL IDENTITY,
    [UserId] int NOT NULL,
    [StudyFileId] int NULL,
    [Title] nvarchar(255) NOT NULL,
    [SectionsJson] nvarchar(max) NOT NULL,
    [CreatedAt] datetime2 NOT NULL,
    CONSTRAINT [PK_StudyReviewers] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_StudyReviewers_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE CASCADE
);
GO

CREATE TABLE [StudyQuizAttempts] (
    [Id] int NOT NULL IDENTITY,
    [UserId] int NOT NULL,
    [StudyQuizId] int NOT NULL,
    [Score] int NOT NULL,
    [TotalQuestions] int NOT NULL,
    [AnswersJson] nvarchar(max) NOT NULL,
    [CompletedAt] datetime2 NOT NULL,
    CONSTRAINT [PK_StudyQuizAttempts] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_StudyQuizAttempts_StudyQuizzes_StudyQuizId] FOREIGN KEY ([StudyQuizId]) REFERENCES [StudyQuizzes] ([Id]) ON DELETE CASCADE,
    CONSTRAINT [FK_StudyQuizAttempts_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id])
);
GO

CREATE INDEX [IX_StudyFiles_UserId] ON [StudyFiles] ([UserId]);
GO

CREATE INDEX [IX_StudyQuizAttempts_StudyQuizId] ON [StudyQuizAttempts] ([StudyQuizId]);
GO

CREATE INDEX [IX_StudyQuizAttempts_UserId] ON [StudyQuizAttempts] ([UserId]);
GO

CREATE INDEX [IX_StudyQuizzes_UserId] ON [StudyQuizzes] ([UserId]);
GO

CREATE INDEX [IX_StudyReviewers_UserId] ON [StudyReviewers] ([UserId]);
GO

INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
VALUES (N'20261130171637_AddStudyTables', N'8.0.22');
GO

COMMIT;
GO

BEGIN TRANSACTION;
GO

ALTER TABLE [StudyReviewers] ADD [PdfFileName] nvarchar(max) NULL;
GO

ALTER TABLE [StudyReviewers] ADD [PdfStoragePath] nvarchar(max) NULL;
GO

INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
VALUES (N'20261201091637_AddStudyReviewerPdfFields', N'8.0.22');
GO

COMMIT;
GO

BEGIN TRANSACTION;
GO

ALTER TABLE [Users] ADD [PasswordResetTokenExpiry] datetime2 NULL;
GO

ALTER TABLE [Users] ADD [PasswordResetTokenHash] nvarchar(64) NULL;
GO

INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
VALUES (N'20261204184216_AddPasswordResetFields', N'8.0.22');
GO

COMMIT;
GO

BEGIN TRANSACTION;
GO

ALTER TABLE [Users] ADD [PasswordResetCodeAttempts] int NOT NULL DEFAULT 0;
GO

ALTER TABLE [Users] ADD [PasswordResetCodeExpiry] datetime2 NULL;
GO

ALTER TABLE [Users] ADD [PasswordResetCodeHash] nvarchar(64) NULL;
GO

ALTER TABLE [Users] ADD [PasswordResetCodeLastSentAt] datetime2 NULL;
GO

INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
VALUES (N'20261204191918_AddPasswordResetCodeFields', N'8.0.22');
GO

COMMIT;
GO

