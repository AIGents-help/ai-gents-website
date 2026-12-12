import re, sys, markdown, html, json
import os
SITE=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); MOD=SITE+'/content/mastery'
src=open(SITE+'/google-review-kickstart.html').read()
nav=re.search(r'<nav class="site-nav".*?</nav>',src,re.S).group(0)
foot=re.search(r'<footer class="footer">.*?</footer>',src,re.S).group(0)
def absol(s):
    s=re.sub(r'href="([a-z0-9-]+)\.html"',lambda m:'href="/'+('' if m.group(1)=='index' else m.group(1))+'"',s)
    return s.replace('src="images/','src="/images/')
nav=absol(nav); foot=absol(foot)
# On the course pages, the account link goes to the course sign-in / sign-up page (The Office stays linked from there and elsewhere).
_office='<a class="nav-account" href="/office" aria-label="Sign in to your AI Gents account">Account / Sign in</a>'
assert _office in nav
nav=nav.replace(_office,'<a class="nav-account" href="/mastery/account" aria-label="Sign in to your free course account">Sign in</a>')
FONTS='<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;0,600;1,400&family=DM+Sans:wght@400;500;600&display=swap" rel="stylesheet">'
def head(title,desc,canon,robots=None,extra=''):
    return ('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
      +f'<meta name="description" content="{desc}"><link rel="canonical" href="{canon}">'
      +(f'<meta name="robots" content="{robots}">' if robots else '')
      +f'<meta property="og:type" content="website"><meta property="og:site_name" content="AI Gents"><meta property="og:url" content="{canon}"><meta property="og:title" content="{title}"><meta property="og:description" content="{desc}"><meta property="og:image" content="https://aigents.help/images/ai-gents-social-preview.jpg"><meta name="twitter:card" content="summary_large_image">'
      +f'<title>{title}</title><link rel="icon" type="image/png" href="/images/logo-white.png">'+FONTS
      +'<link rel="stylesheet" href="/css/style.css"><link rel="stylesheet" href="/css/motion.css"><link rel="stylesheet" href="/css/side-switch.css"><link rel="stylesheet" href="/css/mastery.css">'+extra+'</head>')
SCRIPTS='<script type="module" src="/js/site-account.js"></script><script src="/js/main.js" defer></script><script src="/js/motion.js" defer></script><script src="/js/side-switch.js" defer></script><script src="/js/mastery.js" defer></script>'

TITLES=['Start here','Get found everywhere','Reviews that win the click','A website that answers','Posts that start conversations','Local ads on a small budget','AI as your back office','Measure and keep it running']
BLURB=['','Correct, matching listings on Google, Apple Business, Yelp, Facebook and Bing, so Siri, Alexa, ChatGPT and Copilot send customers to you.',
 'Ask every customer the right way, answer every review, and never break a platform rule.',
 'Pass the 5-second phone test and give AI assistants plain facts they can quote.',
 'Three posts a week that start real conversations with local customers, in 45 minutes.',
 'Only pay for what already works for free, and know your cost to win a customer.',
 'Missed-call text back, instant replies and a copy-and-paste prompt library.',
 'A 10-minute Friday scorecard and a 30-minute monthly tune-up that keeps it all working.']
SC=['Search "[your trade] near me". Are you in the top 3 map results?','Ask Siri "find a [your trade] near me". Does it name you?','Ask ChatGPT or Copilot "best [your trade] in [your town]". Are you mentioned?','Are your hours, phone and address identical on Google, Apple Maps, Bing, Yelp and Facebook?','Do you have more Google reviews than the #3 business in your category?','Did you get at least 2 new reviews in the last 30 days?','Have you replied to every review from the last 90 days?','Does your website show what you do, where, and your phone number in the first screen on a phone?','Have you posted on Google or Facebook in the last 14 days?','Does every missed call get a text back within 5 minutes?']

def scorecard():
    rows=''.join(f'<div class="sc-row"><span>{i+1}</span><span>{html.escape(q)}</span><input type="checkbox" data-k="sc{i+1}-d1" aria-label="Day 1, check {i+1}"><input type="checkbox" data-k="sc{i+1}-d30" aria-label="Day 30, check {i+1}"></div>' for i,q in enumerate(SC))
    return '<div class="scorecard"><div class="sc-head"><span>#</span><span>Check</span><span>Day 1</span><span>Day 30</span></div>'+rows+'<div class="sc-total"><span></span><span>Your score</span><b data-total="d1">0/10</b><b data-total="d30">0/10</b></div></div>'

def render(n):
    md=open(f'{MOD}/{n}.md').read()
    md=md.replace('[[SCORECARD]]','<div markdown="0">SCPLACEHOLDER</div>')
    h=markdown.markdown(md,extensions=['tables','md_in_html'])
    h=h.replace('<div markdown="0">SCPLACEHOLDER</div>',scorecard()).replace('<div>SCPLACEHOLDER</div>',scorecard()).replace('SCPLACEHOLDER',scorecard())
    h=re.sub(r'<p>\[\[COPY\]\](.*?)\[\[/COPY\]\]</p>',lambda m:'<div class="copybox"><p>'+m.group(1)+'</p><button type="button">Copy text</button></div>',h,flags=re.S)
    k=[0]
    def li(m):
        k[0]+=1; return f'<li><label><input type="checkbox" data-k="m{n}-{k[0]}"><span>{m.group(1)}</span></label></li>'
    h=re.sub(r'<li>\[ \] (.*?)</li>',li,h)
    h=re.sub(r'<ul>(\s*<li><label><input)',r'<ul class="checks">\1',h)
    h=h.replace('<table>','<div class="table-scroll"><table>').replace('</table>','</table></div>')
    def dfy(m):
        inner=m.group(1).strip()
        if 'href=' in inner:
            return '<div class="dfy">'+inner+'</div>'
        return '<div class="dfy">'+inner+'<a class="button" href="/contact?service=reviews">Talk to AI Gents</a></div>'
    h=re.sub(r'<blockquote>\s*(<p><strong>Want .*?</p>)\s*</blockquote>',dfy,h,flags=re.S)
    h=re.sub(r'<h1>(.*?)</h1>',r'<h1>\1</h1>',h)
    label='Start here' if n==0 else f'Module {n} of 7'
    if n==0: h='<h1>Start here</h1>'+h
    return f'<section class="course-module" id="m{n}"><p class="mnum">{label}</p>{h}</section>'

# ---- course page
mods=''.join(render(n) for n in range(8))
cnav=''.join(f'<a href="#m{n}">{"Start" if n==0 else str(n)+". "+TITLES[n]}</a>' for n in range(8))
course=(head('Online Business Mastery: the course | AI Gents','Your free 30-day Online Business Mastery course from AI Gents.','https://aigents.help/mastery/course','noindex,follow')
 +'<body class="offer-page" data-obm-course>'+nav+'<main><header class="wrap course-head"><p class="eyebrow">Free course · by AI Gents</p><h1>Online Business <em>Mastery</em></h1>'
 +'<p class="lede">A 30-day plan to get your business found, chosen and called on Google, Siri, Alexa, ChatGPT, Copilot and Facebook. Every step works from your phone. Finish all 7 modules to earn your certificate.</p>'
 +'<div class="course-progress"><div class="bar"><i></i></div><span>0% complete</span></div><p class="course-sync" data-sync></p><p class="course-account" data-account></p>'
 +'<div class="course-tools"><button type="button" data-print>Print or save as PDF</button><button type="button" data-reset>Clear my ticks</button></div></header>'
 +f'<nav class="course-nav" aria-label="Course modules"><div class="wrap">{cnav}</div></nav>'
 +f'<div class="wrap course-body"><div>{mods}</div></div>'
 +'<section class="course-complete wrap" id="finish" aria-live="polite"></section>'
 +'<section class="course-finish wrap"><p class="eyebrow">At your service</p><h2>Rather have it <em style="color:var(--gold);font-style:normal">done for you?</em></h2><p class="section-lede" style="margin-inline:auto">AI Gents does every module in this course for local businesses, on your phone, with you. Start with a free 10-minute listing check.</p><a class="button" href="/contact?service=reviews">Book a free listing check <span aria-hidden="true">↗</span></a></section>'
 +'</main>'+foot+SCRIPTS+'</body></html>')
import os; os.makedirs(SITE+'/mastery',exist_ok=True)
open(SITE+'/mastery/course.html','w').write(course)

# ---- landing page
mlist=''.join(f'<li><h3>{TITLES[n]}</h3><p>{BLURB[n]}</p></li>' for n in range(1,8))
desc='Free 30-day course for local business owners: get found on Google, Siri, Alexa, ChatGPT and Copilot, earn more reviews, post smarter, run small ads and use AI tools. All from your phone.'
ld=json.dumps({"@context":"https://schema.org","@graph":[{"@type":"Course","name":"Online Business Mastery","description":desc,"url":"https://aigents.help/mastery","isAccessibleForFree":True,"inLanguage":"en","provider":{"@id":"https://aigents.help/#organization"},"offers":{"@type":"Offer","price":"0","priceCurrency":"USD","category":"Free"},"hasCourseInstance":{"@type":"CourseInstance","courseMode":"online","courseWorkload":"PT10H"}},{"@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"AI Gents","item":"https://aigents.help/"},{"@type":"ListItem","position":2,"name":"Online Business Mastery","item":"https://aigents.help/mastery"}]}]})
faq=[('Is it really free?','Yes. No credit card, no trial. We share it because owners who understand this stuff make great clients when they want help doing it.'),
 ('Do I need a computer?','No. Every step works from your phone, using apps you mostly already have.'),
 ('How long does it take?','About 2 hours a week for 30 days, then 10 minutes on Fridays to keep it running.'),
 ('Who is it for?','Owners of local service businesses: trades, salons and barbers, groomers, auto shops, landscapers, restaurants and shops.'),
 ('Do I need an account?','Yes, a free one. Create it with your email and a password and the course opens right away. Confirm your email from the link we send, then sign in on any device and your progress follows you.'),
 ('What emails will I get?','A link to confirm your account right away, then short, useful tips and the occasional offer from AI Gents. Unsubscribe anytime.')]
faqh=''.join(f'<details><summary>{q}</summary><p>{a}</p></details>' for q,a in faq)
landing=(head('Free Course: Online Business Mastery for Local Businesses | AI Gents',desc,'https://aigents.help/mastery',None,f'<script type="application/ld+json">{ld}</script>')
 +'<body class="offer-page">'+nav+'<main>'
 +'<header class="wrap obm-hero"><div><p class="eyebrow">Free 30-day course · for local business owners</p><h1>Get found, chosen<br><em>and called.</em></h1>'
 +'<p class="lede">Online Business Mastery is the exact playbook we use for our clients, free. Step by step, you&rsquo;ll fix how your business shows up on Google, Siri, Alexa, ChatGPT and Copilot, earn more reviews, and turn posts into phone calls. All from your phone.</p>'
 +'<ul class="obm-points" style="margin-top:26px"><li>7 short modules + a 30-day plan</li><li>Phone-friendly checklists that save your progress</li><li>Copy-and-paste texts and AI prompts</li><li>A 10-point scorecard to measure your gains</li></ul>'
 +'<div class="obm-actions" style="margin-top:28px"><a class="button" href="/mastery/account#create">Create free account <span aria-hidden="true">→</span></a><a class="text-link" href="/mastery/account">Already have an account? Sign in</a></div>'
 +'<div data-obm-cover></div></div>'
 +'<div class="obm-sticky"><div data-obm-slot data-title="Create your free account" data-sub="The course opens right away."></div></div></header>'
 +f'<section class="section muted" id="what"><div class="wrap"><p class="eyebrow">What&rsquo;s inside</p><h2>Seven modules. One small win at a time.</h2><p class="section-lede">Start with a 10-point scorecard, then do one module every few days. Each ends with a checklist and a clear &ldquo;done when&rdquo; line, so you always know where you stand.</p><ol class="obm-modules">{mlist}</ol></div></section>'
 +'<section class="section"><div class="wrap offer-split"><div><p class="eyebrow">Why we give it away</p><h2>Built by owners, for owners.</h2></div><div><p class="section-lede">AI Gents is a small Delaware County team that sets up AI and online tools for local businesses. Plenty of owners would rather do it themselves, and this course shows you exactly how. If you&rsquo;d rather hand it off, we&rsquo;re here for that too.</p></div></div></section>'
 +f'<section class="section muted"><div class="wrap"><p class="eyebrow">Questions</p><h2>Before you start.</h2><div class="faq">{faqh}</div></div></section>'
 +'<section class="section cta-section"><div class="wrap obm-hero" style="padding:0"><div><p class="eyebrow">Start today</p><h2>Your customers are searching<br><em style="color:var(--gold);font-style:normal">right now.</em></h2><p class="section-lede">Make sure they find you. The course is free, and module 1 takes one afternoon.</p></div><div data-obm-slot data-short data-title="Create your free account"></div></div></section>'
 +'</main>'+foot+SCRIPTS+'</body></html>')
open(SITE+'/mastery.html','w').write(landing)

# ---- certificate page (public verify link; content filled by js/mastery.js from the course-progress function)
cert=(head('Certificate of completion: Online Business Mastery | AI Gents','Verified certificate of completion for the Online Business Mastery course by AI Gents.','https://aigents.help/mastery/certificate','noindex,follow')
 +'<body class="offer-page cert-page" data-obm-cert>'+nav+'<main class="wrap cert-wrap"><div data-cert><p class="cert-msg">Checking certificate…</p></div>'
 +'<section class="cert-cta"><p class="eyebrow">Online Business Mastery</p><p>A free 30-day course from AI Gents that helps local owners get found, chosen and called. <a href="/mastery">Take the course free →</a></p></section>'
 +'</main>'+foot+SCRIPTS+'</body></html>')
open(SITE+'/mastery/certificate.html','w').write(cert)

# ---- account page: sign in / create account / forgot password (filled by js/mastery.js; handles our email links)
acct=(head('Sign in: Online Business Mastery | AI Gents','Sign in to your free Online Business Mastery course account, or create one.','https://aigents.help/mastery/account','noindex,follow')
 +'<body class="offer-page" data-obm-account>'+nav+'<main class="wrap acct-wrap"><p class="eyebrow">Free course · Online Business Mastery</p><h1>Your course <em>account.</em></h1>'
 +'<p class="lede">Sign in to pick up where you left off on any device, or create a free account to start.</p>'
 +'<div data-acct><p class="cert-msg">Loading…</p></div>'
 +'<p class="acct-note">AI Gents client or team member? <a href="/office">Sign in to The Office</a>.</p>'
 +'</main>'+foot+SCRIPTS+'</body></html>')
open(SITE+'/mastery/account.html','w').write(acct)
print('built', len(course), len(landing))
