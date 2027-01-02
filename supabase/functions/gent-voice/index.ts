import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { makeHandler } from './logic.js'

// Deploy with JWT checks off: website visitors have no account. logic.js checks where the request comes from,
// whether voice is on (or the private test key is right) and every minute cap. See GENT-VOICE.md.
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const must = <T>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error('Database: ' + r.error.message); return r.data }
const calls = () => admin.from('ag_gent_voice_calls')

// Same public price the typed Gent uses (see websitePrice in gent-chat).
const KICKSTART_ID = 'fd25ec63-91a4-4240-8e5a-c0c53529f642'
async function priceNote() {
  const data = must(await admin.rpc('ag_public_promotions')) as { items?: Record<string, { once?: number; sale?: { once: number } }> } | null
  const item = data?.items?.[KICKSTART_ID], usd = (c: number) => '$' + (c % 100 ? (c / 100).toFixed(2) : c / 100)
  if (item?.sale) return `Price on the website now: Google Review Kick-Start is on sale for ${usd(item.sale.once)}, one time (regular price ${usd(item.once ?? 0)}).`
  return `Price on the website now: Google Review Kick-Start is ${usd(item?.once ?? 49700)}, one time.`
}

Deno.serve(makeHandler({
  env: (k: string) => Deno.env.get(k) ?? '',
  priceNote,
  db: {
    settings: async () => must(await admin.from('ag_gent_voice').select('*').eq('id', 1).single()),
    saveAgent: async (agent_id: string, agent_hash: string) => must(await admin.from('ag_gent_voice').update({ agent_id, agent_hash, updated_at: new Date().toISOString() }).eq('id', 1).select('id')),
    reserve: async (args: Record<string, unknown>) => must(await admin.rpc('ag_gent_voice_reserve', args)),
    release: async (id: string) => must(await calls().delete().eq('id', id).is('conversation_id', null).select('id')),
    attach: async (id: string, conversation_id: string, since: string) => must(await calls().update({ conversation_id }).eq('id', id).is('conversation_id', null).gte('created_at', since).select('*').maybeSingle()),
    unsettled: async () => must(await calls().select('*').is('seconds', null).not('conversation_id', 'is', null).order('created_at', { ascending: false }).limit(5)),
    setSeconds: async (id: string, seconds: number) => must(await calls().update({ seconds }).eq('id', id).select('id')),
  },
}))
