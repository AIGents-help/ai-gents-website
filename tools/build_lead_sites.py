#!/usr/bin/env python3
"""Builds the plumbing, lawn, auto and hair salon lead sites. Each folder in sites/ is its own Vercel project.

    python3 tools/build_lead_sites.py

Same house rules as build_properties.py: no reviews, licences, years in business, prices or
guarantees, and no contractor named until one has signed up. The request form script is shared
with Stamp & Pour (js/property-concrete.js). Photos: templates/img (made for AI Gents) and
Unsplash (free commercial licence).
"""
import json
import shutil
from html import escape as e

from build_properties import ROOT, FONTS

VERCEL = (ROOT / "sites/stamp-and-pour/vercel.json").read_text()


def mark(paths):
    return f'<svg class="tile" viewBox="0 0 48 48" aria-hidden="true">{paths}</svg>'


# Every site here covers these two places. delcopa.gov lists the county's towns; the city names are well known parts of Philadelphia.
AREA = "Delaware County and Philadelphia"
PLACES = [
    ("Delaware County", "Aston, Boothwyn, Brookhaven, Broomall, Chadds Ford, Chester, Drexel Hill, Folsom, Glen Mills, Havertown, Lansdowne, Marcus Hook, Media, Newtown Square, Ridley Park, Springfield, Swarthmore, Upper Darby and the towns between them."),
    ("Philadelphia", "Center City, Chestnut Hill, Fairmount, Fishtown, Germantown, Kensington, Manayunk, Mount Airy, Northeast Philadelphia, Overbrook, Port Richmond, Roxborough, South Philadelphia, University City, West Philadelphia and the neighborhoods between them."),
]

SITES = [
    {
        "folder": "tap-and-flame", "name": "Tap & Flame", "words": ("Tap", "Flame"), "domain": "tapandflame.com",
        "who": "contractor", "trade": "plumbing and heating", "pro": "plumber or heating contractor",
        "title": "Plumbing and heating in Delaware County and Philadelphia",
        "desc": "Tap & Flame matches you with one local pro in Delaware County or Philadelphia for leaks, drains, water heaters, boilers and furnaces.",
        "theme": "#f3ece0", "og": "brass-tap.jpg",
        "font": "family=Young+Serif&family=Figtree:wght@400..800",
        "icon_color": "#a56d22",
        "icon": '<path d="M15 3c6 9 10 14 10 21a10 10 0 0 1-20 0C5 17 9 12 15 3z"/><path d="M34 45c-7 0-11-4-11-10 0-5 4-7 5-13 3 2 4 4 4 7 3-3 4-7 3-12 6 5 10 11 10 18 0 6-4 10-11 10z"/>',
        "jobs": ["Leak, drain or fixture", "Water heater", "Boiler, furnace or radiators", "Something else"],
        "first": "What needs fixing?", "second": "How soon", "second_q": "How soon do you need someone?",
        "sizes": ["As soon as possible", "This week", "This month", "Just planning"],
        "second_error": "Pick how soon. A guess is fine.",
        "details": "What is going on? (optional)",
        "images": {"brass-tap.jpg": "images/properties", "iron-radiator.jpg": "images/properties", "home-hero.jpg": "templates/img", "home-band.jpg": "templates/img"},
    },
    {
        "folder": "mow-and-mulch", "name": "Mow & Mulch", "words": ("Mow", "Mulch"), "domain": "mowandmulch.com",
        "who": "contractor", "trade": "lawn care and landscaping", "pro": "landscaper",
        "title": "Lawn care and landscaping in Delaware County and Philadelphia",
        "desc": "Mow & Mulch matches you with one landscaper in Delaware County or Philadelphia for mowing, mulch, planting, patios and garden lighting.",
        "theme": "#fdfaf0", "og": "lawn-hero.jpg",
        "font": "family=Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,400..800",
        "icon_color": "#2d6a2e",
        "icon": '<path d="M3 21C3 10 12 3 24 3v18z"/><path d="M27 3c11 1 18 8 18 18H27z"/><path d="M3 25h12v20H3z"/><path d="M18 25h12v20H18z"/><path d="M33 25h12v20H33z"/>',
        "jobs": ["Mowing and trimming", "Beds, mulch and planting", "Patio or garden lighting", "Cleanup or something else"],
        "first": "What does the yard need?", "second": "Yard", "second_q": "About how big is the yard?",
        "sizes": ["Small, like a town house", "Medium, a typical house lot", "Large, half an acre or more", "Not sure"],
        "second_error": "Pick a size. A guess is fine.",
        "details": "Anything else about the yard? (optional)",
        "images": {"lawn-hero.jpg": "templates/img", "lawn-band.jpg": "templates/img", "planting-bed.jpg": "images/properties"},
    },
    {
        "folder": "brake-and-tread", "name": "Brake & Tread", "words": ("Brake", "Tread"), "domain": "brakeandtread.com",
        "who": "repair shop", "trade": "auto repair", "pro": "repair shop",
        "title": "Auto repair in Delaware County and Philadelphia",
        "desc": "Brake & Tread matches you with one repair shop in Delaware County or Philadelphia for brakes, tires, inspections, warning lights and cars that will not start.",
        "theme": "#eceae6", "og": "auto-hero.jpg",
        "font": "family=Overpass:wght@400..900",
        "icon_color": "#c01f1a",
        "icon": '<path fill-rule="evenodd" d="M20 4a20 20 0 1 0 0 40V32a8 8 0 1 1 0-16z"/><path d="M24 4h8v9h-8zM35 7l8 5-3 7-8-4zM24 16h8v6h-8zM24 26h8v6h-8zM35 25h10v8H35zM24 35h8v9h-8zM35 36l7 1-5 6-4-3z"/>',
        "jobs": ["Brakes", "Tires or steering", "Warning light or engine", "Inspection or something else"],
        "first": "What is the car doing?", "second": "Can it be driven", "second_q": "Can you still drive it?",
        "sizes": ["Yes, it drives fine", "Yes, but something is wrong", "No, it will not start or move", "I am not sure it is safe"],
        "second_error": "Pick the closest answer. A guess is fine.",
        "details": "Year, make and model, and what you noticed (optional)",
        "images": {"auto-hero.jpg": "templates/img", "auto-band.jpg": "templates/img", "tire-change.jpg": "images/properties", "engine-wrench.jpg": "images/properties"},
    },
    {
        "folder": "comb-and-gloss", "name": "Comb & Gloss", "words": ("Comb", "Gloss"), "domain": "combandgloss.com",
        "who": "salon", "trade": "hair", "pro": "salon",
        "title": "Hair salons in Delaware County and Philadelphia",
        "desc": "Comb & Gloss matches you with one hair salon in Delaware County or Philadelphia for cuts, color, curls and wedding hair.",
        "theme": "#35122a", "og": "salon-hero.jpg",
        "font": "family=Bodoni+Moda:opsz,wght@6..96,400..700&family=Hanken+Grotesk:wght@400..800",
        "icon_color": "#7a2350",
        "icon": '<path d="M4 9h40v12H4zM4 24h4v16H4zM11 24h3v16h-3zM17 24h3v16h-3zM23 24h3v16h-3zM29 24h3v16h-3zM35 24h3v16h-3zM40 24h4v16h-4z"/>',
        "jobs": ["Cut and style", "Color or highlights", "Curls or texture", "Wedding or event"],
        "first": "What are you after?", "second": "When", "second_q": "When would you like to go?",
        "sizes": ["This week", "In the next two weeks", "This month", "I have a date in mind"],
        "second_error": "Pick the closest answer.",
        "details": "Your hair now, and what you want (optional)",
        "images": {"salon-hero.jpg": "templates/img", "salon-band.jpg": "templates/img"},
    },
]


def consent(s):
    thing = {"repair shop": "my car", "salon": "my hair"}.get(s["who"], "my project")
    return f"Share my details with one local {s['who']} so they can contact me about {thing}."


def picks(field, values):
    return '<div class="picks">' + "".join(
        f'<label><input type="radio" name="{field}" value="{e(v)}"><span>{e(v)}</span></label>' for v in values) + "</div>"


def area(heading, text):
    places = "".join(f'<p class="towns"><b>{n}</b> {t}</p>' for n, t in PLACES)
    return f"""<section class="area" id="area"><h2>{heading}</h2><div>{text}{places}</div></section>"""


def service_data(s):
    return json.dumps({"@context": "https://schema.org", "@type": "Service", "name": s["name"], "url": f"https://{s['domain']}/",
                       "serviceType": f"Matching people with one local {s['who']} for {s['trade']}", "description": s["desc"],
                       "areaServed": [{"@type": "AdministrativeArea", "name": "Delaware County, Pennsylvania"}, {"@type": "City", "name": "Philadelphia, Pennsylvania"}],
                       "provider": {"@type": "Organization", "name": "AI Gents LLC", "url": "https://aigents.help"}}, ensure_ascii=False)


def quote(s, heading, intro):
    name = e(s["name"])
    return f"""<section class="quote" id="quote"><div class="quote-copy"><h2>{heading}</h2><p>{intro}</p><p>We are still adding {s['who']}s, so if we have no one for your area yet, we will tell you.</p><p class="small">You pay {name} nothing. The {s['who']} pays us for the introduction.</p></div>
<div class="panel"><form id="lead-form" novalidate data-site="{name}" data-person="" data-business="" data-who="{s['who']}" data-second="{e(s['second'])}" data-second-error="{e(s['second_error'])}"><ol class="dots" aria-hidden="true"><li class="on"></li><li></li><li></li></ol>
<fieldset data-step="1"><legend tabindex="-1">{e(s['first'])}</legend>{picks('job', s['jobs'])}</fieldset>
<fieldset data-step="2" hidden><legend tabindex="-1">{e(s['second_q'])}</legend>{picks('size', s['sizes'])}</fieldset>
<fieldset data-step="3" hidden><legend tabindex="-1">How can the {s['who']} reach you?</legend><div class="pair"><label class="f">Name<input name="name" autocomplete="name" required maxlength="100"></label><label class="f">Town or neighborhood<input name="town" autocomplete="address-level2" required maxlength="100"></label></div><div class="pair"><label class="f">Phone<input name="phone" type="tel" autocomplete="tel" required minlength="7" maxlength="30"></label><label class="f">Email<input name="email" type="email" autocomplete="email" required maxlength="200"></label></div><label class="f">{e(s['details'])}<textarea name="details" rows="3" maxlength="1500"></textarea></label><label class="hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label><label class="ok"><input type="checkbox" name="consent" required><span id="consent-text">{e(consent(s))}</span></label><button class="btn big" type="submit">Send my request</button><p class="small">Read <a href="/privacy">how your details are used</a>.</p></fieldset>
<p class="msg" role="status" aria-live="polite"></p><button class="back" type="button" hidden>Back</button></form>
<div class="done" id="lead-done" tabindex="-1" hidden><h3></h3><p></p><dl></dl></div></div></section>"""


def img(src, alt, w, h, extra='loading="lazy"'):
    return f'<img src="/img/{src}" alt="{e(alt)}" width="{w}" height="{h}" {extra}>'


FIRST = 'fetchpriority="high"'


def tap(s):
    return f"""<section class="hero"><div class="hero-copy"><h1>Water where you want it. Heat when you need it.</h1><p>Leaks, hot water and heating in Delaware County and Philadelphia. {e(s['name'])} matches you with one local pro who does that work.</p><a class="btn big" href="#quote">Get matched with a pro</a></div>{img('brass-tap.jpg', 'Brass kitchen tap running into a white sink', 1316, 826, FIRST)}</section>
<aside class="now" aria-label="If it is urgent"><p><b>Smell gas?</b> Skip the form. Leave the house, then call 911 or your gas company from outside.</p><p><b>Water going everywhere?</b> Turn off the main valve first. It is usually where the water pipe comes into the house.</p></aside>
<section class="jobs" id="work"><article>{img('home-hero.jpg', 'Plumber kneeling beside a water heater with copper pipes', 1168, 880)}<div><h2>Hot water</h2><p>Lukewarm showers, a rusty tank or a puddle under it. A pro can tell you whether a part will do or the tank is finished.</p><a href="#quote" data-job="Water heater">Start with the water heater</a></div></article>
<article class="plain-job"><div><h2>Leaks and drains</h2><p>A drip under the sink, a toilet that keeps running, a drain that backs up. If more than one drain is slow at once, say so. It can mean the trouble is in the main line.</p><a href="#quote" data-job="Leak, drain or fixture">Start with a leak or drain</a></div></article></section>
<section class="heat">{img('iron-radiator.jpg', 'Old cast iron radiator catching the light against a dark green wall', 1341, 891)}<div><h2>Heating</h2><p>Boilers, furnaces and radiators. Cold rooms, short bursts of heat and new noises are all worth describing, because each one points somewhere different.</p><a href="#quote" data-job="Boiler, furnace or radiators">Start with the heat</a></div></section>
<section class="steps" id="steps"><div>{img('home-band.jpg', 'Tradesman walking from a white van to a lit house at dusk', 1344, 752)}</div><div><h2>One pro calls you. Not five.</h2><p>Tell us what is wrong and what town you are in. We match your request with one local {s['pro']} and tell you who it is, so you know who is calling. You talk it over, get their price, and you are free to say no.</p></div></section>
{area('From Marcus Hook to Manayunk', '<p>Tap &amp; Flame is for homes in Delaware County and Philadelphia. That can mean a row home in South Philly or an old stone house in Chadds Ford, so tell us roughly how old yours is. It helps a pro know what to bring.</p>')}
{quote(s, 'Get matched', 'Three quick steps, then we find you one local pro.')}"""


def mow(s):
    seasons = [
        ("Spring", "Clear the beds, cut clean edges and lay fresh mulch before the weeds wake up."),
        ("Summer", "Regular mowing, not too short. Longer grass shades its own roots and holds water better."),
        ("Fall", "Seed the thin patches as summer ends, the best time for it in most of Pennsylvania. Then keep the leaves off."),
        ("Winter", "Prune many trees and shrubs while they rest, and plan the patio you wanted last July."),
    ]
    year = "".join(f"<li><h3>{a}</h3><p>{b}</p></li>" for a, b in seasons)
    return f"""<section class="hero">{img('lawn-hero.jpg', 'Striped green lawn and flower beds in front of a house in morning sun', 1168, 880, FIRST)}<div class="hero-card"><h1>Come home to a yard you love.</h1><p>{e(s['name'])} matches you with one landscaper in Delaware County or Philadelphia for the mowing, the beds or the whole back yard.</p><a class="btn big" href="#quote">Get matched with a landscaper</a></div></section>
<section class="work" id="work"><article class="a"><h2>The lawn</h2><p>Mowing, trimming and edging on a schedule, so Saturday is yours again.</p><a href="#quote" data-job="Mowing and trimming">Start with mowing</a></article>
<article class="b">{img('planting-bed.jpg', 'Gloved hands planting among orange flowers', 1070, 712)}<div><h2>The beds</h2><p>Fresh mulch keeps moisture in and weeds down. Add plants picked for your light and your soil, and the front of the house changes in a day.</p><a href="#quote" data-job="Beds, mulch and planting">Start with the beds</a></div></article>
<article class="c">{img('lawn-band.jpg', 'Stone patio with a fire pit, seating and string lights at sunset', 1344, 752)}<div><h2>The evenings</h2><p>A patio, a fire pit, a few lights in the trees. The part of the yard you use after dinner.</p><a href="#quote" data-job="Patio or garden lighting">Start with a patio</a></div></article></section>
<section class="year" id="year"><h2>What a yard wants, and when</h2><ol>{year}</ol></section>
<section class="steps" id="steps"><h2>One landscaper calls you</h2><p>We match your request with one local landscaper, not a list of them, and we tell you who it is first. They look at the yard and give you their price. You are free to say no.</p></section>
{area('Big lawns and city yards', '<p>Mow &amp; Mulch covers Delaware County and Philadelphia. A half acre in Glen Mills and a small yard behind a row home need different things, so tell us which is yours.</p><p><b>Digging for a patio or a tree?</b> Pennsylvania asks for a call to 811 at least three business days before anyone digs, homeowners included. Ask your landscaper who is making it.</p>')}
{quote(s, 'Tell us about your yard', 'Three quick steps, then we find you one local landscaper.')}"""


def brake(s):
    rows = [
        ("It squeals when I stop", "Brakes", "Often worn pads. Catch it early and it is usually a smaller job than waiting until metal grinds on metal."),
        ("It pulls to one side", "Tires or steering", "Low tire pressure, uneven wear, alignment or a sticking brake can each do it. Check the pressure first."),
        ("A light came on", "Warning light or engine", "A steady check engine light means have it looked at soon. If it is flashing, ease off and get it seen right away."),
        ("It will not start", "Warning light or engine", "It may only be the battery. Ask the shop to test the starter and alternator too, before you buy parts."),
        ("The sticker is running out", "Inspection or something else", "Most Pennsylvania cars need a safety inspection every year. Ask if yours needs the emissions test too, so you only go once."),
    ]
    signs = "".join(f'<li><a href="#quote" data-job="{e(j)}"><h3>{e(t)}</h3><p>{e(p)}</p><span>Start here</span></a></li>' for t, j, p in rows)
    return f"""<section class="hero">{img('auto-hero.jpg', 'Mechanic looking up at a red car on a lift as the sun sets outside', 1168, 880, FIRST)}<div class="hero-copy"><h1>That noise will not fix itself.</h1><p>Tell us what the car is doing. {e(s['name'])} matches you with one repair shop in Delaware County or Philadelphia.</p><a class="btn big" href="#quote">Get matched with a shop</a></div></section>
<section class="signs" id="signs"><h2>What is it doing?</h2><ul>{signs}</ul><p class="stop"><b>Brake pedal soft, or going to the floor?</b> Do not drive it. Have it towed.</p></section>
<section class="strip" aria-label="The work">{img('auto-band.jpg', 'Mechanic photographing a worn brake disc', 1344, 752)}{img('tire-change.jpg', 'Gloved hands fitting a tire to a car on a lift', 1341, 891)}{img('engine-wrench.jpg', 'Hand holding a wrench over an engine', 951, 712)}</section>
<section class="steps" id="steps"><h2>How it goes</h2><ol><li><h3>You describe it</h3><p>What you hear, feel or see, and whether it still drives.</p></li><li><h3>We pick one shop</h3><p>One local shop, not a list. We tell you who it is before they call.</p></li><li><h3>You decide</h3><p>Ask to see the worn part and get the price before any work starts. You are free to say no.</p></li></ol></section>
{area('A shop close to home', '<p>Brake &amp; Tread covers Delaware County and Philadelphia. Tell us your town or neighborhood and we look for a shop you can get to without losing the day.</p>')}
{quote(s, 'Get matched', 'Three quick steps, then we find you one local shop.')}"""


def comb(s):
    asks = [
        ("I want to go lighter.", "Color or highlights", "Bring a photo, and say what is already on your hair. Old box color changes what can be done in one visit."),
        ("I need less work in the morning.", "Cut and style", "Say how many minutes you really spend on it. A cut should suit your weekday, not only the day you leave the salon."),
        ("My curls never sit right.", "Curls or texture", "Ask who in the salon cuts curly hair every week, and whether they cut it wet or dry."),
        ("I have a wedding.", "Wedding or event", "Ask for a trial run. Bring a photo of the neckline and anything you will wear in your hair."),
    ]
    say = "".join(f'<li><h3>\u201c{e(t)}\u201d</h3><p>{e(p)}</p><a href="#quote" data-job="{e(j)}">Start with this</a></li>' for t, j, p in asks)
    return f"""<section class="hero"><div class="hero-copy"><h1>Good hair starts with the right chair.</h1><p>Cuts, color, curls and big days in Delaware County and Philadelphia. {e(s['name'])} matches you with one local salon that does the hair you want.</p><a class="btn big" href="#quote">Get matched with a salon</a></div><div class="mirror">{img('salon-hero.jpg', 'Stylist finishing long, loose waves in a plum colored salon', 1168, 880, FIRST)}</div></section>
<section class="say" id="say"><h2>What to say in the chair</h2><ul>{say}</ul></section>
<section class="color" id="color">{img('salon-band.jpg', 'Hands painting lightener onto a section of brown hair over foil', 1344, 752)}<div><h2>Color</h2><p>Highlights, balayage, gray blending or one shade all over. Ask what it will need in six weeks, not only what it costs today.</p><p><b>Coloring soon?</b> Ask the salon for an allergy patch test about two days ahead, even if you have colored before.</p><a href="#quote" data-job="Color or highlights">Start with color</a></div></section>
<section class="steps" id="steps"><h2>One salon, picked for your hair</h2><p>We match your request with one local salon, not a list of them, and tell you who it is before they call. Talk it over and ask the price before you sit down. You are free to say no.</p></section>
{area('From Media to Mount Airy', '<p>Comb &amp; Gloss covers Delaware County and Philadelphia. Tell us your town or neighborhood and we look for a salon you can get to after work.</p>')}
{quote(s, 'Get matched', 'Three quick steps, then we find you one local salon.')}"""


BODY = {"tap-and-flame": (tap, [("#work", "What we match"), ("#steps", "How it goes")]),
        "mow-and-mulch": (mow, [("#work", "The yard"), ("#year", "Through the year")]),
        "brake-and-tread": (brake, [("#signs", "What is it doing?"), ("#steps", "How it goes")]),
        "comb-and-gloss": (comb, [("#say", "What to say"), ("#steps", "How it goes")])}


def page(s, title, desc, path, nav, main):
    name, url = e(s["name"]), f"https://{s['domain']}"
    a, b = s["words"]
    og = f'<meta property="og:type" content="website"><meta property="og:url" content="{url}/{path}"><meta property="og:site_name" content="{name}"><meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}"><meta property="og:image" content="{url}/img/{s["og"]}"><meta name="twitter:card" content="summary_large_image">'
    links = "".join(f'<a href="{h}">{e(t)}</a>' for h, t in nav)
    home = "/" if path else "#top"
    data = f'<script type="application/ld+json">{service_data(s)}</script>'
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{e(title)}</title><meta name="description" content="{e(desc)}"><link rel="canonical" href="{url}/{path}">{og}<meta name="theme-color" content="{s['theme']}"><link rel="icon" type="image/svg+xml" href="/img/icon.svg">{FONTS}<link href="https://fonts.googleapis.com/css2?{s['font'].replace('&', '&amp;')}&amp;display=swap" rel="stylesheet"><link rel="stylesheet" href="/base.css"><link rel="stylesheet" href="/style.css"></head><body>
<header class="top"><a class="mark" href="{home}" aria-label="{name}, home">{mark(s['icon'])}<b>{a} <i>&amp;</i> {b}</b></a><nav aria-label="Page">{links}<a class="btn" href="/#quote">Get matched</a></nav></header>
<main id="top">{main}</main>
<footer><b>{name}</b><p>{name} serves {AREA}, Pennsylvania. It is run by AI Gents and is not a {s['who']}. We match each request with one local {s['who']}, {'which' if s['who'] in ('repair shop', 'salon') else 'who'} pays us for the introduction. Photos show the kind of work, not finished jobs by a particular company. <a href="/privacy">Privacy</a></p></footer>
{'' if path else data + '<script src="/form.js" defer></script>'}</body></html>
"""


def privacy(s):
    name, who = e(s["name"]), s["who"]
    return f"""<div class="plain"><h1>Privacy</h1><p>{name} is run by AI Gents LLC. This page says what happens to the details you send us.</p>
<h2>What we collect</h2><p>Your name, phone number, email address, town, and what you tell us about the job. We also keep the words you agreed to, the date and time, and basic technical details such as your internet address and browser.</p>
<h2>Who gets it</h2><p>One local {who}, so they can contact you about what you asked for, and only because you agreed to that before sending. The {who} pays us for the introduction. We use service providers to run the website, store requests and send email. We do not share your details with anyone else unless the law requires it.</p>
<h2>What we do not do</h2><p>We do not add you to a mailing list, and this website uses no advertising or tracking cookies. It loads its lettering from Google Fonts, which receives your internet address when the page opens.</p>
<h2>Changing your mind</h2><p>Email <a href="mailto:contact@aigents.help">contact@aigents.help</a> to see, correct or delete what you sent, or to withdraw your request. If a {who} already has your details, we will tell them you withdrew.</p></div>"""


def main():
    for s in SITES:
        site = ROOT / "sites" / s["folder"]
        (site / "img").mkdir(parents=True, exist_ok=True)
        body, nav = BODY[s["folder"]]
        (site / "index.html").write_text(page(s, f"{s['title']} | {s['name']}", s["desc"], "", nav, body(s)))
        (site / "privacy.html").write_text(page(s, f"Privacy | {s['name']}", f"What {s['name']} does with the details you send.", "privacy", [], privacy(s)))
        shutil.copy(ROOT / "tools/lead-sites/base.css", site / "base.css")
        shutil.copy(ROOT / f"tools/lead-sites/{s['folder']}.css", site / "style.css")
        shutil.copy(ROOT / "js/property-concrete.js", site / "form.js")
        for f, src in s["images"].items():
            shutil.copy(ROOT / src / f, site / "img" / f)
        (site / "img/icon.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="{s["icon_color"]}">{s["icon"]}</svg>\n')
        (site / "vercel.json").write_text(VERCEL)
        url = f"https://{s['domain']}"
        (site / "robots.txt").write_text(f"User-agent: *\nAllow: /\n\nSitemap: {url}/sitemap.xml\n")
        (site / "sitemap.xml").write_text(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>{url}/</loc></url>\n  <url><loc>{url}/privacy</loc></url>\n</urlset>\n')
        print("built", s["folder"])


if __name__ == "__main__":
    main()
