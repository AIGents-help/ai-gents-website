// One-page client handout: five website tiers drawn as a staircase. Every tier starts with the
// same basic website and each step adds two more extras of the client's choice. External use
// only, so it never shows costs, notes or internal wording.
// Prices are never written here. They come from the service menu when the sheet is opened:
//   Tier 1 = Standard website. Tier 2 = Website, Booking & Payments (the basics plus two extras).
//   Each later tier adds that same step again. Redesign shows its difference from Tier 1.
// Services are matched by id, so renaming one is safe.
import { MENU, cash } from '/js/office-services.js';

export const PACKAGE_GROUP = 'Websites, booking and payments';

const ID = {
 standard: '4cf9435f-ec5f-484d-aca1-ca12e52ee4d3', booking: '2468fcef-90a0-4cd8-af29-62c99059a7f5',
 redesign: '20c3f497-7c93-4e1b-8a85-ab4a36d75a41', upkeep: '0b252f72-7e3d-4bf5-bbdd-a59e91176eb9'
};
const TIERS = 5, PER_STEP = 2;

// Line icons on a 24 by 24 grid.
const ICON = {
 layout: '<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M3 9h18M10 9v11"/>',
 gallery: '<rect x="3" y="4" width="18" height="16" rx="1.5"/><circle cx="8.5" cy="9.5" r="1.7"/><path d="M3.5 18l5.5-5 4 3.5 3-2.5 4.5 4"/>',
 email: '<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M3.5 6.5l8.5 7 8.5-7"/>',
 form: '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/>',
 calendar: '<rect x="3" y="5" width="18" height="16" rx="1.5"/><path d="M3 10h18M8 3v4M16 3v4"/>',
 appointment: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.5l3.5 2"/>',
 pay: '<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M2.5 10h19M6 15h4"/>',
 crm: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.5-4 3-6 6.500-6s6 2 6.500 6M16 5a3.300 3.300 0 010 6M18 14.500c2 .8 3.200 2.700 3.500 5.500"/>',
 menu: '<path d="M7 3v18M4 3v5c0 2 1.300 3 3 3s3-1 3-3V3M17 21v-7M17 14c-2 0-3-2-3-5s1.500-6 3-6z"/>',
 star: '<path d="M12 3l2.700 5.800 6.300.8-4.600 4.300 1.200 6.200L12 17l-5.600 3.100 1.200-6.200L3 9.600l6.300-.8z"/>',
 ask: '<path d="M4 4h16v12H10l-5 4v-4H4z"/><path d="M8 8.500h8M8 12h5"/>',
 social: '<circle cx="6" cy="12" r="2.700"/><circle cx="17.500" cy="5.500" r="2.700"/><circle cx="17.500" cy="18.500" r="2.700"/><path d="M8.400 10.700l6.700-3.900M8.400 13.300l6.700 3.900"/>',
 plus: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>'
};
const BASIC = [['layout', 'Custom layout'], ['gallery', 'Photo gallery'], ['email', 'Business email'], ['form', 'Contact form']];
const EXTRAS = [['calendar', 'Calendar'], ['appointment', 'Appointment booking'], ['pay', 'Payments and ordering'], ['crm', 'Customer list (CRM)'], ['menu', 'Online menu'],
 ['star', 'Google reviews on your site'], ['ask', 'Review Kick-Start'], ['social', 'Social profile setup'], ['plus', 'Something else?']];
const CONTACTS = [['Tony', '(215) 867-9325', 'tony@aigents.help'], ['Soni', '(302) 307-2597', 'soni@aigents.help']];

// Null when the two services that set the tier prices are off or unpriced.
export function packageSheetData(rows) {
 const get = key => (rows[MENU] || []).find(s => s.id === ID[key] && s.active !== false);
 const base = Number(get('standard')?.price_cents || 0), step = Number(get('booking')?.price_cents || 0) - base;
 if (!(base > 0) || !(step > 0)) return null;
 const redesign = Number(get('redesign')?.price_cents || 0);
 return { tiers: Array.from({ length: TIERS }, (_, i) => ({ n: i + 1, extras: i * PER_STEP, price: base + step * i })), redesign: redesign ? redesign - base : null, monthly: Number(get('upkeep')?.monthly_cents || 0) };
}

export function packageSheetHtml(data, origin) {
 const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }[c]));
 const icon = k => '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[k] + '</svg>';
 const { tiers, redesign, monthly } = data;
 const column = t => {
  const last = t.n === tiers.length, rowsUp = [];
  for (let r = t.n - 1; r >= 1; r--) rowsUp.push('<div class="row' + (r === t.n - 1 ? ' new' : '') + '">' + Array.from({ length: PER_STEP }, (_, i) => '<span>Extra ' + ((r - 1) * PER_STEP + i + 1) + '</span>').join('') + '</div>');
  return '<div class="tier"><p class="name"><i class="box"></i>Tier ' + t.n + '</p><p class="price">' + esc(cash(t.price)) + (last ? '+' : '') + '</p>' +
   '<p class="sum">' + (t.extras ? 'Basic + ' + t.extras + (last ? ' or more' : '') + ' extras' : 'The basic website') + '</p>' + rowsUp.join('') + '<div class="base">Basic website</div></div>';
 };
 const notes = [
  redesign === null ? '' : '<b>Already have a site?</b> ' + (redesign > 0 ? 'We can redesign it: add ' + esc(cash(redesign)) + ' to any tier.' : redesign < 0 ? 'We can redesign it: take ' + esc(cash(-redesign)) + ' off any tier.' : 'We can redesign it at the same price.'),
  monthly ? '<b>Every tier:</b> ' + esc(cash(monthly)) + '/month for hosting and small edits.' : ''
 ].filter(Boolean);
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AI Gents website tiers</title>' +
  '<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@500;600&family=DM+Sans:wght@400;500;600;700&display=swap" rel="stylesheet"><style>' +
  '@page{size:letter landscape;margin:0}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
  'body{margin:0;background:#e9e7e1;color:#1d1d1f;font:400 11pt/1.35 "DM Sans",Arial,sans-serif}h1,h2,p{margin:0}' +
  '.toolbar{display:flex;gap:12px;align-items:center;max-width:11in;margin:16px auto;padding:0 8px;font-size:13px}.toolbar button{border:0;padding:10px 18px;border-radius:5px;background:#1b1a18;color:#fff;font:600 14px "DM Sans",Arial,sans-serif;cursor:pointer}' +
  '.sheet{width:11in;height:8.5in;margin:0 auto 24px;background:#fff;display:flex;flex-direction:column;overflow:hidden}' +
  'header{background:#0c0c0c;color:#f5f4f0;display:flex;align-items:center;gap:.2in;padding:.14in .45in;border-bottom:4px solid #c8a96e}.mark{height:.74in;width:auto;flex:none}' +
  '.brand{font-weight:600;font-size:10pt;letter-spacing:.2em;color:#c8a96e}h1{font:500 22pt/1.15 "Playfair Display",Georgia,serif}.for{margin-left:auto;width:2.7in;font-size:9pt;color:#c3c6cf}.for span{display:block;border-bottom:1px solid #8b8574;height:.25in}' +
  'main{flex:1;display:flex;flex-direction:column;justify-content:space-between;padding:.16in .45in .14in}' +
  '.stairs{position:relative;display:grid;grid-template-columns:repeat(' + tiers.length + ',1fr);gap:.12in;align-items:end}' +
  '.key{position:absolute;left:0;top:.1in;font-size:10pt;color:#4b4945}.key h2{margin-bottom:.06in;color:#1d1d1f}.key p{display:flex;align-items:center;gap:.08in;padding-top:.04in}.key i{width:.24in;height:.16in;border-radius:2px;border:1px solid #c8a96e}.key .n{background:#c8a96e}.key .o{background:#f6eeda}' +
  '.name{display:flex;align-items:center;gap:.08in;font-weight:700;color:#7a5c22}.box{width:.17in;height:.17in;border:1.5px solid #1d1d1f;border-radius:2px;background:#fff;flex:none}.price{font-weight:700;font-size:22pt;line-height:1.15}.sum{font-size:10pt;color:#4b4945;margin-bottom:.07in}' +
  '.row{display:grid;grid-template-columns:1fr 1fr;gap:.05in;margin-bottom:.05in}.row span{height:.5in;display:flex;align-items:center;justify-content:center;background:#f6eeda;border:1px solid #dcc9a0;border-radius:3px;font-size:9.5pt;color:#5f5238}.row.new span{background:#c8a96e;border-color:#c8a96e;color:#1d1d1f;font-weight:700}' +
  '.base{height:.66in;display:flex;align-items:center;justify-content:center;background:#0c0c0c;color:#f5f4f0;border-radius:3px;font-weight:600}' +
  '.notes{display:flex;justify-content:space-between;gap:.3in;background:#faf6ec;border-left:4px solid #c8a96e;padding:.08in .16in;font-size:10.5pt}' +
  'h2{font:600 15pt/1.2 "Playfair Display",Georgia,serif}.parts{display:grid;grid-template-columns:2.5in 1fr;gap:.35in}.parts h2{margin-bottom:.08in}.parts small{font:400 9.5pt "DM Sans",Arial,sans-serif;color:#4b4945;margin-left:.08in}' +
  '.grid{display:grid;gap:.09in .16in}.basic{grid-template-columns:1fr}.extra{grid-template-columns:repeat(3,1fr)}.item{display:flex;align-items:center;gap:.09in;font-weight:500;font-size:10.5pt;line-height:1.2}.item svg{width:.33in;height:.33in;flex:none;fill:none;stroke:#8d6a28;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}' +
  '.basic .item{min-height:.33in}.extra .item{min-height:.42in}.parts>div+div{border-left:1px solid #ddd5c3;padding-left:.35in}' +
  'footer{border-top:1px solid #cfc8b8;margin:0 .45in;padding:.07in 0 .15in;display:flex;justify-content:space-between;gap:.3in;font-size:8.6pt;color:#4b4945}footer div:last-child{text-align:right;white-space:nowrap}' +
  '@media print{body{background:#fff}.toolbar{display:none}.sheet{margin:0;height:8.48in}}' +
  '</style></head><body><div class="toolbar"><button onclick="window.print()">Print / Save as PDF</button><span>One page, landscape. Prices come from your service menu.</span></div>' +
  '<div class="sheet"><header><img class="mark" src="' + origin + '/images/gent-mark-gold.png" alt=""><div><p class="brand">AI GENTS</p><h1>Start with the basics. Build from there.</h1></div><div class="for">Prepared for<span></span></div></header><main>' +
  '<section class="stairs"><div class="key"><h2>Each tier adds two more extras</h2><p><i class="n"></i>New in this tier</p><p><i class="o"></i>Carried up from the tier before</p></div>' + tiers.map(column).join('') + '</section>' +
  (notes.length ? '<section class="notes">' + notes.map(x => '<p>' + x + '</p>').join('') + '</section>' : '') +
  '<section class="parts"><div><h2>What basic covers</h2><div class="grid basic">' + BASIC.map(([k, t]) => '<div class="item">' + icon(k) + esc(t) + '</div>').join('') + '</div></div>' +
  '<div><h2>Pick your extras<small>Mix and match to fill your tier</small></h2><div class="grid extra">' + EXTRAS.map(([k, t]) => '<div class="item"><i class="box"></i>' + icon(k) + '<span>' + esc(t) + '</span></div>').join('') + '</div></div></section></main>' +
  '<footer><div>Bigger builds, like an online store or customer sign-in area, are quoted separately. Outside costs such as your domain, mailbox<br>and card processing are billed by those companies. We confirm everything in a written proposal before work starts.</div>' +
  '<div>' + CONTACTS.map(c => '<b>' + esc(c[0]) + '</b> ' + esc(c[1]) + ' · ' + esc(c[2])).join('<br>') + '</div></footer></div></body></html>';
}

// Returns an error message to show, or an empty string when the sheet opened.
export function openPackageSheet({ rows }) {
 const data = packageSheetData(rows);
 if (!data) return 'Turn on and price Standard website and Website, Booking & Payments first. They set the tier prices.';
 const popup = window.open('', '_blank');
 if (!popup) return 'Allow pop-ups for this site to open the printable sheet.';
 popup.opener = null;
 popup.document.open(); popup.document.write(packageSheetHtml(data, window.location.origin)); popup.document.close(); popup.focus();
 return '';
}
