#!/usr/bin/env python3
"""Builds the Digital Properties pages (rental lead sites kept by AI Gents).

    python3 tools/build_properties.py

Writes digital-properties.html, digital-properties/<slug>.html and
digital-properties/<slug>-site.html. Edit the data below, run it, commit the result.

House rules for this page:
- A status has to be true today. No rankings, traffic or lead counts until there are real ones.
- Never list a client's own website here.
- No reviews, licences, years in business or guarantees on a sample site.
"""
import re
from html import escape as e
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# ---------- The concrete property. Change its name here and re-run. ----------
CONCRETE = {
    "slug": "concrete",
    "name": "Concrete site (name to come)",
    "wordmark": "Name to come",
    "trade": "Concrete, stamping and epoxy",
    "status": "In the works",
    "area": "Not set yet",
}

# Trades with no site yet. Photos are the site's own template photos.
OPEN_TRADES = [
    ("Plumbing and heating", "/templates/img/home-band.jpg", "House at dusk with a service van in the driveway"),
    ("Lawn and landscaping", "/templates/img/lawn-band.jpg", "Garden and lawn in evening light"),
    ("Auto repair", "/templates/img/auto-band.jpg", "Mechanic at work in a repair shop"),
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
    names = [CONCRETE["name"]] + [f"{t} (new site)" for t, _, _ in OPEN_TRADES] + ["Another trade", "Not sure yet"]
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
    open_cards = "".join(
        f"""<a class="dp-open" href="#request" data-pick="{e(t)} (new site)"><img src="{src}" alt="{e(alt)}" loading="lazy"><span class="dp-open-body"><span class="dp-tag">Not built yet</span><strong>{e(t)}</strong><span class="project-link">Ask us to build it</span></span></a>"""
        for t, src, alt in OPEN_TRADES
    )
    body = f"""
<header class="dp-hero"><img class="dp-hero-img" src="/images/properties/concrete-crew.jpg" alt="Two concrete finishers smoothing a new slab in front of a house" width="1200" height="906" fetchpriority="high"><div class="wrap dp-hero-copy"><p class="eyebrow">Digital Properties</p><h1>Rent the site. <em>Keep every lead.</em></h1><p class="lede">AI Gents builds and runs websites for local trades. When one is ready, a single contractor takes it over and every call and quote request goes to them.</p><div class="offer-actions"><a class="button" href="#sites">See the sites</a><a class="text-link" href="#how">How it works</a></div></div></header>

<section class="section" id="sites"><div class="wrap"><p class="eyebrow">The sites</p><h2>One site. One trade. One contractor.</h2>
<article class="dp-feature"><a class="dp-feature-img" href="/digital-properties/{c['slug']}" tabindex="-1" aria-hidden="true"><img src="/images/properties/stamped-walk.jpg" alt="" width="1280" height="851"></a><div class="dp-feature-body"><span class="dp-tag dp-tag-on">{e(c['status'])}</span><h3>{e(c['name'])}</h3><p>Driveways and patios, stamped concrete that reads as stone, and epoxy floors. Three kinds of work homeowners look up when they are ready to get a price.</p><dl class="dp-mini"><div><dt>Trade</dt><dd>{e(c['trade'])}</dd></div><div><dt>Area</dt><dd>{e(c['area'])}</dd></div></dl><div class="offer-actions"><a class="button" href="/digital-properties/{c['slug']}">See this site</a><a class="text-link" href="#request" data-pick="{e(c['name'])}">Ask about it</a></div></div></article>
<h3 class="dp-sub">Next trades</h3><p class="section-lede">These are not built yet. If one is yours, tell us where you work and we will talk about building it there.</p>
<div class="dp-open-grid">{open_cards}</div>
<p class="portfolio-note">Different trade? <a href="#request" data-pick="Another trade">Tell us which one.</a></p></div></section>

<section class="section muted" id="how"><div class="wrap"><p class="eyebrow">How it works</p><h2>We run the site. You run the job.</h2><ol class="dp-steps"><li><b>1</b><h3>We build it</h3><p>A real website for one trade in one area, made to turn a visitor into a call or a quote request.</p></li><li><b>2</b><h3>We get it found</h3><p>We own the site and keep working on it. This takes time, so we show you where it stands before you pay for anything.</p></li><li><b>3</b><h3>You get the leads</h3><p>One contractor takes the site. Calls and requests go straight to you, and to nobody else.</p></li></ol>
<div class="dp-table-wrap"><table class="dp-table"><caption>How it compares</caption><thead><tr><th scope="col"><span class="sr">Question</span></th><th scope="col">A site from AI Gents</th><th scope="col">Shared lead services</th><th scope="col">Running your own ads</th></tr></thead><tbody><tr><th scope="row">Who gets the lead?</th><td>Only you</td><td>Often several contractors at once</td><td>Only you</td></tr><tr><th scope="row">Who does the online work?</th><td>We do</td><td>They do</td><td>You, or someone you hire</td></tr><tr><th scope="row">What does the customer see?</th><td>One site about your trade, with your phone number</td><td>A list of companies</td><td>An ad, then your own site</td></tr></tbody></table></div></div></section>

<section class="section"><div class="wrap"><p class="eyebrow">Good questions</p><h2>Before you ask for one.</h2><div class="faq"><details><summary>What does it cost?</summary><p>It depends on the trade and the area. We give you a price in writing first, and nothing starts until you agree to it.</p></details><details><summary>Will another contractor get my leads?</summary><p>No. Each site goes to one contractor at a time.</p></details><details><summary>Who owns the site?</summary><p>AI Gents owns the web address and the site, and keeps both running. You get the leads that come from it while it is yours.</p></details><details><summary>Can you promise me a number of leads?</summary><p>No, and be careful with anyone who does. When a site has real search and lead numbers, we show them to you before you decide.</p></details><details><summary>I would rather own my website.</summary><p>Then we should build you one. <a href="/websites">See how we build websites you own.</a></p></details></div></div></section>

<section class="section muted" id="request"><div class="wrap contact-grid"><div><p class="eyebrow">Ask about a site</p><h2>Tell us your trade and your towns.</h2><p>We read every request ourselves and answer by email.</p></div>{form()}</div></section>
"""
    return shell("Digital Properties: lead sites for local trades | AI Gents",
                 "Websites for local trades, built and run by AI Gents. One contractor per site, and every call and quote request goes to them.", body)


def detail():
    c = CONCRETE
    body = f"""
<header class="page-head wrap dp-detail-head"><p class="dp-crumb"><a href="/digital-properties">Digital Properties</a></p><h1>{e(c['name'])}</h1><p class="lede">A website for one concrete contractor who also does stamping and epoxy floors.</p><div class="offer-actions"><a class="button" href="#request">Ask about this site</a><a class="text-link" href="/digital-properties/{c['slug']}-site">Open the sample site</a></div></header>

<section class="dp-shot"><div class="wrap"><a class="dp-browser" href="/digital-properties/{c['slug']}-site"><span class="dp-bar" aria-hidden="true"><i></i><i></i><i></i></span><img src="/images/properties/concrete-site-shot.jpg" alt="Home page of the sample concrete website" width="1400" height="763"></a><p class="portfolio-note">This is the sample. The name and logo are still being chosen.</p></div></section>

<section class="section"><div class="wrap dp-two"><div><p class="eyebrow">At a glance</p><h2>What it is today.</h2><dl class="dp-glance"><div><dt>Status</dt><dd>{e(c['status'])}. Not online yet.</dd></div><div><dt>Trade</dt><dd>{e(c['trade'])}</dd></div><div><dt>Area</dt><dd>{e(c['area'])}. We set it with the contractor who takes it.</dd></div><div><dt>Open to</dt><dd>One contractor</dd></div><div><dt>Search and lead numbers</dt><dd>None yet. We will show them here when they are real.</dd></div><div><dt>Price</dt><dd>Ask us. You get it in writing before you decide.</dd></div></dl></div>
<div><p class="eyebrow">A good fit if</p><h2>You want the better jobs.</h2><ul class="dp-list"><li>You pour driveways, patios, walks or steps</li><li>You stamp and color concrete, or want more of that work</li><li>You coat garage, basement or shop floors</li><li>You call people back the same day</li></ul></div></div></section>

<section class="section muted"><div class="wrap"><p class="eyebrow">What comes with it</p><h2>All of it is handled.</h2><div class="cards"><article class="card"><h3>The website</h3><p>Built, hosted and kept up to date by us, on a web address we own and renew.</p></article><article class="card"><h3>Your phone number on it</h3><p>Customers call you directly from their phone.</p></article><article class="card"><h3>Quote requests to you</h3><p>The kind of job, the size and the town reach you as soon as they are sent.</p></article></div></div></section>

<section class="section" id="request"><div class="wrap contact-grid"><div><p class="eyebrow">Ask about this site</p><h2>Is this your trade?</h2><p>Tell us where you work. We will come back with the area, the price and where the site stands.</p><p><a class="text-link" href="/digital-properties">See the other sites</a></p></div>{form(c['name'])}</div></section>
"""
    return shell("Concrete, stamping and epoxy lead site | Digital Properties | AI Gents",
                 "A concrete, stamping and epoxy website built and run by AI Gents for one contractor.", body)


def sample():
    c = CONCRETE
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>{e(c['wordmark'])}: concrete, stamping and epoxy floors (sample site)</title><meta name="description" content="Sample website by AI Gents for a concrete, stamping and epoxy floor contractor."><link rel="icon" type="image/png" href="/images/logo-white.png">{FONTS}<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@75..110,400..800&display=swap" rel="stylesheet"><link rel="stylesheet" href="/css/property-concrete.css"></head><body>
<p class="ribbon">Sample site by AI Gents. No contractor is behind it yet, so nothing you type here is sent. <a href="/digital-properties/{c['slug']}">Back to Digital Properties</a></p>
<header class="top"><a class="mark" href="#top"><b>{e(c['wordmark'])}</b><span>Concrete / Stamping / Epoxy</span></a><nav aria-label="Page"><a href="#work">What we do</a><a href="#steps">How it goes</a><a class="btn" href="#quote">Get a price</a></nav></header>
<main id="top">
<section class="hero"><img src="/images/properties/stamped-walk.jpg" alt="Stamped concrete walkway with a natural stone pattern in low sunlight" width="1280" height="851" fetchpriority="high"><div class="hero-copy"><h1>You would swear it was stone.</h1><p>It is concrete, poured, colored and stamped by hand. We do driveways, patios, walks and epoxy floors too.</p><a class="btn big" href="#quote">Get a price for your project</a></div></section>
<section class="work" id="work">
<article class="w w-stamp"><img src="/images/properties/stamped-grey.jpg" alt="Close view of grey stamped concrete in a stone pattern" loading="lazy" width="1388" height="851"><div><h2>Stamped concrete</h2><p>The look of slate, flagstone or brick in one solid slab, so there are no loose stones and no weeds in the joints between them. Good for patios, pool decks and front walks.</p><a href="#quote" data-job="Stamped concrete">Price a stamped project</a></div></article>
<article class="w w-pour"><img src="/images/properties/concrete-pour.jpg" alt="Fresh concrete pouring from a truck chute over a steel grid" loading="lazy" width="1000" height="563"><div><h2>Driveways, patios and walks</h2><p>What is under the slab matters most. The base is packed, the steel goes in and the slope runs water away from the house before any concrete is poured.</p><a href="#quote" data-job="Driveway, patio or walk">Price a new slab</a></div></article>
<article class="w w-epoxy"><img src="/images/properties/epoxy-floor.jpg" alt="Large glossy light grey coated floor" loading="lazy" width="1277" height="851"><div><h2>Epoxy floors</h2><p>A tough, glossy coat for garages, basements and shops. It brightens the room, and oil and road salt wipe up instead of soaking in.</p><a href="#quote" data-job="Epoxy floor">Price a floor</a></div></article>
</section>
<section class="steps" id="steps"><h2>How it goes</h2><ol><li><h3>Tell us about it</h3><p>What you want, roughly how big, and where you are.</p></li><li><h3>We come and measure</h3><p>We look at the ground, the drainage and the access, then you pick a pattern and a color.</p></li><li><h3>You get one price</h3><p>In writing, with everything in it. Work starts when you say so.</p></li></ol></section>
<section class="quote" id="quote"><div class="quote-copy"><h2>Get a price</h2><p>Three quick questions. It takes less than a minute.</p></div>
<form id="sample-quote" novalidate><ol class="dots" aria-hidden="true"><li class="on"></li><li></li><li></li></ol>
<fieldset data-step="1"><legend>What do you need?</legend><div class="picks"><label><input type="radio" name="job" value="Stamped concrete"><span>Stamped concrete</span></label><label><input type="radio" name="job" value="Driveway, patio or walk"><span>Driveway, patio or walk</span></label><label><input type="radio" name="job" value="Epoxy floor"><span>Epoxy floor</span></label><label><input type="radio" name="job" value="Repair or something else"><span>Repair or something else</span></label></div></fieldset>
<fieldset data-step="2" hidden><legend>About how big is it?</legend><div class="picks"><label><input type="radio" name="size" value="Small"><span>Small, like a front walk</span></label><label><input type="radio" name="size" value="Medium"><span>Medium, like a two-car garage</span></label><label><input type="radio" name="size" value="Large"><span>Large, like a long driveway</span></label><label><input type="radio" name="size" value="Not sure"><span>Not sure</span></label></div></fieldset>
<fieldset data-step="3" hidden><legend>Where should we call you?</legend><label class="f">Name<input name="n" autocomplete="off"></label><label class="f">Phone<input name="p" type="tel" autocomplete="off"></label><label class="f">Town<input name="t" autocomplete="off"></label><button class="btn big" type="submit">Ask for my price</button></fieldset>
<p class="msg" role="status" aria-live="polite"></p><button class="back" type="button" hidden>Back</button></form></section>
</main>
<footer><b>{e(c['wordmark'])}</b><p>This website is owned and run by AI Gents. Requests go to the one contractor who takes the site. Photos show the kind of work, not finished jobs by a particular company.</p></footer>
<script src="/js/property-concrete.js" defer></script></body></html>
"""


def main():
    out = ROOT / "digital-properties"
    out.mkdir(exist_ok=True)
    (ROOT / "digital-properties.html").write_text(catalog())
    (out / f"{CONCRETE['slug']}.html").write_text(detail())
    (out / f"{CONCRETE['slug']}-site.html").write_text(sample())


if __name__ == "__main__":
    main()
