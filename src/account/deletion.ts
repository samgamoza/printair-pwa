import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/api/client';

/**
 * Asking for an account to be deleted (supabase/migrations/20261225000001_account_deletion_requests.sql).
 *
 * This lives outside src/lib because that folder is shared with the website and frozen. For the
 * same reason the generated database types do not know this table yet, so the calls go through an
 * untyped view of the one Supabase client.
 */
const db = supabase as unknown as SupabaseClient;

export type DeletionRequest = {
  id: string;
  user_id: string;
  reason: string | null;
  status: 'pending' | 'cancelled' | 'completed';
  requested_at: string;
};

export type DeletionRequestForAdmin = DeletionRequest & {
  person: { full_name: string; email: string; role: string } | null;
};

/** Thrown when the backend has not been given the migration yet, so the page can offer email instead. */
export class DeletionUnavailableError extends Error {}

/** PostgREST's ways of saying "that function or table does not exist here". */
function notDeployed(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return ['PGRST202', 'PGRST205', '42P01', '42883'].includes(error.code ?? '');
}

function fail(error: { code?: string; message?: string }, fallback: string): never {
  if (notDeployed(error)) throw new DeletionUnavailableError(fallback);
  throw new Error(error.message || fallback);
}

/** The signed-in person's open request, or null when there is none. */
export async function getMyDeletionRequest(userId: string): Promise<DeletionRequest | null> {
  const { data, error } = await db
    .from('account_deletion_requests')
    .select('id, user_id, reason, status, requested_at')
    .eq('user_id', userId)
    .eq('status', 'pending')
    .maybeSingle();
  if (error) fail(error, 'Could not check your account.');
  return (data as DeletionRequest | null) ?? null;
}

export async function requestAccountDeletion(reason: string): Promise<DeletionRequest> {
  const { data, error } = await db.rpc('request_account_deletion', { p_reason: reason.trim() || null }).single();
  if (error) fail(error, 'Could not send your request.');
  return data as DeletionRequest;
}

export async function cancelAccountDeletion(): Promise<void> {
  const { error } = await db.rpc('cancel_account_deletion');
  if (error) fail(error, 'Could not cancel your request.');
}

/** Admin: every request still waiting, oldest first, with who asked. */
export async function listDeletionRequests(): Promise<DeletionRequestForAdmin[]> {
  const { data, error } = await db
    .from('account_deletion_requests')
    .select('id, user_id, reason, status, requested_at')
    .eq('status', 'pending')
    .order('requested_at', { ascending: true });
  if (error) fail(error, 'Could not load deletion requests.');
  const requests = (data ?? []) as DeletionRequest[];
  if (requests.length === 0) return [];

  const { data: people, error: peopleError } = await db
    .from('profiles')
    .select('id, full_name, email, role')
    .in('id', requests.map((r) => r.user_id));
  if (peopleError) fail(peopleError, 'Could not load deletion requests.');
  const byId = new Map((people ?? []).map((p) => [p.id as string, p as { full_name: string; email: string; role: string }]));
  return requests.map((r) => ({ ...r, person: byId.get(r.user_id) ?? null }));
}

export async function resolveDeletionRequest(requestId: string, note: string): Promise<void> {
  const { error } = await db.rpc('admin_resolve_account_deletion', { p_request_id: requestId, p_note: note });
  if (error) fail(error, 'Could not update this request.');
}
