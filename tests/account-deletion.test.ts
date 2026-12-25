import { describe, it, expect, beforeAll } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdmin, freshClient, signUpCustomer, uniqueEmail } from './helpers';

/*
  Account deletion requests (migration 20261225000001). The request is the whole
  feature: who may ask, who may see it, and that only the functions can write.
    npm run test:backend
*/
describe('Account deletion requests', () => {
  let ana: SupabaseClient;
  let ben: SupabaseClient;
  let admin: SupabaseClient;
  let anaId: string;
  let requestId: string;

  beforeAll(async () => {
    admin = await createAdmin();
    ana = await signUpCustomer({ email: uniqueEmail('delana'), firstName: 'Ana', lastName: 'Reyes' });
    ben = await signUpCustomer({ email: uniqueEmail('delben'), firstName: 'Ben', lastName: 'Cruz' });
    anaId = (await ana.auth.getUser()).data.user!.id;
  });

  it('a signed-out visitor can neither ask nor look', async () => {
    const anon = freshClient();
    expect((await anon.rpc('request_account_deletion', { p_reason: 'x' })).error).not.toBeNull();
    const { data, error } = await anon.from('account_deletion_requests').select('*');
    expect(error !== null || (data ?? []).length === 0).toBe(true);
  });

  it('a person can ask, and asking twice keeps one request', async () => {
    const first = await ana.rpc('request_account_deletion', { p_reason: '  moving away  ' }).single();
    expect(first.error).toBeNull();
    const row = first.data as { id: string; user_id: string; status: string; reason: string };
    expect(row).toMatchObject({ user_id: anaId, status: 'pending', reason: 'moving away' });
    requestId = row.id;

    const again = await ana.rpc('request_account_deletion', { p_reason: null }).single();
    expect((again.data as { id: string }).id).toBe(requestId);
  });

  it('only the person and admins can see a request', async () => {
    expect((await ana.from('account_deletion_requests').select('id')).data).toHaveLength(1);
    expect((await ben.from('account_deletion_requests').select('id')).data).toEqual([]);
    const { data } = await admin.from('account_deletion_requests').select('id').eq('id', requestId);
    expect(data).toHaveLength(1);
  });

  it('the table cannot be written directly', async () => {
    expect((await ben.from('account_deletion_requests').insert({ user_id: anaId })).error).not.toBeNull();
    await ana.from('account_deletion_requests').update({ status: 'completed' }).eq('id', requestId);
    const { data } = await ana.from('account_deletion_requests').select('status').eq('id', requestId).single();
    expect(data?.status).toBe('pending');
  });

  it('a person can change their mind and ask again', async () => {
    expect((await ana.rpc('cancel_account_deletion')).error).toBeNull();
    expect((await ana.rpc('cancel_account_deletion')).error?.message).toMatch(/no deletion request/i);
    const again = await ana.rpc('request_account_deletion', { p_reason: null }).single();
    expect(again.error).toBeNull();
    requestId = (again.data as { id: string }).id;
  });

  it('only an admin can mark it completed, with a note, once', async () => {
    expect((await ben.rpc('admin_resolve_account_deletion', { p_request_id: requestId, p_note: 'x' })).error?.message).toMatch(/admin access/i);
    expect((await admin.rpc('admin_resolve_account_deletion', { p_request_id: requestId, p_note: '  ' })).error?.message).toMatch(/reason is required/i);
    expect((await admin.rpc('admin_resolve_account_deletion', { p_request_id: requestId, p_note: 'Details removed by hand.' })).error).toBeNull();
    expect((await admin.rpc('admin_resolve_account_deletion', { p_request_id: requestId, p_note: 'again' })).error?.message).toMatch(/no longer waiting/i);

    const { data } = await admin.from('account_deletion_requests').select('status, resolution_note').eq('id', requestId).single();
    expect(data).toMatchObject({ status: 'completed', resolution_note: 'Details removed by hand.' });
    // Completed means the person can no longer cancel it.
    expect((await ana.rpc('cancel_account_deletion')).error?.message).toMatch(/no deletion request/i);
  });

  it('completing a request is written to the admin audit log', async () => {
    const { data } = await admin.from('admin_audit_log').select('action, reason').eq('target_id', requestId);
    expect(data).toEqual([{ action: 'account_deletion:completed', reason: 'Details removed by hand.' }]);
  });
});
