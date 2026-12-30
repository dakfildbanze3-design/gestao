import { NextResponse } from 'next/server';
import { getSupabaseClient } from '@/lib/supabase';
import { getSupabaseAdminClient } from '@/lib/supabaseAdmin';

export async function GET() {
  const client = getSupabaseAdminClient() || getSupabaseClient();
  if (!client) {
    return NextResponse.json({ success: true, announcements: [] });
  }

  try {
    const nowIso = new Date().toISOString();
    const { data, error } = await client
      .from('system_announcements')
      .select('id, title, message, severity, is_active, expires_at, created_at')
      .eq('is_active', true)
      .or(`expires_at.is.null,expires_at.gt.${nowIso}`)
      .order('created_at', { ascending: false })
      .limit(3);

    if (error) {
      // Gracefully return empty if migration hasn't been applied yet
      return NextResponse.json({ success: true, announcements: [] });
    }

    const announcements = (data || []).map((row) => ({
      id: String(row.id),
      title: String(row.title || ''),
      message: String(row.message || ''),
      severity: row.severity === 'warning' || row.severity === 'success' ? row.severity : 'info',
      isActive: Boolean(row.is_active),
      expiresAt: row.expires_at ? String(row.expires_at) : null,
      createdAt: String(row.created_at),
    }));

    return NextResponse.json({ success: true, announcements });
  } catch {
    return NextResponse.json({ success: true, announcements: [] });
  }
}
