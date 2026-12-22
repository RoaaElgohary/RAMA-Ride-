# RAMA Ride — React + Express + MySQL

RAMA Ride is a responsive transport discovery and seat-booking app built with React, Vite, Express, Node.js and MySQL. The interface keeps the existing calm teal identity (`#149a8a` / `#0f766e`) and supports light and dark themes.

## Account roles
- **Student** and **Public User:** browse trips, reserve seats, view bookings/tickets, manage profiles and submit reviews. Only Students receive the student loyalty discount.
- **Project team sign-in:** the account chooser offers Investor sign-in and Driver sign-in. Driver registration is not shown on the sign-in chooser. Employee access is not shown in the public account chooser.
- **Investor:** Financial Investor and Vehicle / Bus Owner Investor have separate dashboard sections. Applications remain pending until Admin reviews them. Financial reports require both approval and an explicit financial-access permission.
- **Admin:** uses `/admin-login`; can create employee accounts, approve/reject investors, grant/revoke financial access, review platform analytics, create/update trips, record expenses and message customers/team accounts.
- **Driver:** Driver is an option inside **Create an account** and opens the dedicated driver-registration form. Drivers submit identity and license documents, provide their own bus or subscribe to an available RAMA vehicle, manage trips and passenger check-in, review earnings, message Admin and submit support requests.

## Implemented workflows
- Multi-seat booking with server-side seat availability checks and student loyalty discount calculation.
- Cancellation requests are reviewed by Employee/Admin; seats are released only after approval.
- Admin analytics include paid revenue, recorded expenses, net profit (only when expense data exists), monthly revenue, booking trends, cancellation comparisons, popular routes and review feedback.
- Employee workspace includes operational KPIs, monthly booking chart, driver ratings, reviews labeled by driver and trip, cancellation requests, tasks and messaging with drivers/approved investors.
- Customer support messenger is available across customer pages: Student/Public User conversations go only to Admin. Admin has an inbox for Student, Public User, Employee and Investor accounts.
- Investor communication supports employee-started conversations and investor replies. Financial report access is checked by the backend, not only hidden in the UI.
- In-app trip reminders are generated for confirmed bookings with a trip date; the notification center displays them.
- Dark mode is available across account roles and preserves the teal brand colors.

## Database setup
1. Start MySQL from XAMPP and open `http://localhost/phpmyadmin`.
2. For a **new** database, import `server/sql/schema.sql` into a database named `rama_ride`, then run `server/sql/migrations/2026_11_11_operations_chat_notifications_seats.sql` once. The base schema already contains the driver and public-destination structures; the operations migration adds Employee, trip dates, booking seats, investor permissions, notifications, expenses, tasks, cancellations and support-chat tables. Then apply `2026_12_05_driver_module.sql` to add driver profiles, vehicle subscriptions, trip lifecycle, earnings and driver support/chat data. Finally apply `2026_12_05_investor_profiles.sql` to add investor personal profiles, financial investment details and multiple vehicle records.
3. For an **existing** older database, back it up first. Apply only migrations that have not already been applied, in this order:
   - `server/sql/migrations/2026_11_09_driver_bus_auth.sql` (only if the driver/bus migration has not already been applied)
   - `server/sql/migrations/2026_11_11_public_user_and_trip_discovery.sql` (only if the Public User/trip-discovery migration has not already been applied)
   - `server/sql/migrations/2026_11_11_operations_chat_notifications_seats.sql`
   - `server/sql/migrations/2026_12_05_driver_module.sql` (Driver Module migration; apply after the prior migrations)
   - `server/sql/migrations/2026_12_05_investor_profiles.sql` (Investor profile and vehicle details; apply after the prior migrations)

Do not re-run migrations that have already been applied. Check your database version supports `ADD COLUMN IF NOT EXISTS` and window functions used in the migration.

## Environment
This source bundle intentionally excludes private `.env` files. Copy each `.env.example` to `.env` and enter your own local values.

Set a dedicated `ADMIN_EMAIL` and a strong private `ADMIN_PASSWORD` in `server/.env`. Never put administrator credentials in source files, screenshots, or shared archives. Keep `server/.env` private. The server loads that file by its own file location, not by the terminal's current directory.

The backend creates only the configured Admin account. Both the Admin email and the configured Admin password are reserved: neither can be used by passenger, investor, driver or employee accounts during registration, and the Admin password is rejected by every non-admin sign-in route. Admin sign-in uses its own `/api/admin/login` endpoint and the separate Admin sign-in page. Regular registration cannot create Admin or Employee accounts. If the configured email already belongs to a non-admin account, startup stops rather than granting privileges. The password is stored as a hash in MySQL.

The frontend API setting in `client/.env` is:

```env
VITE_API_URL=http://localhost:5000/api
```

## Install and run (Windows)
Open PowerShell in the project root:

```powershell
npm.cmd install
npm.cmd install --prefix client
npm.cmd install --prefix server
npm.cmd run dev
```

If the root `concurrently` package is not installed, run the two processes in separate terminals:

```powershell
# Terminal 1
npm.cmd run server

# Terminal 2
npm.cmd run client
```

- React app: `http://localhost:5173`
- API health check: `http://localhost:5000/api/health`

The health check should return `MySQL connected`.

## Important limitations / testing notes
- No live payment gateway is connected. Cash/Vodafone Cash are payment preferences; only records explicitly marked `Paid` count as revenue.
- Driver QR check-in supports camera scanning in browsers with the BarcodeDetector API, with manual booking-code entry as a fallback.
- Driver-to-Admin chat and driver support requests use separate driver-module endpoints; they are not included in the general customer support inbox.
- Complaints/ticket escalation, employee task assignment UI, full CRUD for every user/driver/university, and demand-target configuration are not complete.
- Investor registration now saves personal details, CV, financial investment terms, and one or more vehicle records through a transaction. Vehicle photos and CVs are sent as base64 data URLs; keep uploads small and restrict database/backups access because these records include identity and vehicle-license information.
- Reminder notifications are in-app only; email/push delivery is not configured. Trips need a valid `trip_date`.
- Net profit is paid revenue minus actual expenses entered by Admin. It remains unavailable if no expense records exist.
- MySQL migration/API behavior must be tested against the local database before using real accounts or bookings. The local `.env` uses the common XAMPP `root` account with an empty password; adjust it if your MySQL setup differs.


## Latest fixes: sign-in, trips, and dark mode
- The public trip list now returns all configured trips (not only rows whose `is_public` flag is set), and the seven built-in sample routes are re-enabled when the API starts.
- Sign-in begins at `/access`: User (Student/Public User) or Project Team (Investor/Driver). Admin sign-in remains separate at `/admin-login`.
- Admins can create driver sign-in credentials in **Manage trips**. A driver can sign in and use the floating Driver Inbox to reply to employee conversations. A full driver operations dashboard is intentionally not included.
- The API URL defaults to the same host used by the browser on port `5000`. If your backend runs elsewhere, set `VITE_API_URL` in `client/.env` (for example `http://127.0.0.1:5000/api`) and restart Vite.
- Network errors now display a clear message. Make sure MySQL is running and the API terminal reports `RAMA Ride API running ... (MySQL connected)` before opening the frontend.
- Dark mode uses a shared dark palette for navigation, cards, forms, tables, dialogs, and chat.

### Run locally on Windows
Open two terminals in the project folder:

Terminal 1:
```powershell
cd server
 copy .env.example .env
 npm install
 npm run dev
```

Terminal 2:
```powershell
cd client
 copy .env.example .env
 npm install
 npm run dev
```

Open the URL printed by Vite (normally `http://localhost:5173`). Configure the database credentials in `server/.env` before starting the API. Run the SQL schema and migrations documented above against the `rama_ride` database.


## Local environment setup (important)

1. Copy `server/.env.example` to `server/.env`.
2. Set your MySQL connection values and create/use the `rama_ride` database.
3. Set `JWT_SECRET` to a random value with at least 32 characters.
4. Set `ADMIN_EMAIL` and a private `ADMIN_PASSWORD` with at least 12 characters. Do not share or commit `server/.env`.
5. From the project root, install dependencies in each package:
   - `npm install`
   - `npm install --prefix server`
   - `npm install --prefix client`
6. Start both apps from the project root with `npm run dev`.

The first server start creates the administrator account from `ADMIN_EMAIL` and `ADMIN_PASSWORD`. If that email already belongs to an Admin, the configured password is synchronized. If it belongs to another role, the API stops and asks you to use a dedicated Admin email. Administrator accounts cannot be created through public registration and can sign in only through `/admin-login`.


### Investor registration data
- Investor registration accepts `investor.city`, `investor.nationalId`, and optional `investor.cvFile` for both investor types.
- Financial investors additionally submit `companyName`, `companyLocation`, `investmentAmount`, `proposedProfitShare`, `investmentType`, `investmentDuration`, and optional `investmentExperience`.
- Vehicle investors submit a `vehicles` array. Each item stores brand, model, vehicle type, manufacture year, plate number, seats, license start/end dates, and an optional photo.
- `GET /api/investor/profile` returns only the signed-in investor's saved profile and vehicles. `GET /api/admin/investors/:id` is Admin-only and returns the application details for review.
- Existing investor accounts created before this migration will not automatically have profile rows; they need to complete/update their application after a dedicated edit flow is added.


## One-click Windows startup
- Run `INSTALL_DEPENDENCIES.bat` once after extracting the ZIP.
- Then run `START_RAMA_RIDE.bat` whenever you want to launch the project.
- Keep the command window open while using RAMA Ride.
- The archive intentionally excludes `node_modules`; the installer downloads the correct Windows dependencies.

### Admin credentials
Configure the Admin email and password only in your private `server/.env` file. The archive does not contain administrator credentials.


## Final account roles and Admin reporting update

RAMA Ride account types are Student (discount eligible), Public User (no student discount), Driver (with or without an owned bus), Financial Investor, Vehicle/Bus Investor, and Admin. There is no Employee account type. Legacy Employee rows are converted to Public User accounts by the final account-role migration.

After applying the existing migrations in date order, also run:

```bash
mysql -u YOUR_DB_USER -p rama_ride < server/sql/migrations/2026_12_21_final_account_roles.sql
```

The Admin overview reads live account, driver ownership, booking, review, revenue, expense, and route data from MySQL. Financial reports remain restricted to approved Financial Investors explicitly granted financial access by Admin. The frontend uses Recharts for the monthly paid-revenue visualization; run `npm install` in `client` (or use `INSTALL_DEPENDENCIES.bat`) to install the updated dependency set.

## Investor and Driver registration database setup

Before testing Investor or Driver registration on an existing database, run `server/sql/migrations/2026_12_22_registration_schema_fixes.sql` once in phpMyAdmin while the `rama_ride` database is selected. The migration uses `CREATE TABLE IF NOT EXISTS`, so it can be safely re-run. It creates the profile, vehicle, and driver-workspace tables used by the registration transactions; it adds missing driver-workspace columns only when absent and does not delete or rewrite existing user or booking records.
