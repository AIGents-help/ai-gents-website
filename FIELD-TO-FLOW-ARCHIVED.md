# Field to Flow: archived December 25, 2026

Tony archived the Field to Flow link and content on the public site. Nothing was lost.

- `/operations` redirects to `/capabilities`. The redirect is temporary (307) in `vercel.json`.
- The page itself is still here: `operations.html`. The scroll story's code is still in `css/motion.css` and `js/motion.js`.
- Removed: the menu and footer links, the homepage picker item and scroll story, the related-service cards, the FAQ entry, the contact form option and the sitemap entry.
- Unchanged: the Field to Flow assessment in The Office service menu, and the homepage chat (the `gent-chat` function), which can still suggest it until that function is redeployed.

To bring it back, revert the commit that added this file.
