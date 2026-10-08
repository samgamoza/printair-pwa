import { describe, it, expect, beforeAll } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { approvePartner, createAdmin, myPartnerId, serviceClient, signUpCustomer, signUpPartner, uniqueEmail } from './helpers';

/*
  Security slice P3 (audit 2026-10-07): the hash-chained audit_events log and
  the append-only ledgers. Needs the local stack: npm run test:backend
*/
describe('Security P3', () => {
  let customer: SupabaseClient;
  let partner: SupabaseClient;
  let admin: SupabaseClient;
  let svc: SupabaseClient;
  let partnerId: string;

  beforeAll(async () => {
    admin = await createAdmin();
    svc = serviceClient();
    customer = await signUpCustomer({ email: uniqueEmail('p3cust'), firstName: 'Cora', lastName: 'Lim' });
    partner = await signUpPartner({ email: uniqueEmail('p3partner'), contactName: 'Pat Ner', businessName: 'P3 Prints', city: 'Cebu City', categories: ['bakery'] });
    partnerId = await myPartnerId(partner);
  });

  it('an admin decision lands in the chain, in the same transaction, and the chain verifies', async () => {
    await approvePartner(admin, partnerId, 'P3 chain test');
    const { data: rows } = await svc.from('audit_events').select('seq, action, target_table, details, prev_hash, hash').eq('target_table', 'partner_profiles').eq('target_id', partnerId).order('seq');
    const actions = (rows ?? []).map((r) => r.action);
    expect(actions).toContain('partner_profiles.status');
    expect(actions.some((a) => a.startsWith('partner_review'))).toBe(true);
    const { data: v } = await svc.rpc('audit_chain_verify').single();
    expect(v).toMatchObject({ ok: true });
    expect(Number((v as { checked: number }).checked)).toBeGreaterThan(0);
  });

  it('audit rows and the admin log cannot be edited or deleted, even by the service role', async () => {
    const { data: first } = await svc.from('audit_events').select('seq').order('seq').limit(1).single();
    expect((await svc.from('audit_events').update({ details: {} }).eq('seq', first!.seq)).error?.message).toMatch(/append-only/);
    expect((await svc.from('audit_events').delete().eq('seq', first!.seq)).error?.message).toMatch(/append-only/);
    expect((await svc.from('admin_audit_log').delete().eq('target_id', partnerId)).error?.message).toMatch(/append-only/);
  });

  it('only admins read the chain; nobody can write to it directly', async () => {
    const { data: asCustomer } = await customer.from('audit_events').select('seq');
    expect(asCustomer).toEqual([]);
    const { data: asAdmin } = await admin.from('audit_events').select('seq').limit(1);
    expect(asAdmin).toHaveLength(1);
    expect((await customer.rpc('audit_event', { p_action: 'x', p_target_table: 'y', p_target_id: 'z' })).error?.message).toMatch(/permission denied|not find the function/);
    expect((await customer.from('audit_events').insert({ action: 'x', target_table: 'y', prev_hash: '', hash: '' })).error?.message).toMatch(/permission denied/);
  });

  it('the daily check records a result only admins can read', async () => {
    expect((await svc.rpc('run_audit_chain_check')).error).toBeNull();
    const { data: latest } = await admin.from('audit_chain_checks').select('ok, checked').order('id', { ascending: false }).limit(1).single();
    expect(latest).toMatchObject({ ok: true });
    const { data: asCustomer } = await customer.from('audit_chain_checks').select('ok');
    expect(asCustomer).toEqual([]);
  });
});
