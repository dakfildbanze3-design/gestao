import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/lib/supabase';
import { verifyAuthenticatedRequest } from '@/lib/serverAuth';
import { checkUserRateLimit } from '@/lib/geminiServer';
import { generateId } from '@/lib/utils';

export interface Feedback {
  id: string;
  user_id?: string;
  author_name: string;
  role?: string;
  comment: string;
  rating: number;
  avatar_url?: string;
  created_at: string;
}

const MAX_NAME_LENGTH = 100;
const MAX_ROLE_LENGTH = 80;
const MAX_COMMENT_LENGTH = 1000;
const MAX_AVATAR_URL_LENGTH = 500;

function stripControlChars(value: string, keepNewlines = false): string {
  return keepNewlines
    ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim()
    : value.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
}

function sanitizeAvatarUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_AVATAR_URL_LENGTH) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export async function GET() {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return NextResponse.json(
      { success: true, feedbacks: [], source: 'unconfigured' }
    );
  }

  try {
    let { data, error } = await supabase
      .from('feedbacks')
      .select('id, author_name, role, comment, rating, avatar_url, created_at')
      .eq('status', 'published')
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      const fallback = await supabase
        .from('feedbacks')
        .select('id, author_name, role, comment, rating, avatar_url, created_at')
        .order('created_at', { ascending: false })
        .limit(50);
      data = fallback.data;
      error = fallback.error;
    }

    if (error) {
      return NextResponse.json(
        { success: false, error: 'Erro ao carregar feedbacks.', feedbacks: [] },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, feedbacks: data || [], source: 'database' });
  } catch (e) {
    console.error('Supabase feedbacks query error:', e);
    return NextResponse.json(
      { success: false, error: 'Erro interno ao buscar feedbacks.', feedbacks: [] },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await verifyAuthenticatedRequest(req);
    if (!auth.user || !auth.supabase) {
      return NextResponse.json(
        { success: false, error: auth.error || 'Faça login para enviar um feedback.' },
        { status: auth.status || 401 }
      );
    }

    const rateCheck = checkUserRateLimit(auth.user.id, 'feedback', 10, 10 * 60 * 1000);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { success: false, error: `Muitos envios em sequência. Aguarde ${rateCheck.retryAfterSec}s.` },
        { status: 429, headers: { 'Retry-After': String(rateCheck.retryAfterSec) } }
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json(
        { success: false, error: 'Corpo JSON inválido.' },
        { status: 400 }
      );
    }

    if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
      return NextResponse.json(
        { success: false, error: 'Formato de dados inválido.' },
        { status: 400 }
      );
    }

    const body = rawBody as Record<string, unknown>;
    const authorName = typeof body.author_name === 'string' ? stripControlChars(body.author_name) : '';
    const comment = typeof body.comment === 'string' ? stripControlChars(body.comment, true) : '';
    const role = typeof body.role === 'string' && stripControlChars(body.role)
      ? stripControlChars(body.role)
      : 'Comerciante';
    const rawRating = Number(body.rating ?? 5);
    const avatarUrl = sanitizeAvatarUrl(body.avatar_url);

    if (!authorName || !comment) {
      return NextResponse.json(
        { success: false, error: 'Nome e comentário são obrigatórios.' },
        { status: 400 }
      );
    }

    if (authorName.length > MAX_NAME_LENGTH || role.length > MAX_ROLE_LENGTH || comment.length > MAX_COMMENT_LENGTH) {
      return NextResponse.json(
        { success: false, error: 'Um ou mais campos excedem o tamanho máximo permitido.' },
        { status: 400 }
      );
    }

    const rating = Number.isFinite(rawRating) ? Math.min(5, Math.max(1, Math.round(rawRating))) : 5;

    const newFeedback: Feedback = {
      id: generateId('fb'),
      user_id: auth.user.id,
      author_name: authorName,
      role,
      comment,
      rating,
      avatar_url: avatarUrl,
      created_at: new Date().toISOString(),
    };

    const { error } = await auth.supabase.from('feedbacks').insert([newFeedback]);
    if (error) {
      console.error('Supabase feedback insert error:', error);
      return NextResponse.json(
        { success: false, error: 'Não foi possível salvar o feedback.' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        feedback: {
          id: newFeedback.id,
          author_name: newFeedback.author_name,
          role: newFeedback.role,
          comment: newFeedback.comment,
          rating: newFeedback.rating,
          avatar_url: newFeedback.avatar_url,
          created_at: newFeedback.created_at,
        },
        source: 'database',
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    console.error('Unexpected feedback API error:', err);
    return NextResponse.json({ success: false, error: 'Erro ao processar feedback.' }, { status: 500 });
  }
}
