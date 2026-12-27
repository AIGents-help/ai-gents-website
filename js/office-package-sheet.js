// One-page client handout: five easy packages that all start with the Google Business Profile, plus a short
// list of add-ons. External use only, so it never shows costs, notes or internal wording.
// Prices are never written here. They come from the service menu when the sheet is opened, and a
// package's price is the sum of the services in it. Services are matched by id, so renaming one
// is safe; a package or add-on whose service is off or unpriced is left off the sheet.
import { MENU, cash } from '/js/office-services.js';

export const PACKAGE_GROUP = 'Websites, booking and payments';

const ID = {
 standard: '4cf9435f-ec5f-484d-aca1-ca12e52ee4d3', booking: '2468fcef-90a0-4cd8-af29-62c99059a7f5',
 store: 'ab922587-9b01-4623-bde4-f0f582afb742', members: '99eb3f20-56df-4750-925e-1c65e8e6132c',
 portal: 'db7b0410-ad5d-4a40-a32e-97cd68ddb7bf', email: '8c129e2c-043f-4658-81ba-5e05956edb88',
 upkeep: '0b252f72-7e3d-4bf5-bbdd-a59e91176eb9', redesign: '20c3f497-7c93-4e1b-8a85-ab4a36d75a41',
 kickstart: 'fd25ec63-91a4-4240-8e5a-c0c53529f642', reviews: '699faf01-e679-41a7-bb3c-6c26e6211ddf', onsite: 'a643b72d-7ea2-4eb6-b1f9-4b68da8c68d1',
 social: '084f1086-3bbc-401e-aed6-fefb200fbe56', ads: 'a86029fc-a03e-44f6-852e-288973c108fd', newsletter: '5deeb843-a7ad-4c3b-bbb3-95bd1776b68a',
 desk: '30b78d79-c29b-4d9a-b700-053b0ecb9140', quotes: '16248e48-fff2-405e-ae4d-979e143ca78d', automation: '8fd7ca19-93bf-474f-8114-720ba16e976f'
};

// perMailbox: business email is billed monthly for each mailbox. The number of mailboxes differs by client, so that
// fee is printed next to the email line and never added into the package's monthly price.
// varies: the size of the job changes the price, so it prints with an asterisk and a footnote.
const PACKAGES = [
 { name: 'The Introduction', type: 'Google Business Profile', best: 'You want customers to find you.', items: ['kickstart'], noSite: true,
  gets: ['Google profile set up', 'Apple, Bing, Yelp and Facebook listings', 'Review link + QR code', 'Request and reply templates'] },
 { name: 'The Handshake', type: 'Google + website', best: 'You need a professional home online.', items: ['kickstart', 'standard'], redesign: ['kickstart', 'redesign'],
  gets: ['All of The Introduction', 'Up to 5 pages', 'Looks great on phones', 'Contact form'] },
 { name: 'The Appointment', varies: true, type: 'Google + booking site', best: 'Customers book you or ask for an estimate.', items: ['kickstart', 'booking'],
  gets: ['All of The Introduction', '4 to 6 pages', 'Looks great on phones', 'Booking or estimate requests', 'Card payments'] },
 { name: 'The Storefront', varies: true, type: 'Google + online store', best: 'You sell products or merch.', items: ['kickstart', 'standard', 'store'],
  gets: ['All of The Handshake', 'Online store', 'Checkout and payments'] },
 { name: 'The Full Suit', varies: true, type: 'Full business suite', best: 'You want it all running online.', items: ['kickstart', 'booking', 'store', 'members', 'portal', 'email'],
  gets: ['All of The Appointment', 'Online store and checkout', 'Paid memberships', 'Customer sign-in area', 'Business email'], perMailbox: 'Business email' }
];

const ADDONS = [
 ['Get found and trusted', [
  ['reviews', 'Review Management', 'Every review answered, with a monthly report'],
  ['onsite', 'Reviews on your website', 'Your live Google reviews, shown on your site'],
  ['email', 'Business email', 'Monthly fee is per mailbox. Setup is included in The Full Suit']]],
 ['Bring customers in', [
  ['social', 'Social media posts', 'About 12 a month on up to two platforms, approved by you'],
  ['newsletter', 'Email newsletter', 'One or two emails a month to your customers'],
  ['ads', 'Local ads', 'Google and Facebook ads, set up and managed. Monthly fee is 15% of ad spend if that comes to more']]],
 ['Save yourself time', [
  ['desk', 'AI Front Desk', 'Answers common questions by text, website chat or social message'],
  ['quotes', 'Quote & Follow-up Assistant', 'Turns job notes into quotes and follow-ups'],
  ['automation', 'One automation', 'For example, a new lead is saved and texted to you', true]]]
];

const CONTACTS = [['AI Gents', '(484) 836-5191'], ['Tony', '(215) 867-9325', 'tony@aigents.help'], ['Soni', '(302) 307-2597', 'soni@aigents.help']];

const has = v => v !== null && v !== undefined;

// Says which part is paid once and which is monthly, so a client never has to work it out.
const plainPrice = (s, star) => {
 const once = Number(s.price_cents || 0), monthly = Number(s.monthly_cents || 0);
 if (once && monthly) return cash(once) + star + ' setup, then ' + cash(monthly) + '/mo';
 if (monthly) return cash(monthly) + star + '/mo';
 return once ? cash(once) + star + ' one time' : 'Free';
};

export function packageSheetData(rows) {
 const menu = new Map((rows[MENU] || []).filter(s => s.active !== false && (has(s.price_cents) || has(s.monthly_cents))).map(s => [s.id, s]));
 const get = key => menu.get(ID[key]);
 const sum = keys => keys.reduce((n, k) => n + Number(get(k).price_cents || 0), 0);
 const mailbox = Number(get('email')?.monthly_cents || 0);
 const packages = PACKAGES.filter(p => p.items.every(get)).map(p => ({ ...p,
  once: sum(p.items), redesign: p.redesign?.every(get) ? sum(p.redesign) : null,
  gets: p.gets.map(g => g === p.perMailbox && mailbox ? g + ' (+' + cash(mailbox) + '/mo per mailbox)' : g),
  monthly: p.items.reduce((n, k) => n + (k === 'email' ? 0 : Number(get(k).monthly_cents || 0)), p.noSite ? 0 : Number(get('upkeep')?.monthly_cents || 0))
 })).sort((a, b) => a.once - b.once);
 const addons = ADDONS.map(([group, list]) => [group, list.filter(([k]) => get(k)).map(([k, name, text, varies]) => ({ name, text, price: plainPrice(get(k), varies ? '*' : '') }))]).filter(([, list]) => list.length);
 return { packages, addons, upkeep: get('upkeep'), redesign: get('redesign') };
}

export function packageSheetHtml(rows, origin) {
 const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }[c]));
 const { packages, addons, upkeep, redesign } = packageSheetData(rows);
 const card = p => '<article' + (p.name === 'The Full Suit' ? ' class="full"' : '') + '><p class="type">' + esc(p.type) + '</p><h2>' + esc(p.name) + '</h2>' +
  '<p class="price">' + esc(cash(p.once)) + (p.varies ? '*' : '') + (p.redesign ? '<small>new site</small></p><p class="price alt">' + esc(cash(p.redesign)) + '<small>redesign</small>' : '') + '</p><p class="mo">' + (p.monthly ? 'one time, then ' + esc(cash(p.monthly)) + '/month' : 'one time') + '</p>' +
  '<p class="best"><b>Best if:</b> ' + esc(p.best) + '</p><ul>' + p.gets.map(g => '<li>' + esc(g) + '</li>').join('') + '</ul><p class="pick"><i class="box"></i>This one</p></article>';
 const extras = [
  upkeep ? '<b>Your ' + esc(cash(upkeep.monthly_cents)) + '/month covers</b> your website: hosting, up to 30 minutes of small edits a month (new hours, a photo, a price) and watching your domain renewal.' : '',
  upkeep ? '<b>It doesn\u2019t cover</b> Google posts, review replies, new pages, social media or ads. Those are priced separately.' : '',
  redesign ? '<b>Already have a site?</b> A redesign gives it a new look, using the content you have.' : ''
 ].filter(Boolean);
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AI Gents packages</title>' +
  '<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@500;600&family=DM+Sans:wght@400;500;600;700&display=swap" rel="stylesheet"><style>' +
  '@page{size:letter landscape;margin:0}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
  'body{margin:0;background:#e9e7e1;color:#1d1d1f;font:400 9.6pt/1.35 "DM Sans",Arial,sans-serif}h1,h2,h3,p,ul{margin:0;padding:0}' +
  '.toolbar{display:flex;gap:12px;align-items:center;max-width:11in;margin:16px auto;padding:0 8px;font-size:13px}.toolbar button{border:0;padding:10px 18px;border-radius:5px;background:#1b1a18;color:#fff;font:600 14px "DM Sans",Arial,sans-serif;cursor:pointer}' +
  '.sheet{width:11in;height:8.5in;margin:0 auto 24px;background:#fff;display:flex;flex-direction:column;overflow:hidden}' +
  'header{background:#0c0c0c;color:#f5f4f0;display:flex;align-items:center;gap:.2in;padding:.09in .45in;border-bottom:4px solid #c8a96e}' +
  '.mark{height:.78in;width:auto;flex:none}' +
  '.brand{font:600 10pt "DM Sans",Arial,sans-serif;letter-spacing:.2em;color:#c8a96e}h1{font:500 21pt/1.15 "Playfair Display",Georgia,serif}' +
  'main{flex:1;display:flex;flex-direction:column;justify-content:space-between;padding:.17in .45in .12in}' +
  '.packs{display:grid;grid-template-columns:repeat(' + Math.max(1, packages.length) + ',1fr);gap:.12in}article{border:1px solid #cfc8b8;border-top:4px solid #c8a96e;padding:.11in .12in;display:flex;flex-direction:column}' +
  'article.full{background:#faf6ec;border-color:#c8a96e}.type{font-weight:700;font-size:10pt;color:#7a5c22}h2{white-space:nowrap;font:600 14.5pt/1.25 "Playfair Display",Georgia,serif}.price{font:700 20pt/1.2 "DM Sans",Arial,sans-serif;margin-top:.04in}.price small{font-weight:500;font-size:9.6pt;margin-left:.06in;color:#4b4945}.price.alt{font-size:14pt;margin-top:0;color:#7a5c22}.mo{color:#55534e;font-size:9pt}.best{margin:.08in 0}' +
  'ul{list-style:none;flex:1}li{padding:.018in 0 .018in .19in;position:relative}li:before{content:"";position:absolute;left:.02in;top:.065in;width:.09in;height:.045in;border:solid #a37c33;border-width:0 0 2px 2px;transform:rotate(-45deg)}' +
  '.box{display:inline-block;width:.15in;height:.15in;border:1.4px solid #1d1d1f;background:#fff;border-radius:2px;flex:none}.pick{display:flex;align-items:center;gap:.08in;font-weight:700;border-top:1px solid #ddd5c3;margin-top:.08in;padding-top:.08in}' +
  '.extras{display:grid;grid-template-columns:repeat(' + Math.max(1, extras.length) + ',1fr);gap:.25in;font-size:9pt;color:#3c3a36}' +
  '.addhead{font:600 14pt/1.2 "Playfair Display",Georgia,serif;margin-bottom:.06in}.adds{display:grid;grid-template-columns:repeat(' + Math.max(1, addons.length) + ',minmax(0,1fr));gap:.25in}h3{font:700 10pt "DM Sans",Arial,sans-serif;color:#7a5c22;border-bottom:1.5px solid #c8a96e;padding-bottom:.03in}' +
  '.add{display:flex;gap:.09in;padding-top:.065in}.add .box{margin-top:.01in}.add div{flex:1}.add .top{display:flex;justify-content:space-between;gap:.08in;font-weight:700}.add .top span{white-space:nowrap}.add .top span:last-child{font-size:9.2pt}.add small{display:block;font-size:8.6pt;line-height:1.28;color:#4b4945}' +
  '.total{display:flex;align-items:flex-end;gap:.2in;font-weight:700}.total span{flex:1;display:flex;align-items:flex-end;gap:.07in;white-space:nowrap}.total span:after{content:"";flex:1;border-bottom:1px solid #1d1d1f}' +
  'footer{border-top:1px solid #cfc8b8;margin:0 .45in;padding:.07in 0 .16in;display:flex;justify-content:space-between;gap:.3in;font-size:8.4pt;color:#4b4945}footer div:last-child{text-align:right;white-space:nowrap}' +
  '@media print{body{background:#fff}.toolbar{display:none}.sheet{margin:0;height:8.48in}}' +
  '</style></head><body><div class="toolbar"><button onclick="window.print()">Print / Save as PDF</button><span>One page, landscape. Prices come from your service menu.</span></div>' +
  '<div class="sheet"><header><img class="mark" src="' + origin + '/images/gent-mark-gold.png" alt=""><div><p class="brand">AI GENTS</p><h1>Pick the package that fits your business</h1></div></header><main>' +
  '<section class="packs">' + packages.map(card).join('') + '</section>' +
  (extras.length ? '<section class="extras">' + extras.map(x => '<p>' + x + '</p>').join('') + '</section>' : '') +
  (addons.length ? '<section><p class="addhead">Add what you need, now or later</p><div class="adds">' + addons.map(([g, list]) => '<div><h3>' + esc(g) + '</h3>' +
   list.map(a => '<div class="add"><i class="box"></i><div><p class="top"><span>' + esc(a.name) + '</span><span>' + esc(a.price) + '</span></p><small>' + esc(a.text) + '</small></div></div>').join('') + '</div>').join('') + '</div></section>' : '') +
  '<section class="total"><span>One-time total $</span><span>Monthly total $</span><span>Date</span></section></main>' +
  '<footer><div>Outside costs such as your domain, card processing, text messages and ad spend are billed to you by those companies.<br><b>*Final price depends on the size of the project. We confirm it in writing before any work starts.</b></div>' +
  '<div>' + CONTACTS.map(c => '<b>' + esc(c[0]) + '</b> ' + c.slice(1).map(esc).join(' · ')).join('<br>') + '</div></footer></div></body></html>';
}

export function openPackageSheet({ rows }) {
 const popup = window.open('', '_blank');
 if (!popup) return false;
 popup.opener = null;
 popup.document.open(); popup.document.write(packageSheetHtml(rows, window.location.origin)); popup.document.close(); popup.focus();
 return true;
}
