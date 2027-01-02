# AI Front Desk: website chat agents per client

One chat agent per client, managed from **AI Front Desk** on the client's record in The Office.

## Put one on a client's site
1. Open the client and choose **Set up the chat**. It starts off.
2. Fill in **What it knows** and save. Use only facts the client approved.
3. **See preview** shows the chat on top of their real site. Nothing on their site changes. Preview chats are marked Test, and their leads go only to contact@aigents.help.
4. Paste the line under **Code for their website** before `</body>` on their site.
5. Switch it on. Switching it off hides it the next time a page loads; the code can stay.

## Parts
- `js/site-agent.js`: the chat window that clients' sites load. Keep this address working, because it is pasted into other people's sites.
- `agent-preview.html`: the private preview (`?k=` preview key).
- `js/office-site-agent.js`: the section on the client's record.
- `supabase/functions/site-agent`: answers, leads, emails and limits. `logic.js` is tested by `node tests/site-agent.mjs`. Deploy with JWT checks off.
- `supabase/migrations/20270102090000_ag_site_agents.sql`: `ag_site_agents`, `ag_site_agent_chats`, `ag_site_agent_events`, `ag_site_agent_usage()`.

## Rules the function enforces
- The live chat answers only when the agent is on and the page is on one of the client's own addresses. The preview works only on aigents.help and our Vercel previews.
- It answers only from the saved facts. No prices, dates or promises unless they are written there.
- The conversation is stored by the function, not trusted from the browser.
- Limits: 500 characters a message, 12 messages a conversation, 8 a minute and 60 a day per visitor address, 5 leads a day per address, the client's monthly dollar limit, and a quarter of that in any one day. Over a limit it stops using AI and takes contact details instead. We get one email a month when the monthly limit is reached.
- A lead is saved before it is emailed. If the email fails, the client's record says so.

Website chat only. Texts, phone calls and Facebook or Instagram messages are not part of this.
