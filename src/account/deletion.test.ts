import { beforeEach, describe, expect, it, vi } from 'vitest';

// The page falls back to email when the backend has no request table yet. That depends on telling
// "not deployed" apart from every other failure, which is what these tests pin down.
const state = vi.hoisted(() => ({ result: { data: null as unknown, error: null as null | { code?: string; message?: string } } }));

vi.mock('@/lib/api/client', () => {
  const chain: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'in', 'order']) chain[m] = () => chain;
  chain.maybeSingle = async () => state.result;
  chain.single = async () => state.result;
  chain.then = (resolve: (v: unknown) => unknown) => resolve(state.result);
  return { supabase: { from: () => chain, rpc: () => chain } };
});

import { DeletionUnavailableError, getMyDeletionRequest, requestAccountDeletion, cancelAccountDeletion } from './deletion';

describe('account deletion requests', () => {
  beforeEach(() => {
    state.result = { data: null, error: null };
  });

  it.each(['PGRST202', 'PGRST205', '42P01', '42883'])('treats %s as "not deployed yet"', async (code) => {
    state.result = { data: null, error: { code, message: 'not found' } };
    await expect(getMyDeletionRequest('u1')).rejects.toBeInstanceOf(DeletionUnavailableError);
    await expect(requestAccountDeletion('')).rejects.toBeInstanceOf(DeletionUnavailableError);
    await expect(cancelAccountDeletion()).rejects.toBeInstanceOf(DeletionUnavailableError);
  });

  it('passes any other failure on with the server message', async () => {
    state.result = { data: null, error: { code: 'P0001', message: 'You need to be signed in to do that.' } };
    const failure = await requestAccountDeletion('').catch((e: unknown) => e);
    expect(failure).not.toBeInstanceOf(DeletionUnavailableError);
    expect((failure as Error).message).toBe('You need to be signed in to do that.');
  });

  it('returns null when nothing is waiting, and the row when something is', async () => {
    expect(await getMyDeletionRequest('u1')).toBeNull();
    const row = { id: 'r1', user_id: 'u1', reason: null, status: 'pending', requested_at: '2026-12-25T00:00:00Z' };
    state.result = { data: row, error: null };
    expect(await getMyDeletionRequest('u1')).toEqual(row);
    expect(await requestAccountDeletion('  ')).toEqual(row);
  });
});
