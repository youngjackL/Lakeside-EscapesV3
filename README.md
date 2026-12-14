# Lakeside Escapes KE

Direct-booking site for Lake Naivasha stays: search and map, live availability, M-Pesa (STK push) checkout, host dashboard, operator back-office.

```
client/     React + Vite + Tailwind (TypeScript)
server/     Node 20+ / Express 5 / SQLite (better-sqlite3)
database/   schema.sql (applied on start) + demo seed data
deploy/     Dockerfile, docker-compose, Caddy (HTTPS), systemd, backup + VPS setup scripts
docs/       HOSTING_PLAN.md: domain, server and M-Pesa go-live plan with KES prices
```

## Run it locally

```bash
cd server && cp .env.example .env && npm ci && npm run dev     # API on :4000, demo stays seeded, M-Pesa mocked
cd client && npm ci && npm run dev                              # site on :5173 (proxies /api to :4000)
```
Operator back-office: `http://localhost:5173/#/admin` (set `ADMIN_TOKEN` in `server/.env`).
Seeded host login for the dashboard: set `SEED_HOST_EMAIL` / `SEED_HOST_PASSWORD` before the first start.

Tests: `cd server && npm test` (booking, payments, reviews, calendar sync, admin, backups).

## What's in it

- **Booking integrity:** dates are held while the M-Pesa prompt is open, then confirmed or released; overlapping bookings are impossible. Guests can pay in full or a deposit.
- **M-Pesa:** `mock` / `sandbox` / `production` modes; secret-path callbacks; payments that arrive for a no-longer-available stay are flagged for refund.
- **Verified reviews** (only from a real booking + phone), guest enquiries, cancellation with refund flag.
- **Hosts:** register, list stays (upload photos), block dates, see bookings. Listings are reviewed before going live.
- **Calendar sync (iCal):** each stay has a subscribe link for Airbnb/Booking.com (dates only, no guest data); hosts paste those platforms' links to import their bookings every 30 minutes. Overlaps with a booking made here are flagged. Import is SSRF-protected (HTTPS only, public addresses only, checked at connect time).
- **Admin:** summary numbers, all bookings, approve/hide stays, refunds due, enquiries.
- **Ops:** verified SQLite backups with pruning, health check, hardened production start-up (refuses mock payments, requires real secrets, no demo data).

## Deploy

See **docs/HOSTING_PLAN.md** (domain, server, costs, M-Pesa approval, launch checklist). In short: `deploy/setup-vps.sh`, fill `deploy/.env`, `docker compose up -d --build`.


## Admin: Pricing and Insights (v3)

- `#/admin` > **Pricing**: edit the service fee %, cleaning fees, deposit %, payment hold, exchange rate and add-on prices; add seasonal price rules (+/- % for a date range, for all stays, one area or one stay). Every change is written to a change log. New quotes use changes immediately; existing bookings keep their price.
- `#/admin` > **Insights**: most searched areas and words, searches that found nothing, search-to-booking funnel, revenue, occupancy, cancellations, abandoned checkouts, arrivals and listings needing attention. Search data is anonymous (no names, phones or IPs) and is deleted after 400 days.
- The map uses OpenStreetMap (free, fine for a small site). For heavy traffic switch the tile URL in `client/src/components/PropertyMap.tsx` to a paid provider such as MapTiler and add its host to `imgSrc` in `server/src/app.js`.
- Existing databases upgrade automatically on start (new columns/tables, stay coordinates filled in from their area).
