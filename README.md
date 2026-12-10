# Skwela Ta

Skwela is a student productivity app with a React/Vite frontend and an
ASP.NET Core Web API. The API uses SQL Server for account and study data.
Some features can also connect to OpenRouter, Google Classroom, and an SMTP
email provider.

## Repository layout

- `src/` — React frontend.
- `backend\Skwela.API\backend\Skwela.API\` — ASP.NET Core API, EF Core
  migrations, and SQL migration script.
- `public/` — frontend static assets.

## Prerequisites

- Git
- Node.js 20.19+ or 22.12+ and npm (required by the Vite version in this repo)
- .NET 8 SDK
- A reachable SQL Server instance (LocalDB, SQL Server Express, or another
  SQL Server instance)

Check the installed tools:

```powershell
node --version
npm --version
dotnet --list-sdks
```

## Configure the backend

The backend project is nested at
`backend\Skwela.API\backend\Skwela.API`. Create a `.env` file in that directory.
The file is ignored by Git; do not commit secrets.

At minimum, configure the database connection and JWT signing key:

```dotenv
ConnectionStrings__DefaultConnection=Server=localhost;Database=Skwela;Trusted_Connection=True;TrustServerCertificate=True
Jwt__Key=replace_with_a_long_random_secret_at_least_32_characters
```

Change the connection string to match your SQL Server setup. For SQL Server
Express, for example, use `Server=localhost\SQLEXPRESS;...`. The configured SQL
login needs permission to create the database and apply schema changes, or the
database must already exist. The JWT key must be a private, randomly generated
secret; never use the example value outside local development.

The API reads its JWT issuer and audience from
`appsettings.json`. They can be overridden with `Jwt__Issuer` and
`Jwt__Audience` in `.env` if needed.

### Optional integrations

Add these values to the same backend `.env` file only if you use the related
features:

| Variables | Used for |
| --- | --- |
| `OPENROUTER_API_KEY` | AI study tools and AI schedule import |
| `Google__ClientId`, `Google__ClientSecret`, `Google__RedirectUri` | Google Classroom OAuth; configure the redirect URI in your Google OAuth client too |
| `Frontend__Url` | Frontend URL used after Google Classroom authorization; defaults to `http://localhost:5173` |
| `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USERNAME`, `EMAIL_PASSWORD` | Sending password reset emails |
| `EMAIL_FROM` | Optional sender address; defaults to `EMAIL_USERNAME` |

`EMAIL_PORT` defaults to `587`. Keep API keys, OAuth secrets, SMTP credentials,
and signing keys out of source control.

## Create or update the database

From the backend project directory, restore dependencies and apply the EF Core
migrations:

```powershell
cd backend\Skwela.API\backend\Skwela.API
dotnet restore
dotnet ef database update
```

If `dotnet ef` is not installed, install the EF Core 8 command-line tool:

```powershell
dotnet tool install --global dotnet-ef --version 8.0.22
```

The migration command creates the database if it does not exist and the SQL
login has permission, then applies pending migrations. The checked-in
`Skwela_Migrations.sql` is also available for administrators who need to review
or apply the schema script manually.

## Run the application

Open two terminals from the repository root.

### Terminal 1: backend

```powershell
cd backend\Skwela.API\backend\Skwela.API
dotnet run --launch-profile http
```

The backend listens at `http://localhost:5000`.

### Terminal 2: frontend

```powershell
npm ci
npm run dev
```

Vite serves the frontend at `http://localhost:5173` (the configured port is
strict, so the development server exits if that port is already in use).

The frontend connects to `http://localhost:5000` by default. To use a different
API base URL, create a `.env.local` file in the repository root:

```dotenv
VITE_API_BASE_URL=http://localhost:5000
```

Set this to the API origin only; frontend API requests add paths such as
`/api/Auth/login`. Restart Vite after changing environment variables. Variables
prefixed with `VITE_` are included in the frontend build, so do not put secrets
in them.

## Verify the setup

- API health check: `http://localhost:5000/api/test`
- Database connectivity check: `http://localhost:5000/api/test-db`
- Swagger UI (Development environment): `http://localhost:5000/swagger`

If the database check fails, confirm that SQL Server is running, the database
connection string is correct, and the database migrations have been applied.

## Build and lint

Run these commands from the repository root:

```powershell
npm run lint
npm run build
```

Build the backend from its project directory:

```powershell
cd backend\Skwela.API\backend\Skwela.API
dotnet build
```

## Troubleshooting

- **API is unreachable:** Confirm the backend is running on port `5000` and
  `VITE_API_BASE_URL` points to that API origin.
- **Database connection or migration errors:** Check the SQL Server instance
  name, authentication mode, database permissions, and `ConnectionStrings__DefaultConnection`.
- **Missing JWT signing key:** Set `Jwt__Key` in the backend `.env` file.
- **CORS errors:** The API allows the local Vite origin `http://localhost:5173`.
  If you change the frontend origin, update the API CORS policy in
  `Program.cs` as well.
- **AI features report a missing API key:** Set `OPENROUTER_API_KEY` in the
  backend `.env` file and restart the API.
- **Google Classroom or password reset email does not work:** Configure the
  matching optional OAuth or SMTP settings above.

## Local data and authentication

Account registration and login use the backend API. The frontend stores the
signed-in session and token in browser storage. Guest data and several
user-specific features, such as schedules and tasks, are also stored in browser
storage on the current device.
