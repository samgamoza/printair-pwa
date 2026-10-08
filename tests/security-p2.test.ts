import { describe, it, expect, beforeAll } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { approvePartner, createAdmin, freshClient, myPartnerId, serviceClient, signUpCustomer, signUpPartner, uniqueEmail } from './helpers';

/*
  Security slice P2 (audit 2026-10-07, PA-9 / PA-10 and the dispatcher).
  Settlement is one transaction behind settle_checkout_payment(); the
  dispatcher claims rows with claim_notifications(). Needs the local stack:
    npm run test:backend
*/
describe('Security P2', () => {
  let customer: SupabaseClient;
  let partner: SupabaseClient;
  let admin: SupabaseClient;
  let svc: SupabaseClient;
  let customerId: string;
  let partnerId: string;
  let projectId: string;
  let orderId: string;
  let feeCentavos: number;

  beforeAll(async () => {
    admin = await createAdmin();
    svc = serviceClient();
    customer = await signUpCustomer({ email: uniqueEmail('p2cust'), firstName: 'Ben', lastName: 'Cruz' });
    customerId = (await customer.auth.getUser()).data.user!.id;
    partner = await signUpPartner({ email: uniqueEmail('p2partner'), contactName: 'Pat Ner', businessName: 'P2 Prints', city: 'Cebu City', categories: ['bakery'] });
    partnerId = await myPartnerId(partner);
    await approvePartner(admin, partnerId);

    const { data: project } = await customer
      .from('projects')
      .insert({ customer_id: customerId, title: 'Cake boxes', category: 'bakery', description: 'Windowed boxes', quantity: 200, delivery_city: 'Cebu City' })
      .select()
      .single();
    projectId = project!.id;
    expect((await customer.rpc('submit_project', { p_project_id: projectId })).error).toBeNull();
    const { data: q } = await partner
      .from('quotes')
      .insert({ project_id: projectId, partner_id: partnerId, total_price: 9800, down_payment_pct: 50, turnaround_days: 5, valid_until: '2030-01-01' })
      .select()
      .single();
    expect((await partner.rpc('submit_quote', { p_quote_id: q!.id })).error).toBeNull();
    const { data: order } = await customer.rpc('select_quote', { p_quote_id: q!.id, p_expected_total: 9800 }).single();
    orderId = (order as { id: string }).id;
    const { data: pay } = await svc.from('booking_payments').select('amount').eq('order_id', orderId).single();
    feeCentavos = Math.round(Number(pay!.amount) * 100);
    // Two checkout sessions: the customer opened checkout twice (PA-9).
    for (const id of ['cs_p2_old', 'cs_p2_new']) {
      expect((await svc.from('checkout_sessions').insert({ provider_checkout_id: id, kind: 'print', order_id: orderId, amount: pay!.amount, currency: 'PHP' })).error).toBeNull();
    }
    await svc.from('booking_payments').update({ provider_checkout_id: 'cs_p2_new' }).eq('order_id', orderId);
  });

  const settle = (args: Record<string, unknown>) =>
    svc.rpc('settle_checkout_payment', {
      p_checkout_id: null, p_reference: null, p_outcome: 'paid', p_provider_payment_id: null, p_event_id: null, p_amount_centavos: null, p_currency: null, p_kind: null, ...args,
    });

  // PA-10 ---------------------------------------------------------------------
  it('a payment for the wrong amount or currency never confirms the order', async () => {
    const wrongAmount = await settle({ p_checkout_id: 'cs_p2_new', p_event_id: 'evt_p2_1', p_amount_centavos: 1, p_currency: 'PHP' });
    expect(wrongAmount.data).toMatchObject({ handled: false, reason: 'amount mismatch' });
    const wrongCurrency = await settle({ p_checkout_id: 'cs_p2_new', p_event_id: 'evt_p2_2', p_amount_centavos: feeCentavos, p_currency: 'USD' });
    expect(wrongCurrency.data).toMatchObject({ handled: false, reason: 'currency mismatch' });
    const { data: order } = await svc.from('orders').select('status').eq('id', orderId).single();
    expect(order!.status).toBe('AWAITING_PAYMENT');
  });

  // PA-9 ----------------------------------------------------------------------
  it('a payment made on an older checkout session still confirms the order, in one transaction', async () => {
    const r = await settle({ p_checkout_id: 'cs_p2_old', p_reference: orderId, p_provider_payment_id: 'pay_p2', p_event_id: 'evt_p2_3', p_amount_centavos: feeCentavos, p_currency: 'PHP' });
    expect(r.data).toMatchObject({ handled: true, confirmed: true, kind: 'print' });
    const { data: pay } = await svc.from('booking_payments').select('status, provider_checkout_id, provider_payment_id').eq('order_id', orderId).single();
    expect(pay).toMatchObject({ status: 'paid', provider_checkout_id: 'cs_p2_old', provider_payment_id: 'pay_p2' });
    const { data: order } = await svc.from('orders').select('status').eq('id', orderId).single();
    expect(order!.status).toBe('CONFIRMED');
    const { data: events } = await svc.from('order_status_events').select('id').eq('order_id', orderId).eq('status', 'CONFIRMED');
    expect(events).toHaveLength(1);
  });

  it('a replayed event and a second event for a paid order change nothing', async () => {
    const replay = await settle({ p_checkout_id: 'cs_p2_old', p_event_id: 'evt_p2_3', p_amount_centavos: 1, p_currency: 'USD' });
    expect(replay.data).toMatchObject({ handled: true, duplicate: true });
    const again = await settle({ p_checkout_id: 'cs_p2_new', p_event_id: 'evt_p2_4', p_amount_centavos: 1, p_currency: 'USD' });
    expect(again.data).toMatchObject({ handled: true, already: true });
    const { data: events } = await svc.from('order_status_events').select('id').eq('order_id', orderId).eq('status', 'CONFIRMED');
    expect(events).toHaveLength(1);
  });

  it('only the service role can settle, read the webhook log or claim notifications', async () => {
    const anon = freshClient();
    expect((await anon.rpc('settle_checkout_payment', { p_checkout_id: 'cs_p2_new' })).error?.message).toMatch(/permission denied|not find the function/);
    expect((await customer.from('payment_webhook_events').select('event_id')).error?.message).toMatch(/permission denied/);
    expect((await customer.from('checkout_sessions').select('provider_checkout_id')).error?.message).toMatch(/permission denied/);
    expect((await customer.rpc('claim_notifications', { p_limit: 1 })).error?.message).toMatch(/permission denied|not find the function/);
  });

  // Dispatcher -----------------------------------------------------------------
  it('overlapping dispatcher runs never claim the same notification', async () => {
    const { data: a } = await svc.rpc('claim_notifications', { p_limit: 100, p_max_attempts: 5 });
    const { data: b } = await svc.rpc('claim_notifications', { p_limit: 100, p_max_attempts: 5 });
    const idsA = new Set((a as { id: string }[]).map((n) => n.id));
    for (const n of b as { id: string }[]) expect(idsA.has(n.id)).toBe(false);
    for (const n of a as { id: string; status: string; attempts: number }[]) {
      expect(n.status).toBe('SENDING');
      expect(n.attempts).toBeGreaterThanOrEqual(1);
    }
  });
});
