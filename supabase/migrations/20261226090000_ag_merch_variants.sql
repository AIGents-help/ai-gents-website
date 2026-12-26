-- Colors or versions of a stocked item, each with its own count. Additive only.
alter table public.ag_billable_items add column if not exists variants text[] check (variants is null or cardinality(variants) between 1 and 20);
alter table public.ag_merch_moves add column if not exists variant text check (variant is null or char_length(variant) between 1 and 60);
