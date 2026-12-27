# Digital Properties rentals: archived Dec 27, 2026

Tony's call: the five trade sites (Stamp & Pour, Tap & Flame, Mow & Mulch, Brake & Tread, Comb & Gloss) are templates like the others, not lead sites for rent. Nothing was deleted.

- The five sites are samples: a bar on top says so, they are kept out of search, and the form sends nothing.
- They are listed on `/templates` and can be ordered there, each with the Command Center for its trade.
- `/digital-properties` and its pages redirect to `/templates`. The files are still in the repo.
- The Office: the five are under Off the Rack. Digital Properties stays in the menu, empty. Their rows are still in `ag_lead_sites`.

To bring rentals back, revert the commit that added this file, and redeploy `template-checkout` from the reverted source.
