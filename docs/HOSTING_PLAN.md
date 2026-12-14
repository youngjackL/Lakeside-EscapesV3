# Lakeside Escapes KE: domain, hosting and server plan

Prices checked **1 Dec 2026**. They are the vendors' own list prices from their public pages, not quotes: confirm at checkout, and expect 16% VAT on top for some. USD figures are converted at KES 129/USD (the rate in the app's settings). Sources are at the bottom.

## 1. The short answer

| | What | Cost |
|---|---|---|
| Domain | a `.co.ke` name from a KENIC-accredited registrar | **≈ KES 1,350–1,500 / year** |
| Server | one Nairobi VPS, 1 GB RAM (Truehost "Kenya Cloud VPS 1") | **KES 1,400 / month** |
| HTTPS, DNS, CDN | Caddy (automatic certificates) + Cloudflare free plan | **KES 0** |
| Database | SQLite file on the same server (see §4) | **KES 0** |
| **Year 1 total** | | **≈ KES 18,300** (≈ $142) |

Not included, because they depend on usage or on Safaricom's current tariff: M-Pesa transaction fees, and SMS (Africa's Talking is pay-per-message; leave `AT_*` blank and SMS is only logged).

Cheaper and pricier variants:

| Plan | Server | Year 1 incl. domain |
|---|---|---|
| Bare minimum | Truehost managed global "Cloud Starter" (2 GB, Europe/US) KES 840/mo | ≈ KES 11,600 |
| **Recommended** | Truehost Kenya Cloud VPS 1 (1 GB, Nairobi) KES 1,400/mo | ≈ KES 18,300 |
| Comfortable | Truehost Kenya Cloud VPS 2 (2 GB, Nairobi) KES 2,800/mo | ≈ KES 35,100 |

**Why Nairobi:** your guests, hosts and the Safaricom callbacks are all in Kenya, so pages load fast and the payment callback has a short path. The app is one small Node process; 1 GB is enough, and you can upgrade the plan later without moving the database (it is just a file).

## 2. Domain name

1. **Pick the name.** Short, easy to say on a phone call and WhatsApp, e.g. `lakesideescapes.co.ke`. `.co.ke` is the one Kenyan guests recognise and trust.
2. **Check it's free and register it** at a KENIC-accredited registrar. Two listed prices:
   - HostGuru: KES 1,350 first year, KES 1,500 renewal, includes WHOIS privacy and DNS. No Kenyan address or business registration needed.
   - Truehost: KES 299 first-year promo, KES 1,500 renewal.
   Whichever you choose, **note the renewal price** (about KES 1,500/yr). KENIC raised third-level domain prices 43% in Feb 2025, and a transfer to another registrar now costs about KES 1,159.
3. **Use Cloudflare for DNS (free).** Add the domain to a free Cloudflare account, change the nameservers at the registrar to the two Cloudflare gives you. Then create:
   - `A  yourbrand.co.ke  →  <server IP>` (set to **DNS only / grey cloud** until Caddy has issued its first certificate)
   - `A  www  →  <server IP>`
4. **Email.** Use the registrar's free forwarding (`bookings@yourbrand.co.ke` → your Gmail) at the start.

## 3. Hosting and server options compared

| Option | Specs | Price | Notes |
|---|---|---|---|
| **Truehost Kenya Cloud VPS 1** | 1 vCPU, 1 GB, 25 GB, 1 TB, Nairobi | KES 1,400/mo | Recommended start. Unmanaged: you run the setup script below. |
| Truehost Kenya Cloud VPS 2 | 1–2 vCPU, 2 GB, 50 GB, 2 TB, Nairobi | KES 2,800/mo | Upgrade when you have steady traffic. |
| Truehost managed global VPS | 1 vCPU, 2 GB, 50 GB (Europe/US) | KES 840/mo | Cheapest; higher latency to Kenya. |
| Contabo Cloud VPS | 4 vCPU, 8 GB, 100 GB | $5.28/mo (≈ KES 680) on a 24-month term, ex VAT | Big for the price, shared resources, EU/US. Overkill here. |
| Hetzner CX23 | 2 vCPU, 4 GB, 40 GB, EU | €5.99/mo ex VAT | Price rose in June 2026. Showed "not available" on the check date. |
| DigitalOcean / Vultr | 1 vCPU, 2 GB | $12 / $10 per month (≈ KES 1,550 / 1,290) | Polished, but dearer than the above for the same job. |
| Oracle Cloud "Always Free" (you already use it) | ARM: 2 OCPU, 12 GB | KES 0 | **Fine for staging, risky for revenue.** Oracle cut the free ARM allowance in half in June 2026 (from 4 OCPU/24 GB) without announcement; instances above the new limit were shut down. The Docker image here has an ARM build (`linux-arm64`), so it runs. Keep off-server backups if you use it. |
| Shared hosting (cPanel, ≈ KES 2,500/yr) | | | **Won't work:** this app needs a long-running Node process. |

## 4. Database

The database is **SQLite**: one file (`/data/lakeside.db` in Docker). The schema is `database/schema.sql` and is applied automatically at start-up.

- **Cost:** nothing, and nothing to install or secure separately.
- **Fit:** the booking flow uses transactions, so two guests cannot take the same dates. SQLite handles hundreds of bookings a day on a small VPS.
- **Safety:** nightly verified backups (`deploy/backup.sh`, §6). The file dies with the server unless you copy it off, so **set up the off-server copy before launch.**
- **When to move to Postgres** (Supabase/Neon free tiers exist): when you need more than one app server, or a hosted database with point-in-time recovery. That is a rewrite of `server/src/db.js` and the SQL in the services, not a configuration change. You do not need it to launch.

## 5. M-Pesa: the long pole

You cannot take real payments until Safaricom approves a **Paybill or Till number**, and the app needs the domain and server first because Safaricom posts payment results to a public HTTPS address.

- **Documents** (community guide, "check Safaricom's current documentation"; requirements change):
  - Limited company: certificate of incorporation, CR12, company and director KRA PINs, director IDs, bank letter.
  - Sole proprietor: business registration or permit, owner's ID and KRA PIN, bank details matching the registration.
  - Individual: ID, KRA PIN, bank proof. Individuals generally qualify for a **Till number**, but Daraja API access may require a registered business and a live website/store link.
  - **Names must match** across KRA, bank and registration: mismatches are the most common cause of delay.
- **Timeline:** about 2–10 working days after a complete application (shorter for small businesses, longer for companies).
- **Tariff:** you choose who pays the transaction fee (the business, the customer, or shared). Decide this knowingly; the app currently charges guests no fee.
- **Order:** apply as soon as the site is live on your domain. Meanwhile test with `MPESA_MODE=sandbox`, then switch to `production`.

## 6. Launch plan

**Week 0 (about KES 1,500 + first month's VPS)**
1. Register the domain; move DNS to Cloudflare.
2. Order the Nairobi VPS (Ubuntu 24.04). Point the `A` records at its IP.
3. Start the Safaricom application (§5).

**Day 1: deploy** (about 30 minutes)
```bash
ssh root@<server-ip>
git clone <your-repo> /opt/lakeside && cd /opt/lakeside/deploy
bash setup-vps.sh                  # Docker, firewall (22/80/443 only), swap, auto-updates, Nairobi time
cp .env.example .env && nano .env  # DOMAIN, ACME_EMAIL, and secrets: openssl rand -hex 32
docker compose up -d --build       # Caddy fetches the HTTPS certificate automatically
curl https://yourbrand.co.ke/api/health
```
On a 1 GB server the first build is slow; the setup script adds swap so it completes. Or build elsewhere and `docker save | ssh ... docker load`.

**Before you tell anyone**
- Open `https://yourbrand.co.ke/#/admin`, sign in with `ADMIN_TOKEN`.
- The site starts **empty** in production on purpose (the demo stays contain made-up reviews and phone numbers). Have each real host register and list their stay, then approve it under *Admin → Stays* after phoning them.
- Add a cron entry for backups: `30 2 * * * /opt/lakeside/deploy/backup.sh`, and configure the off-server copy inside that script (e.g. rclone to Cloudflare R2 or Backblaze B2: both have free tiers; check current limits).
- Do one full booking with `MPESA_MODE=sandbox`.

**Go-live:** when Safaricom approves, set `MPESA_MODE=production`, `MPESA_SHORTCODE`, `MPESA_PASSKEY`, consumer key/secret and `MPESA_TRANSACTION_TYPE` (`CustomerPayBillOnline` for Paybill, `CustomerBuyGoodsOnline` for Till), then `docker compose up -d`. Make a real KES 10 test booking and cancel it. The server refuses to start in production with `MPESA_MODE=mock`.

**Updating later:** `git pull && docker compose up -d --build` (the data volume is untouched).

## 7. Things to check that this plan can't settle for you

- **Data protection:** the site stores guests' names and phone numbers. The Kenya Data Protection Act applies; check with the ODPC whether and how you must register, and publish a privacy policy.
- **Host licensing:** whether hosts' properties need tourism or county licences. Ask the relevant authority before you list them as "verified".
- **Refunds:** the app flags refunds due (*Admin → Refunds*) but you send the money back by hand from the M-Pesa Business portal.

## Sources

- KENIC price rise: [Techweez, 27 Jan 2025](https://techweez.com/2025/01/27/kenyan-domains-price-increase/)
- `.co.ke` prices: [HostGuru](https://hostguru.co.ke/domains/co-ke/), [Truehost registrar comparison (updated Oct 2026)](https://truehost.co.ke/cheapest-domain-registrars/)
- Nairobi/global VPS and shared hosting: [Truehost VPS prices](https://truehost.co.ke/vps-cost-2026/)
- Hetzner, Contabo, DigitalOcean, Vultr (19 Oct 2026): [Techplained](https://www.techplained.com/cheapest-vps-providers)
- Oracle free-tier change: [InfoQ, Jul 2026](https://infoq.com/news/2026/07/oracle-cloud-free-tier-limits/)
- M-Pesa requirements and timelines: [DEV Community guide](https://dev.to/eric_muturi/requirements-for-m-pesa-online-payment-setup-in-kenya-2025-guide-2bjl) (community source, not Safaricom)
