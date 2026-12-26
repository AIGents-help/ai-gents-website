# Billing & Accounting, and Merchandise

Two staff pages in The Office. They write things down; nothing charges, invoices or contacts anyone.

- **Billing & Accounting** (`js/office-money.js`): *Billing* shows what each client owes and payments received. *Accounting* shows money in, money out, profit, a tax set-aside and a spreadsheet for the tax preparer.
- **Merchandise** (`js/office-merch.js`): AI Gents merch, stocked items to sell, and items customized for clients (`ag_billable_items.merch_type`). The first two have stock counts and reorder reminders.
- The sums are in `js/money-math.js`. Check them with `node tests/money.mjs`.

Tables: `ag_payments`, `ag_expenses`, `ag_merch_moves` (migration `20261226060000_ag_money_merch.sql`), staff only.

Rules worth knowing:
- What a client owes follows the prices on their CRM record. A month is paid once any payment is recorded for it.
- Each kind of money is counted once: typed payments, paid merchandise sales, paid AI Scans, live website orders (first payment only) and paid live Stripe invoices. If Stripe invoices are ever switched on, don't also type those payments in.
- Repeating expenses count themselves on every due date. For a price change, stop the old one and add a new one.
- Stock is the sum of `ag_merch_moves.quantity`. An item with colors (`ag_billable_items.variants`) also keeps one count per color (`ag_merch_moves.variant`). Buying stock counts as money out by itself.
- Custom items are made to order. One order writes two `ag_merch_moves` rows with the same `order_id`: what it cost us and what we charged. Undo removes both.
- An item without a price stays off the Service menu. AI Gents' own merch starts off it too.
- A client's CRM profile has a Merchandise block (`merchSection`). It reads and writes the same rows as the Merchandise page, so an order is entered once.
