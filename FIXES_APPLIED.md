# RAMA Ride — Local setup and fixes

## Administrator access

The dedicated Admin page is `/admin-login`.
The server-only credentials are configured in `server/.env`:

- `ADMIN_EMAIL=admin@ramaride.com`
- `ADMIN_PASSWORD=AdminRamaRide2026!`

These credentials are checked only by `POST /api/admin/login`. Normal user sign-in and registration reject the reserved Admin email/password. Admin dashboard and admin operations API routes remain protected by the Admin role.

Do not copy the Admin credentials into `client/.env` or commit `server/.env` to a public repository.

## Driver registration and theme

Driver registration submits to `POST /api/driver/register`; successful registration stores the returned token and opens the Driver workspace. Client-side checks now validate password confirmation and required uploads, limit uploaded files to 2 MB, and show a clear API connection error. Driver registration styles follow the saved `rama_theme` preference (light/dark).

## Run on Windows

1. Start MySQL and make sure the `rama_ride` database/schema is imported.
2. In a terminal:
   `cd server`
   `npm install`
   `npm run dev`
3. In another terminal:
   `cd client`
   `npm install`
   `npm run dev`
4. Open the Vite URL shown in the client terminal (normally `http://localhost:5173`).
5. Open `/admin-login` for the dedicated Admin sign-in.

If the project is already installed, restart the API after changing `server/.env` so the Admin account is seeded/updated in MySQL.

## Verification

`node --check server/src/index.js` passes. A production Vite build could not be verified in this Linux packaging environment because the uploaded `node_modules` contains no Linux Rollup optional binary; run `npm install` on Windows before `npm run build`.


## 2026-12-22 maintenance pass

- Added a flex-based application shell so short pages keep the footer at the bottom without covering page content.
- Standardized the Driver registration page with the same split auth layout used by the other registration pages.
- Normalized the Create Driver Account button dimensions in both the Admin form and Driver registration form.
- Restricted `/api/reviews` to authenticated passengers, drivers, and admins: Admin sees all reviews; a passenger sees reviews they authored; a driver sees reviews addressed to their driver account. Added a private My reviews view in the Driver workspace.
- Added clearer backend responses/logging for missing database tables/columns, oversized uploads, malformed JSON, duplicate records, and MySQL connectivity errors.
- Added startup checks for registration/workspace tables and an idempotent SQL migration at `server/sql/migrations/2026_12_22_registration_schema_fixes.sql`.

Validation performed: Node syntax checks passed for the backend entry and database module. A full Vite production build and live MySQL registration tests could not be run in this environment because frontend dependencies and a MySQL server were unavailable. Apply the SQL migration in phpMyAdmin before testing Investor/Driver registration.
