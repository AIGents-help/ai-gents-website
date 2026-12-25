// One-page client handout: five easy packages that all start with the Google Business Profile, one
// monthly plan to run everything, and a short list of add-ons. External use only, so it never shows
// costs, notes or internal wording.
// Prices are never written here. Each package, the monthly plan and each add-on has its own row in
// the service menu, so prices are edited in The Office. Rows are matched by id, so renaming one is
// safe; anything switched off or unpriced is left off the sheet.
import { MENU, cash, priceText } from '/js/office-services.js';

// Service menu sections that show the print button.
export const PACKAGE_GROUPS = ['Customer packages', 'Websites, booking and payments'];

const ID = {
 introduction: '57c6434d-0946-43fd-9ae2-512f8c556beb', handshake: 'a126b524-ecd1-4061-961a-ae3fd3f73877', handshakeRedesign: '6ca08dcd-129a-4c25-a883-c9de563f638e',
 appointment: '442967a9-0c08-403c-905f-b1a9e5c67ed0', storefront: '2e6a06d0-cba8-496e-9fe7-51f80896a37a', fullSuit: '56f36fad-74ad-4e08-b67e-2270a6f47d1a',
 care: '3df0a1de-5950-49e8-9948-ec7cc8ef70f2', hosting: '37a4f0d5-1263-4657-bd44-9697128bc64e', email: '8c129e2c-043f-4658-81ba-5e05956edb88',
 reviews: '699faf01-e679-41a7-bb3c-6c26e6211ddf', onsite: 'a643b72d-7ea2-4eb6-b1f9-4b68da8c68d1',
 social: '084f1086-3bbc-401e-aed6-fefb200fbe56', ads: 'a86029fc-a03e-44f6-852e-288973c108fd', newsletter: '5deeb843-a7ad-4c3b-bbb3-95bd1776b68a',
 desk: '30b78d79-c29b-4d9a-b700-053b0ecb9140', quotes: '16248e48-fff2-405e-ae4d-979e143ca78d', automation: '8fd7ca19-93bf-474f-8114-720ba16e976f'
};

// varies: the size of the job changes the price, so it prints with an asterisk and a footnote.
const PACKAGES = [
 { name: 'The Introduction', type: 'Google Business Profile', best: 'You want customers to find you.', row: 'introduction',
  gets: ['Google profile set up', 'Apple, Bing, Yelp and Facebook listings', 'Review link + QR code', 'Request and reply templates'] },
 { name: 'The Handshake', type: 'Google + website', best: 'You need a professional home online.', row: 'handshake', redesignRow: 'handshakeRedesign',
  gets: ['All of The Introduction', 'Up to 5 pages', 'Looks great on phones', 'Contact form'] },
 { name: 'The Appointment', varies: true, type: 'Google + booking site', best: 'Customers book you or ask for an estimate.', row: 'appointment',
  gets: ['All of The Introduction', '4 to 6 pages', 'Looks great on phones', 'Booking or estimate requests', 'Card payments'] },
 { name: 'The Storefront', varies: true, type: 'Google + online store', best: 'You sell products or merch.', row: 'storefront',
  gets: ['All of The Handshake', 'Online store, up to 25 products', 'Checkout and payments'] },
 { name: 'The Full Suit', varies: true, type: 'Full business suite', best: 'You want it all running online.', row: 'fullSuit',
  gets: ['All of The Appointment', 'Online store and checkout', 'Paid memberships', 'Customer sign-in area', 'Business email'] }
];

const PLAN = ['Hosting and small site edits', 'Hours and holidays kept right', 'Two Google posts a month', 'Google reviews answered', 'A short monthly update'];
const PLAN_LIMITS = 'One location, up to 30 minutes of edits and 10 review replies a month.';

const ADDONS = [
 ['Get found and trusted', [
  ['reviews', 'Review Management', 'Every Google, Yelp and Facebook review answered, plus steady review requests'],
  ['onsite', 'Reviews on your website', 'Your live Google reviews, shown on your site'],
  ['email', 'Email at your business name', 'Already included in The Full Suit']]],
 ['Bring customers in', [
  ['social', 'Social media posting', 'About 12 posts a month on up to two platforms, approved by you'],
  ['newsletter', 'Email newsletter', 'One or two emails a month to your customers'],
  ['ads', 'Local ads', 'Google and Facebook ads, set up and managed. Monthly fee is 15% of ad spend if that comes to more']]],
 ['Save yourself time', [
  ['desk', 'AI Front Desk', 'Answers common questions by text, website chat or social message'],
  ['quotes', 'Quote & Follow-up Assistant', 'Turns job notes into quotes and drafts the follow-ups'],
  ['automation', 'One automation', 'For example, a new lead is saved and texted to you', true]]]
];

const CONTACTS = [['Tony', '(215) 867-9325', 'tony@aigents.help'], ['Soni', '(302) 307-2597', 'soni@aigents.help']];

const has = v => v !== null && v !== undefined;

export function packageSheetData(rows) {
 const menu = new Map((rows[MENU] || []).filter(s => s.active !== false && (has(s.price_cents) || has(s.monthly_cents))).map(s => [s.id, s]));
 const get = key => menu.get(ID[key]);
 const packages = PACKAGES.filter(p => has(get(p.row)?.price_cents)).map(p => ({ ...p,
  once: Number(get(p.row).price_cents), monthly: Number(get(p.row).monthly_cents || 0), redesign: has(get(p.redesignRow)?.price_cents) ? Number(get(p.redesignRow).price_cents) : null
 })).sort((a, b) => a.once - b.once);
 const addons = ADDONS.map(([group, list]) => [group, list.filter(([k]) => get(k)).map(([k, name, text, varies]) => ({ name, text, price: priceText(get(k)) + (varies ? '*' : '') }))]).filter(([, list]) => list.length);
 return { packages, addons, care: get('care'), hosting: get('hosting') };
}

export function packageSheetHtml(rows, origin) {
 const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }[c]));
 const { packages, addons, care, hosting } = packageSheetData(rows);
 const card = p => '<article' + (p.name === 'The Full Suit' ? ' class="full"' : '') + '><p class="type">' + esc(p.type) + '</p><h2>' + esc(p.name) + '</h2>' +
  '<p class="price">' + esc(cash(p.once)) + (p.varies ? '*' : '') + (p.redesign ? '<small>new site</small></p><p class="price alt">' + esc(cash(p.redesign)) + '<small>redesign</small>' : '') + '</p><p class="mo">' + (p.monthly ? 'one time, then ' + esc(cash(p.monthly)) + '/month' : 'one time') + '</p>' +
  '<p class="best"><b>Best if:</b> ' + esc(p.best) + '</p><ul>' + p.gets.map(g => '<li>' + esc(g) + '</li>').join('') + '</ul><p class="pick"><i class="box"></i>This one</p></article>';
 const plan = !has(care?.monthly_cents) ? '' : '<section class="plan"><div class="offer"><h2><i class="box"></i>We run it for you</h2><p class="price">' + esc(cash(care.monthly_cents)) + '<small>a month</small></p></div>' +
  '<div class="does"><ul>' + PLAN.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul><p>' + esc(PLAN_LIMITS) + ' Included in The Full Suit.' + (has(hosting?.monthly_cents) ? ' Hosting alone: ' + esc(cash(hosting.monthly_cents)) + '/month.' : '') + '</p></div></section>';
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AI Gents packages</title>' +
  '<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@500;600&family=DM+Sans:wght@400;500;600;700&display=swap" rel="stylesheet"><style>' +
  '@page{size:letter landscape;margin:0}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
  'body{margin:0;background:#e9e7e1;color:#1d1d1f;font:400 9.6pt/1.3 "DM Sans",Arial,sans-serif}h1,h2,h3,p,ul{margin:0;padding:0}' +
  '.toolbar{display:flex;gap:12px;align-items:center;max-width:11in;margin:16px auto;padding:0 8px;font-size:13px}.toolbar button{border:0;padding:10px 18px;border-radius:5px;background:#1b1a18;color:#fff;font:600 14px "DM Sans",Arial,sans-serif;cursor:pointer}' +
  '.sheet{width:11in;height:8.5in;margin:0 auto 24px;background:#fff;display:flex;flex-direction:column;overflow:hidden}' +
  'header{background:#0c0c0c;color:#f5f4f0;display:flex;align-items:center;gap:.2in;padding:.11in .45in;border-bottom:4px solid #c8a96e}' +
  '.mark{height:.68in;width:auto;flex:none}' +
  '.brand{font:600 10pt "DM Sans",Arial,sans-serif;letter-spacing:.2em;color:#c8a96e}h1{font:500 21pt/1.15 "Playfair Display",Georgia,serif}header .for{margin-left:auto;width:2.7in;font-size:9pt;color:#c3c6cf}.for span{display:block;border-bottom:1px solid #8b8574;height:.25in}' +
  'main{flex:1;display:flex;flex-direction:column;justify-content:space-between;padding:.14in .45in .1in}' +
  '.packs{display:grid;grid-template-columns:repeat(' + Math.max(1, packages.length) + ',1fr);gap:.12in}article{border:1px solid #cfc8b8;border-top:4px solid #c8a96e;padding:.11in .12in;display:flex;flex-direction:column}' +
  'article.full{background:#faf6ec;border-color:#c8a96e}.type{font-weight:700;font-size:10pt;color:#7a5c22}h2{white-space:nowrap;font:600 14.5pt/1.25 "Playfair Display",Georgia,serif}.price{font:700 20pt/1.2 "DM Sans",Arial,sans-serif;margin-top:.04in}.price small{font-weight:500;font-size:9.6pt;margin-left:.06in;color:#4b4945}.price.alt{font-size:14pt;margin-top:0;color:#7a5c22}.mo{color:#55534e;font-size:9pt}.best{margin:.08in 0}' +
  'ul{list-style:none;flex:1}li{padding:.018in 0 .018in .19in;position:relative}li:before{content:"";position:absolute;left:.02in;top:.065in;width:.09in;height:.045in;border:solid #a37c33;border-width:0 0 2px 2px;transform:rotate(-45deg)}' +
  '.box{display:inline-block;width:.15in;height:.15in;border:1.4px solid #1d1d1f;background:#fff;border-radius:2px;flex:none}.pick{display:flex;align-items:center;gap:.08in;font-weight:700;border-top:1px solid #ddd5c3;margin-top:.08in;padding-top:.08in}' +
  '.plan{background:#0c0c0c;color:#f5f4f0;border-left:6px solid #c8a96e;display:flex;align-items:center;gap:.3in;padding:.09in .22in}.offer{flex:none}.offer h2{display:flex;align-items:center;gap:.1in}.plan .price{color:#c8a96e;font-size:25pt;line-height:1.1;margin:0}.plan .price small{color:#f5f4f0;font-size:11pt}' +
  '.does{flex:1;border-left:1px solid #4a4433;padding-left:.3in}.does ul{display:grid;grid-template-columns:repeat(3,auto);gap:.02in .2in;font-weight:500;font-size:10pt}.does li:before{border-color:#c8a96e}.does p{font-size:8.4pt;color:#c3c6cf;margin-top:.05in}' +
  '.addhead{font:600 14pt/1.2 "Playfair Display",Georgia,serif;margin-bottom:.06in}.adds{display:grid;grid-template-columns:repeat(' + Math.max(1, addons.length) + ',1fr);gap:.25in}h3{font:700 10pt "DM Sans",Arial,sans-serif;color:#7a5c22;border-bottom:1.5px solid #c8a96e;padding-bottom:.03in}' +
  '.add{display:flex;gap:.09in;padding-top:.065in}.add .box{margin-top:.01in}.add div{flex:1}.add .top{display:flex;justify-content:space-between;gap:.08in;font-weight:700}.add .top span:last-child{white-space:nowrap}.add small{display:block;font-size:8.6pt;line-height:1.28;color:#4b4945}' +
  '.total{display:flex;align-items:flex-end;gap:.2in;font-weight:700}.total span{flex:1;display:flex;align-items:flex-end;gap:.07in;white-space:nowrap}.total span:after{content:"";flex:1;border-bottom:1px solid #1d1d1f}' +
  'footer{border-top:1px solid #cfc8b8;margin:0 .45in;padding:.07in 0 .16in;display:flex;justify-content:space-between;gap:.3in;font-size:8.4pt;color:#4b4945}footer div:last-child{text-align:right;white-space:nowrap}' +
  '@media print{body{background:#fff}.toolbar{display:none}.sheet{margin:0;height:8.48in}}' +
  '</style></head><body><div class="toolbar"><button onclick="window.print()">Print / Save as PDF</button><span>One page, landscape. Prices come from your service menu.</span></div>' +
  '<div class="sheet"><header><img class="mark" src="' + origin + '/images/gent-mark-gold.png" alt=""><div><p class="brand">AI GENTS</p><h1>Pick the package that fits your business</h1></div><div class="for">Prepared for<span></span></div></header><main>' +
  '<section class="packs">' + packages.map(card).join('') + '</section>' +
  plan +
  (addons.length ? '<section><p class="addhead">Add what you need, now or later</p><div class="adds">' + addons.map(([g, list]) => '<div><h3>' + esc(g) + '</h3>' +
   list.map(a => '<div class="add"><i class="box"></i><div><p class="top"><span>' + esc(a.name) + '</span><span>' + esc(a.price) + '</span></p><small>' + esc(a.text) + '</small></div></div>').join('') + '</div>').join('') + '</div></section>' : '') +
  '<section class="total"><span>One-time total $</span><span>Monthly total $</span><span>Date</span></section></main>' +
  '<footer><div>Outside costs such as your domain, mailbox, card processing, text messages and ad spend are billed to you by those companies.<br><b>*Final price depends on the size of the project. We confirm it in writing before any work starts.</b></div>' +
  '<div>' + CONTACTS.map(c => '<b>' + esc(c[0]) + '</b> ' + esc(c[1]) + ' · ' + esc(c[2])).join('<br>') + '</div></footer></div></body></html>';
}

export function openPackageSheet({ rows }) {
 const popup = window.open('', '_blank');
 if (!popup) return false;
 popup.opener = null;
 popup.document.open(); popup.document.write(packageSheetHtml(rows, window.location.origin)); popup.document.close(); popup.focus();
 return true;
}
