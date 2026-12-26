-- Google review cards: $20 each, 5 for $60, 10 for $100, on the Service menu and the public site (the going price for tap cards, Dec 26 2026).
-- The pack prices are typed on google-review-kickstart.html; change them there and in the note together.
update public.ag_billable_items set price_cents = 2000, active = true, on_website = true, updated_at = now(),
 description = 'A card customers tap with their phone to open the business''s own Google review form.', notes = '5 for $60, 10 for $100'
 where name = 'Google review cards' and merch_type = 'stock' and price_cents is null;
