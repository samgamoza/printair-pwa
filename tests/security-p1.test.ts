import { describe, it, expect, beforeAll } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  approvePartner,
  createAdmin,
  myPartnerId,
  serviceClient,
  signUpCustomer,
  signUpPartner,
  uniqueEmail,
} from './helpers';

/*
  Security slice P1 (audit 2026-10-07). Each test is one closed hole, exercised
  the way an attacker would: through the public API with a real session.
    npm run test:backend
*/
describe('Security P1', () => {
  let customer: SupabaseClient;
  let partner: SupabaseClient;
  let pendingPartner: SupabaseClient;
  let admin: SupabaseClient;
  let customerId: string;
  let partnerId: string;
  let pendingPartnerId: string;
  let projectId: string;
  let quoteId: string;

  beforeAll(async () => {
    admin = await createAdmin();
    customer = await signUpCustomer({ email: uniqueEmail('p1cust'), firstName: 'Ana', lastName: 'Reyes' });
    customerId = (await customer.auth.getUser()).data.user!.id;

    partner = await signUpPartner({
      email: uniqueEmail('p1partner'),
      contactName: 'Pat Ner',
      businessName: 'Approved Prints',
      city: 'Cebu City',
      categories: ['bakery'],
    });
    partnerId = await myPartnerId(partner);
    await approvePartner(admin, partnerId);

    pendingPartner = await signUpPartner({
      email: uniqueEmail('p1pending'),
      contactName: 'New Comer',
      businessName: 'Unvetted Prints',
      city: 'Cebu City',
      categories: ['bakery'],
    });
    pendingPartnerId = await myPartnerId(pendingPartner);

    const { data: project, error } = await customer
      .from('projects')
      .insert({ customer_id: customerId, title: 'Cake boxes', category: 'bakery', description: 'Windowed boxes', quantity: 200, delivery_city: 'Cebu City' })
      .select()
      .single();
    expect(error).toBeNull();
    projectId = project!.id;
    expect((await customer.rpc('submit_project', { p_project_id: projectId })).error).toBeNull();
  });

  // PA-4 ----------------------------------------------------------------------
  it('a new partner is pending_review and receives no briefs until approved', async () => {
    const { data: me } = await pendingPartner.rpc('my_partner_profile');
    expect(me?.[0]?.status).toBe('pending_review');

    const { data: opps } = await pendingPartner.from('opportunities').select('*').eq('project_id', projectId);
    expect(opps).toEqual([]);
    const { data: projects } = await pendingPartner.from('projects').select('*').eq('id', projectId);
    expect(projects).toEqual([]);

    // The approved partner was fanned out normally.
    const { data: oppsOk } = await partner.from('opportunities').select('*').eq('project_id', projectId);
    expect(oppsOk).toHaveLength(1);
  });

  it('approval back-fills open briefs; a non-admin cannot approve', async () => {
    const { error: denied } = await customer.rpc('admin_review_partner', { p_partner_id: pendingPartnerId, p_decision: 'active', p_reason: 'me' });
    expect(denied?.message).toMatch(/Admin access required/);

    const { data: queue } = await admin.from('partner_admin_review_queue').select('id');
    expect(queue?.some((r) => r.id === pendingPartnerId)).toBe(true);
    const { data: hiddenQueue } = await customer.from('partner_admin_review_queue').select('id');
    expect(hiddenQueue).toEqual([]);

    await approvePartner(admin, pendingPartnerId, 'Permit checked');
    const { data: opps } = await pendingPartner.from('opportunities').select('*').eq('project_id', projectId);
    expect(opps).toHaveLength(1);
    const { data: me } = await pendingPartner.rpc('my_partner_profile');
    expect(me?.[0]?.review_reason).toBe('Permit checked');
  });

  // PA-5 / PA-2 column privileges ------------------------------------------------
  it('hides partner review columns and designer private columns from everyone else', async () => {
    const { error } = await customer.from('partner_profiles').select('review_reason').eq('id', partnerId);
    expect(error?.message).toMatch(/permission denied/);
    const { error: dErr } = await customer.from('designer_profiles').select('application_note').limit(1);
    expect(dErr?.message).toMatch(/permission denied/);
    const { error: okErr } = await customer.from('designer_profiles').select('display_name').limit(1);
    expect(okErr).toBeNull();
  });

  it('a user cannot change the email on their profile, but can change their name', async () => {
    const { error } = await customer.from('profiles').update({ email: 'victim@example.com' }).eq('id', customerId);
    expect(error?.message).toMatch(/permission denied/);
    const { error: ok } = await customer.from('profiles').update({ full_name: 'Ana R.' }).eq('id', customerId);
    expect(ok).toBeNull();
  });

  it('a user can only mark their notifications read, never requeue or rewrite them', async () => {
    const svc = serviceClient();
    const { data: n } = await svc
      .from('notifications')
      .insert({ recipient_id: customerId, kind: 'QUOTE_RECEIVED', payload: { project_title: 'x' }, status: 'SENT' })
      .select()
      .single();
    const { error } = await customer.from('notifications').update({ status: 'PENDING', attempts: 0 }).eq('id', n!.id);
    expect(error?.message).toMatch(/permission denied/);
    const { error: payloadErr } = await customer.from('notifications').update({ payload: { path: '@evil' } }).eq('id', n!.id);
    expect(payloadErr?.message).toMatch(/permission denied/);
    const { error: ok } = await customer.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', n!.id);
    expect(ok).toBeNull();
  });

  // PA-3 ----------------------------------------------------------------------
  it('a submitted quotation cannot be edited; the customer selects the price they saw', async () => {
    const { data: q, error } = await partner
      .from('quotes')
      .insert({ project_id: projectId, partner_id: partnerId, total_price: 9800, down_payment_pct: 50, turnaround_days: 5, valid_until: '2030-01-01' })
      .select()
      .single();
    expect(error).toBeNull();
    quoteId = q!.id;
    expect((await partner.rpc('submit_quote', { p_quote_id: quoteId })).error).toBeNull();

    // RLS filters the row out of the UPDATE, so nothing changes and no row comes back.
    const { data: edited } = await partner.from('quotes').update({ total_price: 98000 }).eq('id', quoteId).select();
    expect(edited).toEqual([]);
    const { data: still } = await customer.from('quotes').select('total_price').eq('id', quoteId).single();
    expect(Number(still!.total_price)).toBe(9800);

    const { error: mismatch } = await customer.rpc('select_quote', { p_quote_id: quoteId, p_expected_total: 9000 });
    expect(mismatch?.message).toMatch(/changed since you last looked/);

    const { data: order, error: selErr } = await customer.rpc('select_quote', { p_quote_id: quoteId, p_expected_total: 9800 }).single();
    expect(selErr).toBeNull();
    expect(Number((order as { agreed_total: number }).agreed_total)).toBe(9800);
  });

  // PA-11 ---------------------------------------------------------------------
  it('a partner who was not chosen loses access to the brief once the customer decides', async () => {
    const { data } = await pendingPartner.from('projects').select('id').eq('id', projectId);
    expect(data).toEqual([]);
    const { data: winner } = await partner.from('projects').select('id').eq('id', projectId);
    expect(winner).toHaveLength(1);
  });

  // PA-17 ---------------------------------------------------------------------
  it('a project cannot be inserted already open or pre-selected', async () => {
    const { error } = await customer
      .from('projects')
      .insert({ customer_id: customerId, title: 'sneaky', category: 'bakery', status: 'OPEN_FOR_QUOTES' });
    expect(error?.message).toMatch(/row-level security/);
  });

  // PA-6 ----------------------------------------------------------------------
  it('the public key cannot run the mailer or write to money tables', async () => {
    const anon = (await import('./helpers')).freshClient();
    const { error } = await anon.rpc('dispatch_notifications');
    expect(error?.message).toMatch(/permission denied|not find the function/);
    const { error: orderErr } = await anon.from('orders').insert({ project_id: projectId, quote_id: quoteId, customer_id: customerId, partner_id: partnerId, status: 'CONFIRMED' });
    expect(orderErr?.message).toMatch(/permission denied/);
  });
});
