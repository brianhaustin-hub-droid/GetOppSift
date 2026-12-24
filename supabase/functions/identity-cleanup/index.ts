import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const aBytes = enc.encode(a);
  const bBytes = enc.encode(b);
  if (aBytes.length !== bBytes.length) return false;
  let diff = 0;
  for (let i = 0; i < aBytes.length; i += 1) diff |= aBytes[i] ^ bBytes[i];
  return diff === 0;
}

Deno.serve(async (req) => {
  // Fail closed: the cleanup endpoint stays unavailable until the secret is configured.
  const secret = (Deno.env.get('IDENTITY_CLEANUP_SECRET') || '').trim();
  if (!secret) {
    return new Response(JSON.stringify({ ok: false, error: 'cleanup_secret_not_configured' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  const provided = req.headers.get('x-identity-cleanup-secret') || '';
  if (!timingSafeEqual(provided, secret)) {
    return new Response(JSON.stringify({ ok: false, error: 'unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const url = Deno.env.get('SUPABASE_URL');
  const serviceRole = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceRole) {
    return new Response(JSON.stringify({ ok: false, error: 'supabase_not_configured' }), { status: 503, headers: { 'Content-Type': 'application/json' } });
  }

  const admin = createClient(url, serviceRole, { auth: { persistSession: false, autoRefreshToken: false } });
  const now = new Date().toISOString();
  const { data: rows, error: loadError } = await admin
    .from('identity_evidence_records')
    .select('id,bucket,object_path')
    .eq('deletion_status', 'active')
    .lt('expires_at', now);

  if (loadError) {
    return new Response(JSON.stringify({ ok: false, error: loadError.message }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }

  let deletedObjects = 0;
  let failedRecords = 0;
  const deletableIds: string[] = [];
  for (const row of rows || []) {
    const { error: removeError } = await admin.storage.from(String(row.bucket)).remove([String(row.object_path)]);
    if (removeError) {
      failedRecords += 1;
      continue;
    }
    deletedObjects += 1;
    deletableIds.push(String(row.id));
  }

  let deletedRecords = 0;
  if (deletableIds.length > 0) {
    const { data: deleted, error: deleteError } = await admin
      .from('identity_evidence_records')
      .delete()
      .in('id', deletableIds)
      .select('id');
    if (deleteError) {
      return new Response(JSON.stringify({ ok: false, error: deleteError.message, deletedObjects, failedRecords }), { status: 500, headers: { 'Content-Type': 'application/json' } });
    }
    deletedRecords = (deleted || []).length;
  }

  return new Response(JSON.stringify({ ok: true, deletedRecords, deletedObjects, failedRecords, timestamp: now }), { headers: { 'Content-Type': 'application/json' } });
});
