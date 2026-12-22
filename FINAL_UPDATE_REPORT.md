# RAMA Ride – Final Role & Admin Dashboard Update

## Confirmed account model
- Student: passenger account eligible for the existing trip-history-based student discount.
- Public User: passenger account without the student discount.
- Driver: driver account with an owned bus or without a bus; the existing driver onboarding captures ownership and vehicle details.
- Financial Investor: investor application with financial details; financial reporting requires Admin approval and a separate financial-access grant.
- Vehicle / Bus Investor: investor application with vehicle details and approval status.
- Admin: the only project-management account and the only role allowed to use administrative/operations endpoints.
- Employee is not an account type.

## Changes in this update
- Removed the Employee dashboard route, navigation entry, sign-in label and account creation interface.
- Disabled sign-in for legacy Employee-role records until the database migration converts them to Public User accounts.
- Added a database migration to convert legacy Employee accounts to Public Users and remove Employee from the account-role enums.
- Updated Admin overview aggregation to include drivers with/without owned buses and financial/vehicle investors.
- Added Admin controls to approve/reject driver applications.
- Added investor application inspection in the Admin dashboard, including financial profile and submitted vehicle information.
- Kept Financial Investor report access restricted to approved accounts with explicit financial access.
- Added Recharts monthly paid-revenue visualization and dashboard loading/empty/error states.
- Fixed the Investor dashboard's accidental reference to Admin-only review data.
- Kept the existing Student discount calculation and Driver owned-bus / no-bus onboarding flow.

## Database migration
Run the new migration after the existing migrations, in date order:

```bash
mysql -u YOUR_DB_USER -p rama_ride < server/sql/migrations/2026_12_21_final_account_roles.sql
```

## Verification status
- Backend JavaScript syntax check (`node --check server/src/index.js`): passed.
- Package JSON parse and route/import review: completed.
- Full frontend build: not verified in this environment. The uploaded archive does not contain installed client dependencies, and the package registry could not be reached while resolving Recharts. Run `INSTALL_DEPENDENCIES.bat` on the Windows development machine; its `npm install` steps will install Recharts and refresh the frontend lockfile.
- Live MySQL migration, login, role authorization, and dashboard data integration: not executable here because no MySQL service is available. Apply the migration to a backup/test database first, then run the project integration checks locally.

## Important
The Admin dashboard uses live MySQL values; it does not invent demo financial figures. A missing or empty data set is shown as an empty state. Do not treat the project as production-verified until the Windows dependency install, database migrations, and live role tests have passed.
