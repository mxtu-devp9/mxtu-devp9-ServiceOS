# ServiceOS deployment: Vercel + Render + managed PostgreSQL

## 0. Before deployment
- Rotate any Resend key that has ever been included in a ZIP or `.env.example`.
- Do not upload `.env`, `.env.local`, database dumps, or secrets to Git.
- Back up the current PostgreSQL database before schema changes.
- Use a separate production database; do not point Render at the local Docker database.

## 1. Render API and PostgreSQL
1. Push this repository to a private GitHub repository.
2. In Render, create a Blueprint from the repository and select `render.yaml`.
3. Render provisions `serviceos-api` and managed PostgreSQL.
4. In the API service environment, set:
   - `CORS_ORIGINS` to the exact Vercel production URL (comma-separated preview URLs only if needed).
   - `RESEND_API_KEY` and `EMAIL_FROM` after verifying the sender domain in Resend.
   - Stripe secrets only after creating the Stripe account and webhook endpoint.
5. Confirm `https://YOUR-RENDER-API.onrender.com/health` returns `{"status":"ok"}`.

## 2. Vercel frontend
1. Import the same GitHub repository into Vercel.
2. Set Root Directory to `frontend`.
3. Set `NEXT_PUBLIC_API_URL=https://YOUR-RENDER-API.onrender.com`.
4. Deploy and copy the production URL.
5. Add that exact URL to Render `CORS_ORIGINS`, then redeploy the API.
6. Test register/login, dashboard CRUD, public business page, public booking and booking management.

## 3. Secrets
Generate a JWT secret locally with:
`python -c "import secrets; print(secrets.token_urlsafe(64))"`
Store it only in Render environment variables. Never commit it.

## 4. Stripe
Set `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_SUCCESS_URL`, and `STRIPE_CANCEL_URL` in Render only.
A live webhook endpoint must use HTTPS and the exact signing secret from Stripe. Do not mark a payment as paid from the browser redirect; only a verified webhook can do that.

## 5. Production checklist
- Configure a custom domain and HTTPS in Vercel.
- Configure Render health checks and alerting.
- Enable managed database backups/PITR where available and test a restore.
- Restrict database access to the API service.
- Verify Resend domain and SPF/DKIM/DMARC.
- Run automated tests and a staging smoke test before accepting real customers.
- Review German/EU VAT invoice requirements and GDPR obligations with qualified professionals.
