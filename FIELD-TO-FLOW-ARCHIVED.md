# Field to Flow: archived December 25, 2026

Tony archived the Field to Flow link and content on the public site. Nothing was lost.

- `/operations` redirects to `/capabilities`. The redirect is temporary (307) in `vercel.json`.
- The page itself is still here: `operations.html`. The scroll story's code is still in `css/motion.css` and `js/motion.js`.
- Removed: the menu and footer links, the homepage picker item and scroll story, the related-service cards, the FAQ entry, the contact form option and the sitemap entry.
- The homepage chat (`gent-chat`) no longer suggests it, and the Field to Flow assessment is switched off, not deleted, in The Office service menu.

To bring it back, revert the commit that added this file, restore the chat's service entry and redeploy `gent-chat`, and switch the assessment on in The Office.
