import { createClient } from '@supabase/supabase-js';
import { checkHealth } from '@/lib/health';

export const dynamic = 'force-dynamic';   // never saved: every visit really asks the database

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const { status, body } = url && key
    ? await checkHealth(createClient(url, key, { auth: { persistSession: false } }))
    : { status: 503, body: { ok: false, database: false, at: new Date().toISOString() } };
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}
