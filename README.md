# Seven-Nations-Expedition

## Local setup (Laragon)

Requirements: PHP 8.1+ with `pdo_mysql` and `mbstring`, MySQL 8.0+, and Apache with `mod_rewrite` and `AllowOverride All`. The SQL seed uses MySQL 8's `utf8mb4_0900_ai_ci` collation.

1. Place this repository in `C:\laragon\www\Seven-Nations-Expedition` and start Apache and MySQL from Laragon.
2. For a fresh install, create an empty `seven_nations_expedition` database in phpMyAdmin, select it, and import `database/live_schema_seed.sql`. This seed supplies the current API schema, seven regions/packages, 21 departures, sample booking/passenger/payment data, and demo accounts. Import it only into an empty database.
3. Copy `api/config.example.php` to `api/config.php` and set the host, database (`seven_nations_expedition`), and a local MySQL account with access to that database. `api/config.php` is ignored by Git.
4. Open `http://localhost/Seven-Nations-Expedition/html/customer` for the customer portal or `http://localhost/Seven-Nations-Expedition/html/director` for director sign-in. Both short routes reuse the existing portal page; the older `html/index.html` URLs continue to work. A signed-in customer is redirected back to the customer portal. These URLs are not access control: PHP role checks protect director routes and data. The routes and API use same-origin requests.

### Using an existing database

If the existing database does not already have the passenger-manifest fields, back it up and run `database/migrations/20261221_add_passenger_manifest_fields.sql` once against the configured database. It adds traveler type, birthdate, emergency phone, and verification/review fields without deleting existing passenger data. The migration is not applied automatically. Never import `database/live_schema_seed.sql` into a populated database. Do not import `database/schema.sql` with this compatibility API because it describes a different schema.

Local sample accounts from the fresh seed:

- Customer: `customer@sevennations.local` / `CustomerDemo2026!`
- Director: `director@sevennations.local` / `DirectorDemo2026!`

### API routes

All requests and responses use JSON and PHP session cookies (`HttpOnly`, `SameSite=Lax`). Director routes require a logged-in `director`, `admin`, or `super_admin` account. Customer accounts cannot read or change director data.

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Register a customer |
| `POST` | `/api/auth/login` | Public | Log in; send `role: "director"` for the director portal |
| `POST` | `/api/auth/logout` | Logged in | End the session |
| `GET` | `/api/session` | Public | Read the current session |
| `GET`, `PATCH` | `/api/account/profile` | Customer | Read or update name, email and phone; profile changes require the current password |
| `PATCH` | `/api/account/password` | Customer | Change password after verifying the current password |
| `GET` | `/api/packages` | Public / Director | Read packages; directors also see inactive packages |
| `GET` | `/api/slots` | Public | Read departure availability |
| `POST` | `/api/inquiries` | Public | Save a destination inquiry for agency follow-up |
| `GET` | `/api/inquiries` | Director | View and search saved customer inquiries |
| `POST` | `/api/bookings/lookup` | Public | Look up booking status/deadline with both invoice reference and booking email; returns no passenger PII |
| `GET` | `/api/bookings` | Logged in | Customer-owned bookings or director booking queue; supports `q`, `status`, and `nation` filters for directors |
| `GET` | `/api/bookings/{invoiceRef}` | Logged in | Read a booking and its passenger records |
| `POST` | `/api/bookings` | Customer | Create booking, line items, passengers, and invoice in one transaction |
| `PATCH` | `/api/bookings/{invoiceRef}` | Director | Update booking status and/or payment status |
| `GET` | `/api/dashboard/stats` | Director | Read booking, package, and verified-payment KPI totals |
| `GET`, `POST` | `/api/inventory` | Director | List or create departures |
| `PATCH`, `DELETE` | `/api/inventory/{scheduleId}` | Director | Update or remove a departure |
| `GET` | `/api/passengers` | Director | Search passenger records with booking/customer details; supports `q` |
| `PATCH` | `/api/passengers/{passengerId}` | Customer / Director | Update an owned passenger record or a director-managed record |
| `PATCH` | `/api/passengers/{passengerId}/verification` | Director | Save verification status, note, reviewer, and review time |
| `DELETE` | `/api/passengers/{passengerId}` | Director | Remove a passenger record |
| `POST` | `/api/packages` | Director | Create a tour package |
| `PATCH`, `DELETE` | `/api/packages/{packageCode}` | Director | Update or remove a package |

Self-registration cannot claim an existing client record. Public inquiries may create client records without proving email ownership, so customers with an existing record must contact the agency to verify ownership before an account can be linked.

`POST /api/bookings` expects `packageCode`, numeric `slotId`, a tier (`standard`, `comfort`, or `premium`), traveler counts (`adults`, `children`, `infants`), optional add-on codes, a payment plan/method, and one named passenger record for every traveler. Birthdates and non-lead ID, dietary, and emergency details are optional; the lead traveler must provide an ID/passport and emergency contact. Prices are calculated from the database; the request never controls the invoice total. Booking, itemized fare, pending payment request, all passenger records, and remaining-slot writes run in one transaction. The site does not process payments online; directors verify payments separately.

The package catalog's Book buttons open the shared booking modal without leaving the page. Inquiry submissions are saved in `inquiries`; automatic email delivery is not configured.

Passenger reads and updates include traveler type, birthdate, emergency-contact name/phone, ID/passport, dietary details, and director verification status; booking add-ons are read back from saved booking items.

Customers can view, update, and download their own passenger manifest from My Bookings. Directors can view, update, verify, and delete passenger records. A customer editing passenger details returns that record to pending verification. The existing database must be migrated before the new birthdate and verification fields can be saved.

Package create/update bodies use `code` (create only), `nation`, `name`, `dur` (for example `4D3N`), whole-number `base` and `peak` prices, and boolean `active`. The package stores the peak-price surcharge as a template for new peak departures; each departure stores its own surcharge snapshot. Inventory bodies use `packageCode`, `date` (`YYYY-MM-DD`), `season` (`Regular` or `Peak`), `capacity` (1–200), and boolean `active`. Departures with non-cancelled bookings cannot be deleted, and capacity cannot be reduced below seats already reserved.

Booking updates accept `status` (`pending`, `confirmed`, or `cancelled`) and/or `paymentStatus` (`unpaid`, `deposit`, or `paid`). The payment-status control records a director's manual local demo verification in `payments`; it is not a payment processor. The retained ERD has no refund status. Dashboard revenue sums verified payments.

### Backend setup notes

- Customer sessions are tied to the existing `customer_accounts.client_id` relationship. Director sessions use the existing `users.admin_id`; customer sessions cannot access director-only data.
- API output is JSON encoded, and the shared `escape_html()` helper is available for any server-rendered output. Browser UI code should continue to use text nodes/textContent for untrusted values.
- Package and schedule CRUD validates dates, supported nations, prices, season, and capacity on the server. Schedule availability is derived from departure date and remaining slots because the retained ERD has no separate departure active-state field. All SQL values are bound as parameters.
- Never commit `api/config.php` or real passwords. Change the demo credentials before using a non-local deployment.
