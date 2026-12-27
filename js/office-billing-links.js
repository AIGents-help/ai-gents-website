// The payment link on a client's record. Staff make it here and send it themselves: the buttons copy it, or open
// a text or email on this device with the words filled in. Nothing is sent from The Office. The client enters a card
// once on Stripe's page. The work is done by supabase/functions/client-billing; see CLIENT-PAYMENT-LINKS.md.
import { cash, toCents, dollars } from '/js/office-services.js';

export const LINKS = 'ag_billing_links';
const live = () => ['aigents.help', 'www.aigents.help'].includes(location.hostname);
const day = s => s ? new Date(String(s).length === 10 ? s + 'T12:00:00' : s).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : '';
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const urlOf = l => location.origin + '/pay?k=' + l.token;
const first = l => l.starts_on && l.starts_on > today() ? l.starts_on : null;
// "$200 now, then $100 a month starting February 1, 2027"
export function linkTerms(l) {
 const mo = l.monthly_cents ? cash(l.monthly_cents) + ' a month' : '', later = first(l);
 if (!mo) return cash(l.setup_cents) + ' one time';
 return l.setup_cents ? cash(l.setup_cents) + ' setup now, then ' + mo + ' starting ' + (later ? day(later) : 'the day they sign up') : (later ? 'Nothing now, then ' + mo + ' starting ' + day(later) : mo + ' starting the day they sign up');
}
const mine = (p, rows) => { const keys = p.records.map(r => r.key); return (rows[LINKS] || []).filter(l => keys.includes(l.profile_key) && l.livemode === live()).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))); };
const state = (p, rows) => { const all = mine(p, rows); return { open: all.find(l => l.status === 'open'), auto: all.find(l => l.status === 'done' && l.monthly_cents && l.subscription_status !== 'canceled') }; };

export function linkPanel(p, rows, charge, h) {
 if ((rows.__missing || []).includes(LINKS)) return '';
 const { open, auto } = state(p, rows), test = live() ? '' : '<span class="bill-status">Test mode: no real money moves</span> ';
 let body;
 if (auto) {
  const late = ['past_due', 'unpaid'].includes(auto.subscription_status);
  body = '<p>' + (late ? '<strong class="bill-neg">The last card charge did not go through.</strong> Stripe tries again by itself. ' : '') + 'Auto-pay is on: Stripe charges ' + h(cash(auto.monthly_cents)) + ' a month' + (first(auto) ? ', starting ' + h(day(first(auto))) : '') + '.</p>' +
   (charge.monthly !== auto.monthly_cents ? '<p class="bill-warn">This record now adds up to ' + h(cash(charge.monthly)) + ' a month. Stripe keeps charging ' + h(cash(auto.monthly_cents)) + ' until it is changed there.</p>' : '');
 }
 if (open) body = (body || '') + '<p><strong>Link ready, not used yet.</strong> ' + h(linkTerms(open)) + '.</p><div class="crm-actions"><button type="button" class="btn small" data-paylink="copy">Copy link</button><button type="button" class="btn alt small" data-paylink="text">Text it</button><button type="button" class="btn alt small" data-paylink="email">Email it</button><a class="btn alt small" href="' + h(urlOf(open)) + '" target="_blank" rel="noopener">See what they see</a><button type="button" class="btn alt small danger" data-paylink="cancel">Cancel link</button></div><p class="tiny muted">Text and Email open a message for you to read and send. Nothing goes out until you send it.</p>';
 if (!body) body = '<p class="tiny muted">Make a link where they enter a card once. They pay any setup fee due, then the monthly fee is charged by itself. Making the link sends nothing to them.</p>';
 return '<div class="bill-paylink"><h4 class="bill-h">Payment link</h4>' + test + body + (open ? '' : '<div class="crm-actions"><button type="button" class="btn small" data-paylink="new">' + (auto ? 'Link for a one-time charge' : 'Make payment link') + '</button></div>') + '</div>';
}

export function linkWire({ root, supabase, prof, rows, anchor, billing, h, notify, reload, formDialog }) {
 const box = root.querySelector('.bill-paylink'); if (!box) return;
 const { open, auto } = state(prof, rows), info = billing.info || {}, t = billing.totals.charge, c = prof.clients.find(x => x.status === 'active') || prof.clients[0] || {};
 const call = async body => {
  const { data, error } = await supabase.functions.invoke('client-billing', { body });
  if (!error && !data?.error) return data;
  let msg = data?.error; try { msg = msg || (await error?.context?.json())?.error; } catch { }
  notify(msg === 'no_key' ? 'The Stripe key still has to be added in Supabase before links can be made.' : msg || 'Could not reach the payment service. Nothing was changed.'); return null;
 };
 const name = String(info.contact_name || c.contact_name || '').split(' ')[0];
 const words = () => 'Hi' + (name ? ' ' + name : '') + ', here is your secure AI Gents payment link. ' + linkTerms(open) + '. You enter your card once: ' + urlOf(open);
 const act = {
  copy: async () => { try { await navigator.clipboard.writeText(urlOf(open)); notify('Link copied. Paste it wherever you want to send it.'); } catch { window.prompt('Copy this link', urlOf(open)); } },
  text: () => { location.href = 'sms:' + String(info.phone || c.phone || '').replace(/[^\d+]/g, '') + '?&body=' + encodeURIComponent(words()); },
  email: () => { location.href = 'mailto:' + encodeURIComponent(open.email || info.email || c.contact_email || '') + '?subject=' + encodeURIComponent('Your AI Gents payment link') + '&body=' + encodeURIComponent(words()); },
  cancel: async b => { if (!confirm('Cancel this link? It stops working right away.')) return; b.disabled = true; if (await call({ action: 'cancel', id: open.id })) { notify('Link cancelled.'); await reload(); } else b.disabled = false; },
  new: () => {
   const typed = !billing.special && billing.features.some(f => f.special_case && f.status !== 'stopped'), setupPaid = !!info.setup_paid_on;
   const note = 'Filled in from this record: ' + cash(t.once) + ' one time' + (setupPaid ? ' (marked paid ' + day(info.setup_paid_on) + ', so not charged again)' : '') + ' and ' + cash(t.monthly) + ' a month. Check both amounts against what you agreed; they are what the client is charged.' +
    (typed ? ' CAREFUL: Special case is off, so these are standard prices, not the special prices saved for this client.' : '') + (t.yearly ? ' The ' + cash(t.yearly) + ' yearly charge is not included.' : '') + ' No sales tax is added.';
   formDialog({ title: 'Payment link for ' + prof.name, h, note, submit: 'Make link',
    fields: [['setup', 'Charge now, one time, in dollars (0 for nothing)', { value: auto || setupPaid ? '0' : dollars(t.once) || '0' }],
     ...(auto ? [] : [['monthly', 'Then each month, in dollars (0 for none)', { value: dollars(t.monthly) || '0' }], ['starts_on', 'First monthly payment (blank = the day they sign up)', { type: 'date', value: info.monthly_starts }]]),
     ['bill_to', 'Name they see on the page', { required: true, value: info.bill_to || prof.name }], ['email', 'Their email (optional, Stripe asks them if blank)', { type: 'email', max: 320, value: info.email || c.contact_email }]],
    onSubmit: async v => {
     const setup = toCents(v.setup || '0'), monthly = toCents(v.monthly || '0');
     if (setup === null || monthly === null) { notify('Please enter amounts as numbers, like 100 or 99.50.'); return false; }
     if (!setup && !monthly) { notify('Enter an amount to charge now, each month, or both.'); return false; }
     if (!(await call({ action: 'create', profile_key: info.profile_key || anchor, bill_to: v.bill_to, email: v.email, setup_cents: setup, monthly_cents: monthly, starts_on: monthly ? v.starts_on || null : null }))) return false;
     notify('Link made. Nothing has been sent; use Copy, Text or Email when you are ready.'); await reload(); return true;
    } });
  },
 };
 box.querySelectorAll('[data-paylink]').forEach(b => b.onclick = () => act[b.dataset.paylink](b));
}
