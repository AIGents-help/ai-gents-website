# Live voice for the Gent

A visitor can talk with the Gent on the homepage and hear him answer. Website only: no phone number and no client sites.

- **Service:** ElevenLabs Agents, using Claude Haiku 5.5 to answer. The key is the Supabase secret `ELEVENLABS_API_KEY`. It needs access to ElevenLabs Agents (read and write) and never reaches a browser.
- **Code:** `supabase/functions/gent-voice` (rules in `logic.js`), `js/gent-voice.js` (screen), `js/vendor/elevenlabs-client-1.45.0.js` (ElevenLabs' browser library, MIT, unmodified apart from its source map line, loaded only when the voice screen opens).
- **The agent is managed from code.** The function creates it in ElevenLabs on the first call and updates it when `agentConfig()` changes. Edits made on the ElevenLabs site are overwritten by the next change here.
- **Facts:** the services list must match `gent-chat/index.ts`. `node tests/gent-voice.mjs` fails when they differ.

## Who can use it
Voice is off for visitors. The private link is `https://aigents.help/?voice=` plus `test_key` from `public.ag_gent_voice`; it works for that browser tab. To open it to everyone: `update ag_gent_voice set public_on = true where id = 1;`

## Limits
- 3 minutes a call, enforced by ElevenLabs.
- 60 minutes a month in total, tests included (`monthly_minutes`). A call counts as 3 minutes until ElevenLabs reports its real length.
- Visitors: 3 calls a day each, 10 a day in all. Test link: 20 a day. The agent itself stops at 40 a day.

## Privacy
He says he is an AI in his first sentence, and the screen says so before the call. Audio recording is off. ElevenLabs keeps the written transcript for 30 days. It joins the typed chat, so it reaches the team only if the visitor sends their details.
