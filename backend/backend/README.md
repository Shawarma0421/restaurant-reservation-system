# Restaurant Reservation System — Backend API

Node.js + Express 5 + PostgreSQL backend for the Multi-Role Restaurant Reservation Web Application
(BCSE2013 Software Project Management).

## Requirements
- Node.js 20 or later
- PostgreSQL 14 or later (tested on 16 and 18)

## Setup
1. Create an empty database called `restaurant_reservation` (for example in pgAdmin).
2. Copy `.env.example` to `.env` and fill in your PostgreSQL password and a long random `JWT_SECRET`.
3. Install and prepare:
   ```
   npm install
   npm run migrate     # creates / updates the tables
   npm run seed        # DELETES all data and loads demo data
   npm run dev         # starts the API on http://localhost:5000
   ```
4. Check: open http://localhost:5000/api/health

## Demo accounts (password: `Password123`)
| Email | Role | Branch |
|---|---|---|
| admin@demo.com | System Administrator | all |
| manager@demo.com | Restaurant Manager | Nasi Lemak House — Bukit Bintang (1) |
| staff@demo.com | Restaurant Staff | Nasi Lemak House — Bukit Bintang (1) |
| manager2@demo.com | Restaurant Manager | Pasta Fresca — Bangsar (2), Petaling Jaya (3) |
| customer@demo.com | Customer | – |
| customer2@demo.com | Customer | – |

Nasi Lemak House confirms bookings automatically; Pasta Fresca needs staff approval.

## Testing
Install the VS Code extension **REST Client**, open `requests.http` and click **Send Request**.
Run the login requests near the top first.

## Project structure
```
src/
  config/       environment settings
  db/           connection, migrations, seed data
  middleware/   authentication, role checks, validation, errors
  validators/   input rules (zod)
  services/     availability, reservation rules, audit log
  controllers/  request handlers
  routes/       URL definitions
```

## API overview (all under /api)
| Area | Who | Endpoints |
|---|---|---|
| Auth | everyone | `POST /auth/register`, `POST /auth/login`, `GET/PATCH /auth/me`, `POST /auth/change-password`, `POST /auth/forgot-password`, `POST /auth/reset-password` |
| Discovery | public | `GET /restaurants`, `GET /restaurants/filters`, `GET /restaurants/:id`, `GET /branches/:id`, `GET /branches/:id/availability?date=&partySize=` |
| Reservations | customer | `POST /reservations`, `GET /reservations/my`, `GET /reservations/my/:ref`, `POST /reservations/my/:ref/cancel` |
| Notifications | signed in | `GET /notifications`, `PATCH /notifications/:id/read`, `POST /notifications/read-all` |
| Operations | staff, manager, admin | `GET /staff/branches`, `GET /staff/branches/:id/reservations`, `GET .../reservations/:ref`, `PATCH .../reservations/:ref/status`, `PATCH .../reservations/:ref/table`, `GET .../tables/schedule` |
| Management | manager, admin | `GET/PATCH /manage/branches/:id`, `PUT .../hours`, `GET/POST .../tables`, `PATCH .../tables/:tableId`, `GET .../reports`, `GET/POST .../staff`, `DELETE .../staff/:userId` |
| Administration | admin | `GET/POST /admin/users`, `PATCH /admin/users/:id`, `PUT /admin/users/:id/branches`, `GET/POST /admin/restaurants`, `PATCH /admin/restaurants/:id`, `POST /admin/restaurants/:id/branches`, `PATCH /admin/branches/:id`, `GET /admin/audit` |

Authenticated requests send `Authorization: Bearer <token>` (from login).

## Implemented policy decisions (report section 10.6 / 10.7)
- **Allocation:** table-based. Each booking is given the smallest free table that fits the party.
- **Booking interval:** start time + branch duration (default 90 min) + optional turnaround buffer.
  Intervals are half-open, so 19:00–20:30 and 20:30–22:00 do not overlap.
- **Pending bookings hold their table** until staff confirm or reject them.
- **Double-booking protection:** a PostgreSQL exclusion constraint (`no_table_overlap`) makes it impossible
  for two pending/confirmed/seated bookings to share a table at overlapping times. Bookings for the same
  branch are also queued with a transaction-level advisory lock. Tested with 10 simultaneous requests.
- **Duplicate submissions:** the client may send an `Idempotency-Key` header; a repeat returns the original booking.
- **Status model:** Pending → Confirmed → Seated → Completed; Pending → Rejected/Cancelled;
  Confirmed → Cancelled/No-show. All other changes are refused. Every change records actor, time and reason.
- **Time rules:** seating from 1 hour before start; no-show only after the grace period;
  customer cancellation only before the branch's cut-off.
- **Configuration changes:** new rules apply to new bookings. Changing hours returns the upcoming bookings now
  outside hours (they are not auto-cancelled). Tables used by upcoming bookings cannot be shrunk or deactivated
  until those bookings are moved.
- **Access scope:** staff/managers only reach their assigned branches; other branches return 404.
  Roles and account status are read from the database on every request, never from the browser.
- **Data retention:** accounts are suspended, not deleted, so history stays traceable.

## Known limitations (academic prototype)
- No email service: in development, `forgot-password` returns the reset token in the response.
- Logout is client-side (the frontend discards the token); tokens expire after `JWT_EXPIRES_IN`.
- No online payments or deposits (out of scope).
