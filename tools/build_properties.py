#!/usr/bin/env python3
"""Builds the Digital Properties pages (rental lead sites kept by AI Gents).

    python3 tools/build_properties.py

Writes digital-properties.html, digital-properties/<slug>.html and
the standalone
homeowner site in sites/<folder>/, which is its own Vercel project. Edit the data below, run it, commit the result.

House rules for this page:
- A status has to be true today. No rankings, traffic or lead counts until there are real ones.
- Never list a client's own website here.
- No reviews, licences, years in business or guarantees on a sample site.
"""
import re
import shutil
from html import escape as e
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# ---------- The concrete property. Change its name here and re-run. ----------
CONCRETE = {
    "slug": "concrete",
    "name": "Stamp & Pour",
    "domain": "stampandpour.com",
    "folder": "stamp-and-pour",
    "trade": "Concrete, stamping and epoxy",
    "status": "Online, open to one contractor",
    "area": "Not set yet",
    # Who gets the requests. Leave as None until a contractor has signed up and agreed.
    # Then: {"person": "First name", "business": "Business name"}. One contractor at a time.
    "contractor": None,
}

# The customer ticks this before a request can be sent. The exact words and the time go with the request.
CONSENT = "Share my details with one local contractor so they can contact me about my project."

# The other sites that are online. They are built by tools/build_lead_sites.py.
OTHER_SITES = [
    ("Tap & Flame", "tapandflame.com", "Plumbing, hot water and heating", "/templates/img/home-hero.jpg", "Plumber kneeling beside a water heater"),
    ("Mow & Mulch", "mowandmulch.com", "Lawn care and landscaping", "/templates/img/lawn-hero.jpg", "Striped lawn and flower beds in front of a house"),
    ("Brake & Tread", "brakeandtread.com", "Brakes, tires and auto repair", "/templates/img/auto-hero.jpg", "Mechanic looking up at a red car on a lift"),
    ("Comb & Gloss", "combandgloss.com", "Hair salons", "/templates/img/salon-hero.jpg", "Stylist finishing long waves in a plum colored salon"),
]

FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'


def shell(title, desc, body):
    """AI Gents page shell, taken from templates.html so the nav and footer never drift."""
    src = (ROOT / "templates.html").read_text()
    head_nav = src[: src.index("<main>")]
    foot = src[src.index("</main>") + len("</main>"):]
    head_nav = re.sub(r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{e(desc)}">', head_nav)
    head_nav = re.sub(r"<title>.*?</title>", f"<title>{e(title)}</title>", head_nav)
    head_nav = head_nav.replace("</head>", '<link rel="stylesheet" href="/css/properties.css"></head>')
    foot = foot.replace("</body>", '<script src="/js/properties.js" defer></script></body>')
    page = head_nav + "<main>" + body + "</main>" + foot

    def absolute(m):
        attr, url = m.group(1), m.group(2)
        if re.match(r"(https?:|mailto:|tel:|/|#|data:)", url):
            return m.group(0)
        url = "/" + re.sub(r"\.html$", "", url)
        return f'{attr}="{"/" if url == "/index" else url}"'

    return re.sub(r'\b(href|src)="([^"]+)"', absolute, page)


def options(selected=""):
    names = [CONCRETE["name"]] + [s[0] for s in OTHER_SITES] + ["Another trade", "Not sure yet"]
    out = '<option value="">Choose one</option>'
    for n in names:
        out += f'<option{" selected" if n == selected else ""}>{e(n)}</option>'
    return out


def form(selected="", heading="Ask about a site"):
    return f"""<form id="property-form" class="form-panel" novalidate>
<h3>{e(heading)}</h3>
<label>Which site? <select name="property" required>{options(selected)}</select></label>
<div class="form-row"><label>Your name <input name="name" autocomplete="name" required></label><label>Business name <input name="company" autocomplete="organization" required></label></div>
<div class="form-row"><label>Email <input name="email" type="email" autocomplete="email" required></label><label>Phone <span class="opt">(optional)</span> <input name="phone" type="tel" autocomplete="tel"></label></div>
<label>Towns or counties you work in <input name="area" required placeholder="For example: Media, West Chester, Chester County"></label>
<label>Anything we should know? <span class="opt">(optional)</span> <textarea name="note" rows="3" placeholder="The jobs you want more of, or the ones you turn down."></textarea></label>
<label class="dp-hp" aria-hidden="true">Website <input name="website" tabindex="-1" autocomplete="off"></label>
<label class="dp-consent"><input type="checkbox" name="consent" required> <span>AI Gents may contact me about this request.</span></label>
<button class="button" type="submit">Send my request</button>
<p class="form-status" role="status" aria-live="polite"></p>
<p class="quiet">Asking costs nothing and does not reserve a site. See our <a href="/privacy">privacy policy</a>.</p>
</form>"""


def catalog():
    c = CONCRETE
    cards = "".join(
        f"""<article class="dp-open"><img src="{src}" alt="{e(alt)}" loading="lazy"><div class="dp-open-body"><h3>{e(name)}</h3><p>{e(trade)}<br>Delaware County and Philadelphia</p><p class="dp-open-links"><a class="project-link" href="https://{domain}">Visit the site<span class="sr">: {e(name)}</span></a><a class="project-link" href="#request" data-pick="{e(name)}">Ask about it<span class="sr">: {e(name)}</span></a></p></div></article>"""
        for name, domain, trade, src, alt in OTHER_SITES
    )
    body = f"""
<header class="dp-hero"><img class="dp-hero-img" src="/images/properties/concrete-crew.jpg" alt="Two concrete finishers smoothing a new slab in front of a house" width="1200" height="906" fetchpriority="high"><div class="wrap dp-hero-copy"><p class="eyebrow">Digital Properties</p><h1>Rent the site. <em>Keep every lead.</em></h1><p class="lede">AI Gents builds and runs websites for local trades. When one is ready, a single contractor takes it over and every request goes to them.</p><div class="offer-actions"><a class="button" href="#sites">See the sites</a><a class="text-link" href="#how">How it works</a></div></div></header>

<section class="section" id="sites"><div class="wrap"><p class="eyebrow">The sites</p><h2>One site. One trade. One contractor.</h2>
<article class="dp-feature"><a class="dp-feature-img" href="/digital-properties/{c['slug']}" tabindex="-1" aria-hidden="true"><img src="/images/properties/stamped-walk.jpg" alt="" width="1280" height="851"></a><div class="dp-feature-body"><span class="dp-tag dp-tag-on">{e(c['status'])}</span><h3>{e(c['name'])}</h3><p>Driveways and patios, stamped concrete that reads as stone, and epoxy floors. Three kinds of work homeowners look up when they are ready to get a price.</p><dl class="dp-mini"><div><dt>Address</dt><dd>{e(c['domain'])}</dd></div><div><dt>Trade</dt><dd>{e(c['trade'])}</dd></div><div><dt>Area</dt><dd>{e(c['area'])}</dd></div></dl><div class="offer-actions"><a class="button" href="/digital-properties/{c['slug']}">See this site</a><a class="text-link" href="#request" data-pick="{e(c['name'])}">Ask about it</a></div></div></article>
<div class="dp-open-grid">{cards}</div>
<p class="portfolio-note">Different trade? <a href="#request" data-pick="Another trade">Tell us which one.</a></p></div></section>

<section class="section muted" id="how"><div class="wrap"><p class="eyebrow">How it works</p><h2>We run the site. You run the job.</h2><ol class="dp-steps"><li><b>1</b><h3>We build it</h3><p>A real website for one trade in one area, made to turn a visitor into a quote request.</p></li><li><b>2</b><h3>We get it found</h3><p>We own the site and keep working on it. This takes time, so we show you where it stands before you pay for anything.</p></li><li><b>3</b><h3>You get the leads</h3><p>One contractor takes the site. Every request goes to you and to nobody else, and the customer is told your name.</p></li></ol>
<div class="dp-table-wrap"><table class="dp-table"><caption>How it compares</caption><thead><tr><th scope="col"><span class="sr">Question</span></th><th scope="col">A site from AI Gents</th><th scope="col">Shared lead services</th><th scope="col">Running your own ads</th></tr></thead><tbody><tr><th scope="row">Who gets the lead?</th><td>Only you</td><td>Often several contractors at once</td><td>Only you</td></tr><tr><th scope="row">Who does the online work?</th><td>We do</td><td>They do</td><td>You, or someone you hire</td></tr><tr><th scope="row">What does the customer see?</th><td>One site about your trade, then your name</td><td>A list of companies</td><td>An ad, then your own site</td></tr></tbody></table></div></div></section>

<section class="section"><div class="wrap"><p class="eyebrow">Good questions</p><h2>Before you ask for one.</h2><div class="faq"><details><summary>What does it cost?</summary><p>It depends on the trade and the area. We give you a price in writing first, and nothing starts until you agree to it.</p></details><details><summary>Will another contractor get my leads?</summary><p>No. Each site goes to one contractor at a time.</p></details><details><summary>Do customers know a contractor will call?</summary><p>Yes. The site says it matches them with one local pro, and they have to agree before they can send a request.</p></details><details><summary>Who owns the site?</summary><p>AI Gents owns the web address and the site, and keeps both running. You get the leads that come from it while it is yours.</p></details><details><summary>Can you promise me a number of leads?</summary><p>No, and be careful with anyone who does. When a site has real search and lead numbers, we show them to you before you decide.</p></details><details><summary>I would rather own my website.</summary><p>Then we should build you one. <a href="/websites">See how we build websites you own.</a></p></details></div></div></section>

<section class="section muted" id="request"><div class="wrap contact-grid"><div><p class="eyebrow">Ask about a site</p><h2>Tell us your trade and your towns.</h2><p>We read every request ourselves and answer by email.</p></div>{form()}</div></section>
"""
    return shell("Digital Properties: lead sites for local trades | AI Gents",
                 "Websites for local trades, built and run by AI Gents. One contractor per site, and every request goes to them.", body)


def detail():
    c = CONCRETE
    body = f"""
<header class="page-head wrap dp-detail-head"><p class="dp-crumb"><a href="/digital-properties">Digital Properties</a></p><h1>{e(c['name'])}</h1><p class="lede">A website that brings homeowners who want concrete, stamping or epoxy floors to one local contractor.</p><div class="offer-actions"><a class="button" href="#request">Ask about this site</a><a class="text-link" href="https://{c['domain']}">Visit the site</a></div></header>

<section class="dp-shot"><div class="wrap"><a class="dp-browser" href="https://{c['domain']}"><span class="dp-bar" aria-hidden="true"><i></i><i></i><i></i><b>{e(c['domain'])}</b></span><img src="/images/properties/concrete-site-shot.jpg" alt="Home page of the {e(c['name'])} website" width="1384" height="759"></a><p class="portfolio-note">This is what a homeowner sees.</p></div></section>

<section class="section"><div class="wrap dp-two"><div><p class="eyebrow">At a glance</p><h2>What it is today.</h2><dl class="dp-glance"><div><dt>Status</dt><dd>{e(c['status'])}</dd></div><div><dt>Web address</dt><dd>{e(c['domain'])}</dd></div><div><dt>Trade</dt><dd>{e(c['trade'])}</dd></div><div><dt>Area</dt><dd>{e(c['area'])}</dd></div><div><dt>Open to</dt><dd>One contractor</dd></div><div><dt>Search and lead numbers</dt><dd>None yet. We will show them here when they are real.</dd></div><div><dt>Price</dt><dd>Ask us. You get it in writing before you decide.</dd></div></dl></div>
<div><p class="eyebrow">A good fit if</p><h2>You want the better jobs.</h2><ul class="dp-list"><li>You pour driveways, patios, walks or steps</li><li>You stamp and color concrete, or want more of that work</li><li>You coat garage, basement or shop floors</li><li>You call people back the same day</li></ul></div></div></section>

<section class="section muted"><div class="wrap"><p class="eyebrow">What a lead looks like</p><h2>A customer who expects your call.</h2><div class="dp-two dp-lead"><ul class="dp-list"><li>Their name, phone number, email and town</li><li>What they want done, about how big it is, and anything else they told us</li><li>Their OK to be contacted by one contractor, with the date and time they gave it</li></ul><div><p>Homeowners see that {e(c['name'])} matches them with a local pro, and they agree to it before they send anything. Then we tell them your name, so your call is not a surprise.</p><p>Each request goes to you and to no other contractor. If you take over the whole site, your business name goes on it from the start.</p></div></div></div></section>

<section class="section" id="request"><div class="wrap contact-grid"><div><p class="eyebrow">Ask about this site</p><h2>Is this your trade?</h2><p>Tell us where you work. We will come back with the area, the price and where the site stands.</p><p><a class="text-link" href="/digital-properties">See the other sites</a></p></div>{form(c['name'])}</div></section>
"""
    return shell("Concrete, stamping and epoxy lead site | Digital Properties | AI Gents",
                 "A concrete, stamping and epoxy website built and run by AI Gents for one contractor.", body)


MARK = '<svg class="tile" viewBox="0 0 48 48" aria-hidden="true"><path d="M2 2h19l5 13-10 9L2 19z"/><path d="M25 2h21v16l-14 5-3-9z"/><path d="M2 23l13 5 4 18H2z"/><path d="M19 27l11-10 2 9 14-5v25H23z"/></svg>'


def sample(live=False):
    """The homeowner site. live=False is the preview on aigents.help, live=True the standalone site."""
    c = CONCRETE
    img = "/img" if live else "/images/properties"
    privacy = "/privacy" if live else "/privacy#contractor-matching"
    css, js = ("/style.css", "/form.js") if live else ("/css/property-concrete.css", "/js/property-concrete.js")
    url = f"https://{c['domain']}/"
    desc = f"{c['name']} matches you with one local pro for stamped concrete, driveways, patios, walks and epoxy floors."
    title = f"{c['name']}: stamped concrete, patios and epoxy floors" if live else f"{c['name']}: get matched with a local concrete pro"
    meta = (f'<link rel="canonical" href="{url}"><meta property="og:type" content="website"><meta property="og:url" content="{url}"><meta property="og:site_name" content="{e(c["name"])}"><meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}"><meta property="og:image" content="{url}img/stamped-walk.jpg"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#efebe4">'
            if live else '<meta name="robots" content="noindex,nofollow">')
    ribbon = "" if live else f"""<p class="ribbon">Preview by AI Gents. No contractor has this site yet, so requests reach AI Gents only. <a href="/digital-properties/{c['slug']}">Back to Digital Properties</a></p>
"""
    no_match = "" if c["contractor"] else " We are still adding contractors, so if we have no one for your town yet, we will tell you."
    who = c["contractor"] or {}
    name = e(c["name"])
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{e(title)}</title><meta name="description" content="{e(desc)}">{meta}<link rel="icon" type="image/svg+xml" href="{img}/stamp-and-pour-icon.svg">{FONTS}<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@75..110,400..800&display=swap" rel="stylesheet"><link rel="stylesheet" href="{css}"></head><body>
{ribbon}<header class="top"><a class="mark" href="#top" aria-label="{name}, back to top">{MARK}<b>Stamp <i>&amp;</i> Pour</b></a><nav aria-label="Page"><a href="#work">The work</a><a href="#steps">How it goes</a><a class="btn" href="#quote">Get matched</a></nav></header>
<main id="top">
<section class="hero"><img src="{img}/stamped-walk.jpg" alt="Stamped concrete walkway with a natural stone pattern in low sunlight" width="1280" height="851" fetchpriority="high"><div class="hero-copy"><h1>You would swear it was stone.</h1><p>It is concrete, colored and stamped by hand. {name} matches you with a local concrete pro who can do it at your house.</p><a class="btn big" href="#quote">Get matched with a pro</a></div></section>
<section class="work" id="work">
<article class="w w-stamp"><img src="{img}/stamped-grey.jpg" alt="Close view of grey stamped concrete in a stone pattern" loading="lazy" width="1388" height="851"><div><h2>Stamped concrete</h2><p>The look of slate, flagstone or brick in one solid slab, so there are no loose stones and no weeds in the joints between them. Good for patios, pool decks and front walks.</p><a href="#quote" data-job="Stamped concrete">Start a stamped project</a></div></article>
<article class="w w-pour"><img src="{img}/concrete-pour.jpg" alt="Fresh concrete pouring from a truck chute over a steel grid" loading="lazy" width="1000" height="563"><div><h2>Driveways, patios and walks</h2><p>What is under the slab matters most. Ask any contractor how the base is packed, where the steel goes and which way the water will run.</p><a href="#quote" data-job="Driveway, patio or walk">Start with a new slab</a></div></article>
<article class="w w-epoxy"><img src="{img}/epoxy-floor.jpg" alt="Large glossy light grey coated floor" loading="lazy" width="1277" height="851"><div><h2>Epoxy floors</h2><p>A tough, glossy coat for garages, basements and shops. It brightens the room, and oil and road salt wipe up instead of soaking in.</p><a href="#quote" data-job="Epoxy floor">Start with a floor</a></div></article>
</section>
<section class="steps" id="steps"><h2>How it goes</h2><ol><li><h3>Tell us about the job</h3><p>What you want, roughly how big, and what town you are in.</p></li><li><h3>We match you with one pro</h3><p>One local contractor, not five. We tell you who it is, so you know who is calling.</p></li><li><h3>They call you</h3><p>You talk it over with them and get their price. You are free to say no.</p></li></ol></section>
<section class="quote" id="quote"><div class="quote-copy"><h2>Get matched</h2><p>Three quick steps. {name} matches you with a local concrete pro.{no_match}</p><p class="small">You pay {name} nothing. The contractor pays us for the introduction.</p></div>
<div class="panel"><form id="lead-form" novalidate data-site="{name}" data-person="{e(who.get('person', ''))}" data-business="{e(who.get('business', ''))}"><ol class="dots" aria-hidden="true"><li class="on"></li><li></li><li></li></ol>
<fieldset data-step="1"><legend tabindex="-1">What do you need?</legend><div class="picks"><label><input type="radio" name="job" value="Stamped concrete"><span>Stamped concrete</span></label><label><input type="radio" name="job" value="Driveway, patio or walk"><span>Driveway, patio or walk</span></label><label><input type="radio" name="job" value="Epoxy floor"><span>Epoxy floor</span></label><label><input type="radio" name="job" value="Repair or something else"><span>Repair or something else</span></label></div></fieldset>
<fieldset data-step="2" hidden><legend tabindex="-1">About how big is it?</legend><div class="picks"><label><input type="radio" name="size" value="Small, like a front walk"><span>Small, like a front walk</span></label><label><input type="radio" name="size" value="Medium, like a two-car garage"><span>Medium, like a two-car garage</span></label><label><input type="radio" name="size" value="Large, like a long driveway"><span>Large, like a long driveway</span></label><label><input type="radio" name="size" value="Not sure"><span>Not sure</span></label></div></fieldset>
<fieldset data-step="3" hidden><legend tabindex="-1">How can the contractor reach you?</legend><div class="pair"><label class="f">Name<input name="name" autocomplete="name" required maxlength="100"></label><label class="f">Town<input name="town" autocomplete="address-level2" required maxlength="100"></label></div><div class="pair"><label class="f">Phone<input name="phone" type="tel" autocomplete="tel" required minlength="7" maxlength="30"></label><label class="f">Email<input name="email" type="email" autocomplete="email" required maxlength="200"></label></div><label class="f">Anything else about the job? (optional)<textarea name="details" rows="3" maxlength="1500"></textarea></label><label class="hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label><label class="ok"><input type="checkbox" name="consent" required><span id="consent-text">{e(CONSENT)}</span></label><button class="btn big" type="submit">Send my request</button><p class="small">Read <a href="{privacy}">how your details are used</a>.</p></fieldset>
<p class="msg" role="status" aria-live="polite"></p><button class="back" type="button" hidden>Back</button></form>
<div class="done" id="lead-done" tabindex="-1" hidden><h3></h3><p></p><dl></dl></div></div></section>
</main>
<footer><b>{name}</b><p>{name} is run by AI Gents and is not a contractor. We match each request with one local contractor, who pays us for the introduction. Photos show the kind of work, not finished jobs by a particular company. <a href="{privacy}">Privacy</a></p></footer>
<script src="{js}" defer></script></body></html>
"""


def site_privacy():
    c = CONCRETE
    name = e(c["name"])
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Privacy | {name}</title><meta name="description" content="What {name} does with the details you send."><link rel="canonical" href="https://{c['domain']}/privacy"><link rel="icon" type="image/svg+xml" href="/img/stamp-and-pour-icon.svg">{FONTS}<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@75..110,400..800&display=swap" rel="stylesheet"><link rel="stylesheet" href="/style.css"></head><body>
<header class="top"><a class="mark" href="/" aria-label="{name} home">{MARK}<b>Stamp <i>&amp;</i> Pour</b></a><nav aria-label="Page"><a class="btn" href="/#quote">Get matched</a></nav></header>
<main class="plain"><h1>Privacy</h1><p>{name} is run by AI Gents LLC. This page says what happens to the details you send us.</p>
<h2>What we collect</h2><p>Your name, phone number, email address, town, and what you tell us about the project. We also keep the words you agreed to, the date and time, and basic technical details such as your internet address and browser.</p>
<h2>Who gets it</h2><p>One local contractor, so they can contact you about your project, and only because you agreed to that before sending. The contractor pays us for the introduction. We use service providers to run the website, store requests and send email. We do not share your details with anyone else unless the law requires it.</p>
<h2>What we do not do</h2><p>We do not add you to a mailing list, and this website uses no advertising or tracking cookies. It loads its lettering from Google Fonts, which receives your internet address when the page opens.</p>
<h2>Changing your mind</h2><p>Email <a href="mailto:contact@aigents.help">contact@aigents.help</a> to see, correct or delete what you sent, or to withdraw your request. If a contractor already has your details, we will tell them you withdrew.</p></main>
<footer><b>{name}</b><p>{name} is run by AI Gents and is not a contractor. <a href="/">Back to the home page</a></p></footer></body></html>
"""


def standalone():
    c = CONCRETE
    site = ROOT / "sites" / c["folder"]
    (site / "img").mkdir(parents=True, exist_ok=True)
    (site / "index.html").write_text(sample(live=True))
    (site / "privacy.html").write_text(site_privacy())
    shutil.copy(ROOT / "css/property-concrete.css", site / "style.css")
    shutil.copy(ROOT / "js/property-concrete.js", site / "form.js")
    for f in ("stamped-walk.jpg", "stamped-grey.jpg", "concrete-pour.jpg", "epoxy-floor.jpg", "stamp-and-pour-icon.svg"):
        shutil.copy(ROOT / "images/properties" / f, site / "img" / f)
    url = f"https://{c['domain']}"
    (site / "robots.txt").write_text(f"User-agent: *\nAllow: /\n\nSitemap: {url}/sitemap.xml\n")
    (site / "sitemap.xml").write_text(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>{url}/</loc></url>\n  <url><loc>{url}/privacy</loc></url>\n</urlset>\n')


def main():
    out = ROOT / "digital-properties"
    out.mkdir(exist_ok=True)
    (ROOT / "digital-properties.html").write_text(catalog())
    (out / f"{CONCRETE['slug']}.html").write_text(detail())
    standalone()


if __name__ == "__main__":
    main()
