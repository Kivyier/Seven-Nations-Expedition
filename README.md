# Seven-Nations-Expedition

## Laragon setup (PHP API branch)

This branch adds a PHP 8+ / MySQL backend for customer authentication, the live catalog, customer bookings, invoice references, and passenger updates. The API uses the ERD tables in `database/schema.sql` and PDO prepared statements.

1. Place this repository in `C:\laragon\www\Seven-Nations-Expedition` and start Apache and MySQL from Laragon.
2. Import `database/schema.sql` in HeidiSQL or run `mysql -u root < database/schema.sql` from a terminal. The script creates the `seven_nations_expedition` database and seven sample packages/departures.
3. Copy `api/config.example.php` to `api/config.php` and set the MySQL host, database, username, and password for your Laragon installation. `api/config.php` is ignored by Git.
4. Open `http://localhost/Seven-Nations-Expedition/html/index.html`. The pages use same-origin requests to `api/`; Apache `mod_rewrite` and `AllowOverride All` must be enabled for the API routes.

Local sample accounts (seeded by the SQL import):

- Customer: `traveler@example.com` / `Travel2026`
- Director: `director@sevennations.test` / `Director2026`

The PHP API currently provides customer/director authentication, session inspection, package and departure reads, customer-owned booking reads, transactional booking/invoice creation, and passenger updates. Director dashboard CRUD and KPI routes are separate Backend Developer 2 work and are not included in this branch.

### API routes

All requests and responses use JSON and PHP session cookies (`HttpOnly`, `SameSite=Lax`). The routes currently implemented are `POST /api/auth/register`, `POST /api/auth/login` (send `role: "director"` for the director login), `POST /api/auth/logout`, `GET /api/session`, `GET /api/packages`, `GET /api/slots`, `GET /api/bookings`, `GET /api/bookings/{invoiceRef}`, `POST /api/bookings`, and `PATCH /api/passengers/{passengerId}`.

`POST /api/bookings` expects `packageCode`, numeric `slotId`, traveler counts (`adults`, `children`, `infants`), optional add-on codes, and an optional `passengers` array. Prices are calculated from the database; the request never controls the invoice total. Booking, line-item, passenger, and remaining-slot writes run in one transaction.

### Backend setup notes

- Customer records are authorized through the authenticated user-to-client relationship. Director sessions accept `director` and `admin` roles; customer sessions cannot access director-only data.
- API output is JSON encoded, and the shared `escape_html()` helper is available for any server-rendered output. Browser UI code should continue to use text nodes/textContent for untrusted values.
- Never commit `api/config.php` or real passwords. Change the demo credentials before using a non-local deployment.
