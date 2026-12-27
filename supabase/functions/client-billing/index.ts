import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { makeHandler } from './logic.js'

// Deploy with JWT checks off: clients open their link without an account and Stripe calls ?hook=1.
// Making and cancelling links checks the signed-in person here instead. See CLIENT-PAYMENT-LINKS.md.
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const must = <T>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error('Database: ' + r.error.message); return r.data }
const links = () => admin.from('ag_billing_links')

Deno.serve(makeHandler({
  env: (k: string) => Deno.env.get(k) ?? '',
  db: {
    // The user id when the token belongs to an owner or admin of The Office, else null.
    staff: async (token: string) => {
      const { data } = await admin.auth.getUser(token); if (!data?.user) return null
      const s = must(await admin.from('ag_staff').select('role').eq('user_id', data.user.id).maybeSingle())
      return s && ['owner', 'admin'].includes(s.role) ? data.user.id : null
    },
    byToken: async (t: string) => must(await links().select('*').eq('token', t).maybeSingle()),
    byId: async (id: string) => must(await links().select('*').eq('id', id).maybeSingle()),
    bySubscription: async (id: string) => must(await links().select('*').eq('stripe_subscription_id', id).maybeSingle()),
    forProfile: async (key: string, livemode: boolean) => must(await links().select('*').eq('profile_key', key).eq('livemode', livemode).neq('status', 'cancelled')),
    add: async (row: Record<string, unknown>) => must(await links().insert(row).select('*').single()),
    patch: async (id: string, v: Record<string, unknown>) => must(await links().update({ ...v, updated_at: new Date().toISOString() }).eq('id', id).select('*').single()),
    billing: async (key: string) => must(await admin.from('ag_crm_billing').select('*').eq('profile_key', key).maybeSingle()),
    saveBilling: async (key: string, v: Record<string, unknown>) => must(await admin.from('ag_crm_billing').upsert({ profile_key: key, ...v, updated_at: new Date().toISOString() }, { onConflict: 'profile_key' }).select('profile_key')),
    pay: async (row: Record<string, unknown>) => must(await admin.from('ag_payments').upsert(row, { onConflict: 'stripe_ref', ignoreDuplicates: true }).select('id')),
  },
}))
