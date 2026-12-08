# Stripe Checkout — сервисный сбор

1. Apply `supabase/offers.sql` (if not already applied), then `supabase/offers-stripe.sql` in Supabase SQL Editor.
2. Configure server environment variables in the hosting project, initially using Stripe test mode:
   - `STRIPE_SECRET_KEY` — sk_test_... (never commit or expose to browser)
   - `STRIPE_WEBHOOK_SECRET` — whsec_... from the matching webhook endpoint
   - `SUPABASE_SERVICE_ROLE_KEY` — existing server-only Supabase key
   - `NEXT_PUBLIC_SITE_URL` — trusted site origin, default https://azukita.pro
3. Register webhook URL `https://azukita.pro/api/stripe/webhook` in Stripe, selecting `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Use a separate endpoint and credentials for test/live modes. Redeploy after setting variables.
4. Test in test mode using Stripe's test card 4242 4242 4242 4242, future expiry and any CVC.

Acceptance checks:
- €500 offer => €50 service fee, €450 balance; €50 offer => €10 fee, €40 balance. The fee is included in offer price; the remainder is clamped at zero if the minimum exceeds the price.
- Only the authenticated client may initiate checkout; others get 404, anonymous gets 401.
- Repeat click/cancel and retry reuse open session. Expired sessions can be recreated; uncertain attempts older than 23 hours require manual reconciliation before retry.
- Redirect alone cannot mark an offer paid. The result page polls the database until verified webhook updates it.
- Invalid signature, wrong currency, wrong amount and stale attempt cannot mark paid. Duplicate webhook is safe.
- All funds go to the Stripe account associated with the secret key; no Connect or automatic transfer.
- Do not enable live mode until all checks complete.

Stripe REST is used directly to avoid new dependency or lockfile changes. This implementation only enables card payment.
