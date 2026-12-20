# Seven-Nations-Expedition

## Laragon setup (PHP API branch)

This branch contains the PHP 8+ / MySQL backend for customer authentication, bookings, and saved travel inquiries, plus the director dashboard APIs for booking operations, package/departure inventory, passenger records, and KPI reporting. Database queries use PDO prepared statements.

1. Place this repository in `C:\laragon\www\Seven-Nations-Expedition` and start Apache and MySQL from Laragon.
2. Import `database/schema.sql` in HeidiSQL, or run `mysql -u root -p < database/schema.sql` in Command Prompt. In PowerShell, use `Get-Content .\database\schema.sql -Raw | mysql -u root -p`. The script creates the `seven_nations_expedition` database, all seven nations, 14 departures, four customer accounts, seven bookings, passenger records, and representative payment states.
3. Copy `api/config.example.php` to `api/config.php` and set the MySQL host, database, username, and password for your Laragon installation. `api/config.php` is ignored by Git.
4. Open `http://localhost/Seven-Nations-Expedition/html/index.html`. Over HTTP the pages use same-origin requests to `api/`; Apache `mod_rewrite` and `AllowOverride All` must be enabled for the API routes. Opening `html/index.html` directly with `file://` uses the browser-only demo store instead and does not connect to MySQL. This update refreshes that local demo store once; it does not change the MySQL database.

If you are upgrading a database created before these API updates, add any missing columns before using the updated API. Run only the `ALTER TABLE` statements for columns that are not already present:

```sql
ALTER TABLE tour_packages
  ADD COLUMN peak_surcharge_pct DECIMAL(5,2) NOT NULL DEFAULT 25.00;

ALTER TABLE passengers
  ADD COLUMN emergency_phone VARCHAR(30) NULL;

ALTER TABLE passengers ADD COLUMN verification_status ENUM('pending','verified','needs_review') NOT NULL DEFAULT 'pending';
ALTER TABLE passengers ADD COLUMN verification_note VARCHAR(500) NULL;
ALTER TABLE passengers ADD COLUMN reviewed_at DATETIME NULL;
ALTER TABLE passengers ADD COLUMN reviewed_by INT UNSIGNED NULL;
ALTER TABLE passengers
  ADD CONSTRAINT fk_passenger_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(user_id) ON DELETE SET NULL;
```

For an existing database, run each statement only if that column or foreign key is not already present.

Local sample accounts (seeded by the SQL import; all data is fictional):

- Customers: `traveler@example.com`, `maria.santos@example.com`, `juan.delacruz@example.com`, or `aiko.tanaka@example.com` / `Travel2026`
- Director: `director@sevennations.test` / `Director2026`

The seed includes pending, confirmed, and cancelled bookings; unpaid, deposit, paid, and refunded payment states; and pending, verified, and needs-correction passenger records. It uses unique demo references such as `SNE-DEMO-0001` for the public booking lookup.

Booking lookup examples:

- Pending payment: `SNE-DEMO-0001` with `traveler@example.com`
- Passenger correction needed: `SNE-DEMO-0002` with `maria.santos@example.com`
- Paid booking with a final manifest: `SNE-DEMO-0004` with `aiko.tanaka@example.com`

After starting Apache and MySQL and importing the schema, use these read-only smoke checks in a browser:

- `http://localhost/Seven-Nations-Expedition/api/session` should return `null` before sign-in.
- `http://localhost/Seven-Nations-Expedition/api/packages` should return the seven active packages with departure data.
- `http://localhost/Seven-Nations-Expedition/api/slots?upcoming=1` should return upcoming departure availability.
- Sign in with a sample customer and check that My Bookings shows only that account's reservations; sign in as the Director to check queue, KPIs, passengers, and inventory.

### API routes

All requests and responses use JSON and PHP session cookies (`HttpOnly`, `SameSite=Lax`). Director routes require a logged-in `director` or `admin` account. Customer accounts cannot read or change director data.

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
| `PATCH` | `/api/passengers/{passengerId}/verification` | Director | Mark a passenger pending, verified, or needing correction; correction status requires a note |
| `DELETE` | `/api/passengers/{passengerId}` | Director | Remove a passenger record |
| `POST` | `/api/packages` | Director | Create a tour package |
| `PATCH`, `DELETE` | `/api/packages/{packageCode}` | Director | Update or remove a package |

`POST /api/bookings` expects `packageCode`, numeric `slotId`, a tier (`standard`, `comfort`, or `premium`), traveler counts (`adults`, `children`, `infants`), optional add-on codes, a payment plan/method, and lead-passenger details. Prices are calculated from the database; the request never controls the invoice total. Booking, line-item, pending payment request, passenger, and remaining-slot writes run in one transaction. The site does not process payments online; directors verify payments separately.

The package catalog's Book buttons open the shared booking modal without leaving the page. Inquiry submissions are saved in `inquiries`; automatic email delivery is not configured.

Passenger reads and updates include separate emergency-contact name and phone fields; booking add-ons are read back from the saved booking line items.

Customers can view and download their own passenger manifest from My Bookings. Directors can view/export a manifest from the booking queue. Exports include verification state and are marked `FINAL` only when every passenger is verified; otherwise the export is explicitly marked as a draft. Updating passenger details resets verification to pending so changed records are reviewed again.

Package create/update bodies use `code` (create only), `nation`, `name`, `dur` (for example `4D3N`), whole-number `base` and `peak` prices, and boolean `active`. The package stores the peak-price surcharge as a template for new peak departures; each departure stores its own surcharge snapshot. Inventory bodies use `packageCode`, `date` (`YYYY-MM-DD`), `season` (`Regular` or `Peak`), `capacity` (1–200), and boolean `active`. New departures close for booking 30 days before departure, matching the payment-balance deadline. Departures with non-cancelled bookings cannot be deleted, and capacity cannot be reduced below seats already reserved.

Booking updates accept `status` (`pending`, `confirmed`, or `cancelled`) and/or `paymentStatus` (`unpaid`, `deposit`, `paid`, or `refunded`). The payment-status control records a director's manual local demo verification in `payments`; it is not a payment processor. Dashboard revenue sums verified payments.

### Backend setup notes

- Customer records are authorized through the authenticated user-to-client relationship. Director sessions accept `director` and `admin` roles; customer sessions cannot access director-only data.
- API output is JSON encoded, and the shared `escape_html()` helper is available for any server-rendered output. Browser UI code should continue to use text nodes/textContent for untrusted values.
- Package and schedule CRUD validates dates, supported nations, prices, season, capacity, and active state on the server. All SQL values are bound as parameters.
- Never commit `api/config.php` or real passwords. Change the demo credentials before using a non-local deployment.
