# Skwela Ta

## Run the application

1. Run `npm install`.
2. Start the backend with `dotnet run --project backend\Skwela.API\Skwela.API.csproj --launch-profile http`.
3. In another terminal, run `npm run dev`.
4. Open the local URL printed by Vite.

The frontend connects to the backend health endpoint at
`http://localhost:5208/api/test`. Set `VITE_API_URL` to override the API base
URL (including `/api`). The app checks this endpoint on startup and shows the
backend connection status. When running with the `http` launch profile, the
OpenAPI document is available at `http://localhost:5208/openapi/v1.json`.
App accounts and tasks are still stored in browser local storage.
Account passwords are stored as salted PBKDF2 hashes. Clearing browser data
removes local accounts and tasks. This local-only authentication is suitable
for a demo, not production.
