# ServiceOS release package — implementation and activation status

This package adds production-oriented integration code and deployment configuration to the supplied project. It is not a claim that external services are already provisioned or legally certified.

## Included in this package
- Stripe Checkout Session creation for an existing organization-scoped payment record.
- Stripe webhook signature verification; payment is marked Paid only after a verified `checkout.session.completed` event with `payment_status=paid`.
- Invoice PDF download endpoint for existing invoice records.
- Authenticated workspace JSON export endpoint at `GET /api/privacy/export`.
- Render Blueprint for API + managed PostgreSQL and Vercel setup instructions.
- Production JWT secret validation.
- Backend test starter and dependencies.
- Secret-free `.env.example` templates.

## Still requires account-owner action
1. Create/verify Stripe account and configure a webhook at `https://YOUR-RENDER-API.onrender.com/api/webhooks/stripe`; subscribe to `checkout.session.completed`.
2. Add STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in Render environment variables.
3. Set HTTPS success/cancel URLs. Frontend success/cancel pages must be implemented/confirmed before live checkout.
4. Verify a sender domain in Resend, configure SPF/DKIM/DMARC, then set RESEND_API_KEY and EMAIL_FROM in Render.
5. Deploy the Render Blueprint and Vercel frontend, then set exact CORS_ORIGINS and NEXT_PUBLIC_API_URL.
6. Enable managed PostgreSQL backups/PITR and test a restore.
7. Conduct a GDPR/legal review. The JSON export endpoint is provided; deletion, retention, lawful basis, processor agreements, and user-facing privacy controls still need product/legal decisions.
8. German VAT invoice compliance is not certified by the basic PDF endpoint. Confirm mandatory invoice fields, tax treatment, numbering, small-business rules if applicable, and e-invoicing obligations with a qualified German tax professional.
9. Role-based multi-user permissions and complete audit logging are not implemented by this integration patch.
10. Automated test suite and full staging end-to-end testing must pass before production launch.

## Important
- Never commit `.env`, `.env.local`, database dumps, or API keys.
- Any API key previously shared in a ZIP or chat should be revoked and replaced.
- Do not use `docker compose down -v`; it deletes the local database volume.
- Back up production data before migrations or destructive operations.
