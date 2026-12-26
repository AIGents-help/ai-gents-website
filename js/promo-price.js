// The rules for promotions, used by The Office. The website gets its prices from the database function
// ag_public_promotions(), which follows the same rules; tests/promotions.mjs checks that the two agree.
// A promotion is on between its start and end, while spots are left. Promotions are never added together:
// a service gets the one that costs least over a year.
export const PROMOS = 'ag_promotions';
const has = v => v !== null && v !== undefined;
const at = v => v ? new Date(v).getTime() : null;

// Clients who have a promotion now. Stopped services give their spot back.
export const promoClients = (p, features) => new Set((features || []).filter(f => f.promotion_id === p.id && f.status !== 'stopped').map(f => f.profile_key)).size;
export const spotsLeft = (p, features) => has(p.max_clients) ? Math.max(0, p.max_clients - promoClients(p, features)) : null;

// 'off', 'scheduled', 'running', 'full' or 'ended'
export function promoState(p, features, now = Date.now()) {
 if (has(p.ends_at) && at(p.ends_at) <= now) return 'ended';
 if (!p.enabled) return 'off';
 if (at(p.starts_at) > now) return 'scheduled';
 return spotsLeft(p, features) === 0 ? 'full' : 'running';
}
export const covers = (p, item) => !!p.all_services || (p.item_ids || []).includes(item.id);
function saleCents(regular, part, p) {
 if (!has(regular)) return null;
 const r = Number(regular); if (p.applies_to !== part && p.applies_to !== 'both') return r;
 // Percent has at most two decimals; whole-number math keeps half cents the same as in the database.
 const v = p.deal === 'set_price' ? Number(p.value_cents) : p.deal === 'amount_off' ? r - Number(p.value_cents) : Math.floor((r * (10000 - Math.round(Number(p.value_percent) * 100)) + 5000) / 10000);
 return Math.min(r, Math.max(0, v));
}
// What a service costs under one promotion, or null when it does not make it cheaper.
export function saleFor(item, p) {
 const once = saleCents(item.price_cents, 'once', p), monthly = saleCents(item.monthly_cents, 'monthly', p);
 return (once || 0) < Number(item.price_cents || 0) || (monthly || 0) < Number(item.monthly_cents || 0) ? { once, monthly, promo: p } : null;
}
// The sale price of a service right now, or null at its regular price.
export function saleNow(item, promos, features, now = Date.now()) {
 if (!item || item.active === false) return null;
 const year = s => (s.once || 0) + 12 * (s.monthly || 0);
 return (promos || []).filter(p => covers(p, item) && promoState(p, features, now) === 'running').map(p => saleFor(item, p)).filter(Boolean)
  .sort((a, b) => year(a) - year(b) || at(a.promo.created_at) - at(b.promo.created_at) || (a.promo.id < b.promo.id ? -1 : 1))[0] || null;
}
