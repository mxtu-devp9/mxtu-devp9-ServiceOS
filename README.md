# ServiceOS — Local Development Project

ServiceOS is a multi-tenant service-business management app with a public booking page.

## Included modules

- Workspace registration and login (JWT authentication)
- Overview dashboard
- Customers
- Appointments
- Jobs & tasks
- Employees
- Services and pricing
- Invoices
- Payments
- Reports
- Notifications
- Settings
- Public booking page at `/book/{business-slug}`

## Technology

- Frontend: Next.js, React, TypeScript, Tailwind CSS
- Backend: FastAPI, SQLAlchemy, PostgreSQL
- Local infrastructure: Docker Compose

## Requirements (Mac)

Install:
1. Docker Desktop and start it.
2. Node.js 20 or newer.
3. npm (included with Node.js).

## Run ServiceOS

### 1. Start PostgreSQL and the API

Open Terminal in the extracted `ServiceOS` folder (the folder containing `docker-compose.yml`) and run:

```bash
docker compose up --build -d
```

Check the containers:

```bash
docker compose ps
```

The `db` container should be healthy and `api` should be running.

### 2. Start the frontend

Open a **second Terminal window/tab** and run:

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

If `.env.local` already exists, skip the `cp` command.

Open:
- App: http://localhost:3000
- API health: http://localhost:8000/health
- API docs: http://localhost:8000/docs

Keep both Terminal windows open while using the app.

If port 3000 is busy, Next.js will show another port (for example 3001). Open the exact URL shown in the Terminal. Add that origin to `CORS_ORIGINS` in `backend/.env.example` only if browser API requests are blocked, then recreate the API container.

## First login / workspace

On first launch choose **Create workspace**. Enter your name, business name, email and a password with at least 10 characters. The app creates an empty workspace; no demo records are inserted.

For future logins choose **Sign in** and use the same email/password.

## Add services and enable public booking

1. Sign in to the dashboard.
2. Open **Services**.
3. Add a service with a name, description, duration, price and status `Active`.
4. Your public booking link uses the workspace slug. Example:

```text
http://localhost:3000/book/acme-services
```

To check the public API:

```bash
curl http://localhost:8000/api/public/acme-services
curl http://localhost:8000/api/public/acme-services/services
```

The public booking form only lists active services. The server reads service price and duration from the database; it does not trust a price sent by the browser. Booking requests are saved as `Requested` appointments.

## Stop and restart

Stop the frontend with `Ctrl + C` in its Terminal.

Stop backend/database containers:

```bash
docker compose down
```

Start them again:

```bash
docker compose up -d
```

`docker compose down` does **not** delete the database volume.

## Database backup

Create a backup from the project root:

```bash
docker compose exec -T db pg_dump -U serviceos serviceos > serviceos_backup.sql
```

## Important data safety

- Do not run `docker compose down -v` unless you intentionally want to delete the local database volume.
- Do not delete `serviceos_db`.
- The included `.env.example` values are for local development only. Before deployment, set a strong unique JWT secret, production database credentials, HTTPS, and production CORS origins.
- Never commit `.env`, `.env.local`, passwords, or API keys.

## Current implementation notes

This is a local development foundation, not yet a production-ready SaaS. The core dashboard modules use organization-scoped generic records. Public booking validates that the selected service is active, takes price/duration from the database, rejects past times, and blocks overlapping pending/confirmed appointments at the business level.

Still required before production:
- Employee-specific availability, opening hours, holidays and time-slot generation
- Database migrations (Alembic) and automated backend/frontend tests
- Role-based permissions and audit logging
- Payment gateway integration with verified webhooks; offline payment reconciliation
- Invoice numbering, German VAT/tax configuration and legally reviewed invoice output
- Email/SMS notifications and reminders
- Production deployment, monitoring, backups and privacy/GDPR review

## Troubleshooting

### Docker daemon error
Open Docker Desktop and wait until it says the engine is running, then retry `docker compose up --build -d`.

### Frontend says it cannot connect
Check that the API is running at http://localhost:8000/health and that `npm run dev` is still running in the frontend Terminal.

### Booking page stays on loading
Check both endpoints in a browser or Terminal:

```bash
curl http://localhost:8000/api/public/acme-services
curl http://localhost:8000/api/public/acme-services/services
```

The second endpoint returns `[]` until an Active service has been created in the dashboard.
