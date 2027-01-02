import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import Anthropic from 'npm:@anthropic-ai/sdk@1.19.0'
import { makeHandler } from './logic.js'

// Deploy with JWT checks off: website visitors have no account. logic.js checks the site key, the address the
// request comes from, and every usage limit. See OFFICE-SITE-AGENTS.md.
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const anthropic = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') ?? '', maxRetries: 1, timeout: 25_000 })
const must = <T>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error('Database: ' + r.error.message); return r.data }
const agents = () => admin.from('ag_site_agents'), chats = () => admin.from('ag_site_agent_chats')

Deno.serve(makeHandler({
  env: (k: string) => Deno.env.get(k) ?? '',
  db: {
    bySite: async (k: string) => must(await agents().select('*').eq('site_key', k).maybeSingle()),
    byPreview: async (k: string) => must(await agents().select('*').eq('preview_key', k).maybeSingle()),
    chat: async (agent: string, session: string) => must(await chats().select('*').eq('agent_id', agent).eq('session_id', session).maybeSingle()),
    saveChat: async (row: Record<string, unknown>) => must(await chats().upsert(row, { onConflict: 'agent_id,session_id' }).select('id')),
    markEmailed: async (agent: string, session: string) => must(await chats().update({ lead_emailed: true }).eq('agent_id', agent).eq('session_id', session).select('id')),
    event: async (row: Record<string, unknown>) => must(await admin.from('ag_site_agent_events').insert(row).select('id')),
    capAlerted: async (id: string, month: string) => must(await agents().update({ cap_alerted_month: month }).eq('id', id).select('id')),
    usage: async (id: string, ip: string) => must(await admin.rpc('ag_site_agent_usage', { p_agent: id, p_ip: ip }).single()),
  },
  model: async ({ system, messages, steer, schema }: { system: string; messages: Anthropic.MessageParam[]; steer: string; schema: Record<string, unknown> }) => {
    const r = await anthropic.messages.create({
      model: 'claude-haiku-5-5', max_tokens: 900,
      system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
      messages: steer ? [...messages, { role: 'system', content: steer } as unknown as Anthropic.MessageParam] : messages,
      output_config: { effort: 'low', format: { type: 'json_schema', schema } },
    })
    const u = r.usage, fresh = u.input_tokens ?? 0, made = u.cache_creation_input_tokens ?? 0, read = u.cache_read_input_tokens ?? 0
    return { ok: r.stop_reason === 'end_turn', text: r.content.filter((b) => b.type === 'text').map((b) => (b as Anthropic.TextBlock).text).join(''), input: fresh + made + read, billedInput: fresh + made * 1.25 + read * 0.1, output: u.output_tokens ?? 0 }
  },
}))
