# AI Gents Industrial: archived December 25, 2026

Tony paused the Industrial side to focus on contractor businesses. Nothing was deleted.

- `/industrial` and its three product pages redirect to the homepage. The redirect is temporary (307) in `vercel.json`, so search engines are not told the pages are gone for good.
- The pages and assets are still here: `industrial.html`, `industrial/`, `css/industrial*.css`, `css/side-switch.css`, `js/industrial.js`, `js/side-switch.js`, `images/logo-industrial-white.png`.
- Removed from every other page: the Enterprise | Industrial switch, the homepage banner, and the hero and footer links. The four Industrial entries also came out of `sitemap.xml`.

To bring it back, revert the commit that added this file.
