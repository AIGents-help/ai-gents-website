# Off the Rack and Tailored: how buying works

- Page: `/templates` (also `/off-the-rack`). Form: `js/templates-order.js`. Server: `supabase/functions/template-checkout`.
- Prices come from the Office Service menu entries "Off the Rack" and "Tailored". Change them there; the page and Stripe follow.
- aigents.help uses live Stripe, Vercel previews use test Stripe. No key for a mode means no checkout there: the form sends an order request instead.
- Keys (Supabase > Edge Functions > Secrets, never in code or chat), restricted keys from the AI Gents Stripe account:
  - `AG_STRIPE_TEST_RESTRICTED_KEY` (starts `rk_test_`)
  - `AG_STRIPE_LIVE_RESTRICTED_KEY` (starts `rk_live_`)
  - Permissions: Checkout Sessions, Products, Prices and Webhook Endpoints: write. Customers and Subscriptions: read.
- Products, prices and the webhook are made in Stripe on the first order in each mode.
- A live sale adds the buyer to the CRM as an active client with the service, its fees, billing details and tasks. A test sale is only listed as a test on the Off the Rack page.
- Emails: confirmation to the buyer, alert to contact@aigents.help. In test mode both go to contact@aigents.help. Cancellations and failed cards also send an alert.
- Sales tax: Stripe Tax adds it on top at checkout and on every renewal. Both versions use the tax code for business software used online (`txcd_10103001`). Stripe Tax must be on in the AI Gents account with the business address and a registration for each state where tax is collected (Pennsylvania first). Without a registration Stripe charges no tax there; with Stripe Tax off, checkout does not open.
- The setup fee is refundable until work starts (Tony, Dec 25 2026).
- Not set up: self-service cancelling. Cancel a client in Stripe; the Office follows.
- Tests: `node tests/template-checkout.mjs`
