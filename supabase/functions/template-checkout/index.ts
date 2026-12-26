import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { makeHandler } from './logic.js'

// Deploy with JWT checks off: Stripe calls ?hook=1 without one. See OFF-THE-RACK-CHECKOUT.md.
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const must = <T>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error('Database: ' + r.error.message); return r.data }

Deno.serve(makeHandler({
  env: (k: string) => Deno.env.get(k) ?? '',
  db: {
    menu: async (ids: string[]) => must(await admin.from('ag_billable_items').select('id,price_cents,monthly_cents,active').in('id', ids)),
    sales: async () => (must(await admin.rpc('ag_public_promotions')) as { items?: Record<string, unknown> } | null)?.items ?? {},
    record: async (p: unknown) => must(await admin.rpc('ag_record_template_sale', { p })),
    patch: async (id: string, v: Record<string, unknown>) => must(await admin.from('ag_template_orders').update({ ...v, updated_at: new Date().toISOString() }).eq('id', id).select('id')),
    bySubscription: async (id: string) => must(await admin.from('ag_template_orders').select('*').eq('stripe_subscription_id', id).maybeSingle()),
  },
}))
