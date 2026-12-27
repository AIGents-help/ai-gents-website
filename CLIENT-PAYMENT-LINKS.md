# Client payment links

- Where: a client's record in The Office, Services & billing, **Payment link**. Owner or admin only.
- Making a link fixes the amounts and sends nothing. Copy, Text and Email are for the person signed in to send it; Text and Email open a filled-in message on their device.
- The client opens `/pay?k=...` (`pay.html`, `js/pay.js`), sees what is due today and each month, and enters a card on Stripe's page. A setup fee is charged at once. The monthly fee starts on the "Monthly fee starts" date, or the day they sign up when that date is empty or past. A start date less than two days away moves out to two days, which is Stripe's minimum.
- The link does not run out. Making a new one cancels the old one. A client already on auto-pay can only get one-time links.
- Server: `supabase/functions/client-billing`, deployed with JWT checks off (it checks staff itself). Table `ag_billing_links`; only the function writes.
- Same modes and keys as `OFF-THE-RACK-CHECKOUT.md`: aigents.help is live, Vercel previews are test. The key also needs **Invoices: read**. Without a key no link can be made. The webhook is made on the first link.
- After a live sign-up the record shows auto-pay on, the Stripe customer and the email they used. Every payment lands in Billing / Accounting by itself (`ag_payments.stripe_ref` keeps each to one row). Test links change nothing on the record.
- Alerts about sign-ups, failed cards and cancellations go to contact@aigents.help only.
- Changing or stopping a monthly amount is done in Stripe. The record warns when its prices no longer match. Refunds are not taken off in Accounting.
- No sales tax is added. Yearly charges are not included.
- Tests: `node tests/client-billing.mjs`
