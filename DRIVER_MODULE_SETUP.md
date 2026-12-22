# Driver Module Setup

1. Apply `server/sql/migrations/2026_12_05_driver_module.sql` to the existing `rama_ride` database.
2. Start the API from `server` using `npm run dev`.
3. Start the web client from `client` using `npm run dev`.
4. Open `/driver/register` to create a driver account, or choose Driver from the account access screen.
5. A driver without a linked vehicle is redirected to `/driver/vehicles` after sign-in.

The driver API endpoints are namespaced under `/api/driver`. Admin-only driver support and chat management endpoints are namespaced under `/api/admin`.
