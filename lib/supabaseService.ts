import { getSupabaseClient, isSupabaseConfigured } from './supabase';
import { Product, Transaction, Debt, MyDebt, AiReportRecord } from '@/types/business';
import { ChatSession, ChatMessage, LongTermMemory } from './memoryService';
import { AuthChangeEvent, Session, User } from '@supabase/supabase-js';
import {
  chunkArray,
  fetchAllRangePages,
  type PaginatedResult,
} from './paginationHelpers';
import { isEmailAccountUnconfirmed } from './initHelpers';

export interface UserProfile {
  id: string;
  full_name?: string | null;
  business_name?: string | null;
  avatar_url?: string | null;
  email?: string | null;
  role?: 'owner' | 'admin' | string | null;
  status?: 'active' | 'suspended' | string | null;
  suspended_reason?: string | null;
  suspended_at?: string | null;
  plan?: 'free' | 'pro' | string | null;
  plan_expires_at?: string | null;
  updated_at?: string | null;
}

interface ProductRow {
  id: string;
  sku: string;
  name: string;
  category: string;
  quantity: number | string;
  min_quantity: number | string;
  purchase_price: number | string;
  sale_price: number | string;
  unit: string;
  description?: string | null;
  payment_method?: string | null;
}

interface TransactionRow {
  id: string;
  date: string;
  type: Transaction['type'];
  category: string;
  description: string;
  amount: number | string;
  payment_method: string;
  product_id?: string | null;
  quantity?: number | string | null;
}

interface DebtRow {
  id: string;
  client_name: string;
  phone?: string;
  amount: number | string;
  description: string;
  date: string;
  status: Debt['status'];
  due_date?: string;
}

interface MyDebtRow {
  id: string;
  creditor_name: string;
  phone?: string;
  amount: number | string;
  description: string;
  date: string;
  status: MyDebt['status'];
  due_date?: string;
}

interface AiMessageRow {
  id: string;
  role: string;
  content: string;
  created_at?: string | null;
}

interface ChatSessionRow {
  id: string;
  user_id?: string;
  title: string;
  date: string;
  updated_at: number | string;
  messages?: ChatMessage[] | null;
  summary?: string;
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'string' && err) return err;
  return fallback;
}

let currentSessionCache: Session | null = null;
let currentUserCache: User | null = null;
let currentUserIdCache: string | null = null;
let pendingSessionPromise: Promise<Session | null> | null = null;
let isExplicitSignOut = false;
let isCompletingSignupVerification = false;

const PENDING_SIGNUP_AVATAR_PREFIX = 'pending_signup_avatar:';

function savePendingSignupAvatar(email: string, dataUrl: string) {
  if (typeof window === 'undefined' || !email || !dataUrl.startsWith('data:image/')) return;
  try {
    localStorage.setItem(`${PENDING_SIGNUP_AVATAR_PREFIX}${email.trim().toLowerCase()}`, dataUrl);
  } catch {
    // Ignore storage quota errors for optional avatar
  }
}

function consumePendingSignupAvatar(email?: string | null): string | null {
  if (typeof window === 'undefined' || !email) return null;
  const key = `${PENDING_SIGNUP_AVATAR_PREFIX}${email.trim().toLowerCase()}`;
  try {
    const val = localStorage.getItem(key);
    if (val) localStorage.removeItem(key);
    return val;
  } catch {
    return null;
  }
}

function getEmailConfirmRedirectUrl(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  return `${window.location.origin}/entrar?confirmed=1`;
}

export function isUserEmailConfirmationPending(user: User | null | undefined): boolean {
  if (!user) return false;
  return isEmailAccountUnconfirmed({
    provider: user.app_metadata?.provider ?? null,
    identityProviders: Array.isArray(user.identities)
      ? user.identities.map((id) => id.provider)
      : undefined,
    appPendingFlag: user.user_metadata?.app_email_verification_pending === true,
    emailConfirmedAt: user.email_confirmed_at ?? null,
    confirmedAt: (user as { confirmed_at?: string | null }).confirmed_at ?? null,
  });
}

async function uploadAvatarAndUpdateProfile(
  supabase: NonNullable<ReturnType<typeof getSupabaseClient>>,
  user: User,
  rawAvatar: string,
  fullName?: string,
  businessName?: string
) {
  let resolvedAvatarUrl = rawAvatar.startsWith('data:image/') ? '' : rawAvatar;
  if (rawAvatar.startsWith('data:image/')) {
    try {
      const response = await fetch(rawAvatar);
      const blob = await response.blob();
      const ext = blob.type.includes('png') ? 'png' : blob.type.includes('webp') ? 'webp' : 'jpg';
      const filePath = `${user.id}/avatar-${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, blob, { upsert: true, contentType: blob.type || 'image/jpeg' });
      if (!uploadError) {
        const { data: publicData } = supabase.storage.from('avatars').getPublicUrl(filePath);
        if (publicData?.publicUrl) {
          resolvedAvatarUrl = publicData.publicUrl;
          await supabase.auth.updateUser({ data: { avatar_url: resolvedAvatarUrl } });
        }
      }
    } catch (uploadErr) {
      console.warn('[AUTH] Falha ao enviar avatar para Storage:', uploadErr);
    }
  }

  const effectiveFullName =
    fullName ??
    (typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '') ??
    '';
  const effectiveBusinessName =
    businessName ??
    (typeof user.user_metadata?.business_name === 'string' ? user.user_metadata.business_name.trim() : '');

  try {
    await supabase.from('profiles').upsert({
      id: user.id,
      full_name: effectiveFullName,
      business_name: effectiveBusinessName || 'Meu Negócio',
      avatar_url: resolvedAvatarUrl || undefined,
      email: user.email,
      updated_at: new Date().toISOString(),
    });
  } catch (profileErr) {
    console.warn('Profiles table upsert error:', profileErr);
  }

  if (effectiveBusinessName) {
    try {
      const { error: settingsErr } = await supabase.from('settings').upsert(
        {
          user_id: user.id,
          store_name: effectiveBusinessName,
          currency: 'MT (Meticais)',
          tax_rate: 0,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );
      if (settingsErr) {
        console.warn('[AUTH] Erro ao salvar nome da loja inicial:', settingsErr.message);
      }
    } catch (settingsErr) {
      console.warn('[AUTH] Erro ao salvar nome da loja inicial:', settingsErr);
    }
  }
}

function isSessionFresh(session: Session | null): session is Session {
  if (!session?.access_token || !session.user) return false;
  if (typeof session.expires_at === 'number') {
    return session.expires_at * 1000 > Date.now() + 5000;
  }
  return true;
}

async function getAuthenticatedUserId(): Promise<string | null> {
  const supabase = getSupabaseClient();

  if (!supabase) {
    return null;
  }

  if (currentUserIdCache && isSessionFresh(currentSessionCache)) {
    return currentUserIdCache;
  }

  if (pendingSessionPromise) {
    const session = await pendingSessionPromise;
    return isSessionFresh(session) ? session.user.id : null;
  }

  try {
    pendingSessionPromise = (async () => {
      const { data, error } = await supabase.auth.getSession();

      if (error) {
        console.warn('[AUTH] Erro na verificação da sessão (429 ou rede):', error.message || error);
        return isSessionFresh(currentSessionCache) ? currentSessionCache : null;
      }

      if (data.session?.user && !isUserEmailConfirmationPending(data.session.user)) {
        currentSessionCache = data.session;
        currentUserCache = data.session.user;
        currentUserIdCache = data.session.user.id;
      } else {
        currentSessionCache = null;
        currentUserCache = null;
        currentUserIdCache = null;
      }
      return currentSessionCache;
    })();

    const session = await pendingSessionPromise;
    return isSessionFresh(session) ? session.user.id : null;
  } catch (error) {
    console.warn('[AUTH] Exceção ao verificar autenticação:', error);
    return isSessionFresh(currentSessionCache) ? currentSessionCache.user.id : null;
  } finally {
    pendingSessionPromise = null;
  }
}

export const supabaseService = {
  isReady(): boolean {
    return isSupabaseConfigured();
  },

  isUserEmailConfirmationPending,

  async getAccessToken(): Promise<string | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) {
        return isSessionFresh(currentSessionCache) ? currentSessionCache.access_token : null;
      }
      if (data.session && !isUserEmailConfirmationPending(data.session.user)) {
        currentSessionCache = data.session;
        currentUserCache = data.session.user;
        currentUserIdCache = data.session.user.id;
        return data.session.access_token ?? null;
      }
      currentSessionCache = null;
      currentUserCache = null;
      currentUserIdCache = null;
      return null;
    } catch {
      return isSessionFresh(currentSessionCache) ? currentSessionCache.access_token : null;
    }
  },

  async completePendingSignupAssets(user?: User | null): Promise<void> {
    const supabase = getSupabaseClient();
    if (!supabase || !user?.email) return;
    const pendingAvatar = consumePendingSignupAvatar(user.email);
    if (pendingAvatar) {
      await uploadAvatarAndUpdateProfile(supabase, user, pendingAvatar);
    }
  },

  async completeEmailLinkConfirmation(user?: User | null): Promise<User | null> {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return user ?? null;

    let resolvedUser: User = user;
    if (user.user_metadata?.app_email_verification_pending === true) {
      const { data } = await supabase.auth.updateUser({
        data: { app_email_verification_pending: false },
      });
      if (data?.user) {
        resolvedUser = data.user;
      }
    }

    const { data: sessionData } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
    if (sessionData?.session && !isUserEmailConfirmationPending(resolvedUser)) {
      isExplicitSignOut = false;
      currentSessionCache = sessionData.session;
      currentUserCache = resolvedUser;
      currentUserIdCache = resolvedUser.id;
    }

    await this.completePendingSignupAssets(resolvedUser);
    return resolvedUser;
  },

  // AUTHENTICATION
  async signUpWithPassword(
    email: string,
    password: string,
    metadata?: { full_name?: string; avatar_url?: string; business_name?: string }
  ): Promise<{
    success: boolean;
    message: string;
    needsEmailConfirmation?: boolean;
    confirmationMethod?: 'signup' | 'otp';
  }> {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return { success: false, message: 'Supabase não configurado. Por favor, configure o Supabase para utilizar autenticação real.' };
    }

    isCompletingSignupVerification = true;
    try {
      const rawAvatar = metadata?.avatar_url || '';
      const isDataUrl = rawAvatar.startsWith('data:image/');
      const initialAvatarUrl = isDataUrl ? '' : rawAvatar;
      const businessName = metadata?.business_name?.trim() || '';
      const normalizedEmail = email.trim();

      if (typeof window !== 'undefined' && businessName) {
        try {
          localStorage.setItem('business_store_name', businessName);
        } catch {
          // ignore
        }
      }

      const { data, error } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        options: {
          emailRedirectTo: getEmailConfirmRedirectUrl(),
          data: {
            full_name: metadata?.full_name || '',
            name: metadata?.full_name || '',
            business_name: businessName || undefined,
            avatar_url: initialAvatarUrl,
          },
        },
      });
      if (error) return { success: false, message: error.message };

      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        return {
          success: false,
          message: 'Já existe uma conta cadastrada com este e-mail. Use a aba "Entrar" ou recupere a sua palavra-passe.',
        };
      }

      if (data.user) {
        const activeSession = data.session ?? null;
        const emailAlreadyConfirmedByServer = Boolean(
          data.user.email_confirmed_at || (data.user as { confirmed_at?: string | null }).confirmed_at
        );

        // Case 1: Supabase "Confirm email" is ON (no session returned, or user not yet confirmed)
        if (!activeSession || !emailAlreadyConfirmedByServer) {
          if (isDataUrl) {
            savePendingSignupAvatar(normalizedEmail, rawAvatar);
          }
          if (activeSession) {
            isExplicitSignOut = true;
            currentSessionCache = null;
            currentUserCache = null;
            currentUserIdCache = null;
            await supabase.auth.signOut().catch(() => null);
          }
          return {
            success: true,
            needsEmailConfirmation: true,
            confirmationMethod: 'signup',
            message:
              'Conta criada! Enviámos um e-mail de confirmação para a sua caixa de entrada. Confirme o seu e-mail antes de entrar.',
          };
        }

        // Case 2: Supabase returned a confirmed session directly on signUp (Confirm email disabled in project settings).
        // Still enforce real email verification via Supabase OTP/Magic Link before granting workspace access.
        await uploadAvatarAndUpdateProfile(
          supabase,
          data.user,
          rawAvatar,
          metadata?.full_name || '',
          businessName
        );

        await supabase.auth.updateUser({
          data: { app_email_verification_pending: true },
        });

        isExplicitSignOut = true;
        currentSessionCache = null;
        currentUserCache = null;
        currentUserIdCache = null;
        await supabase.auth.signOut().catch(() => null);

        const { error: otpError } = await supabase.auth.signInWithOtp({
          email: normalizedEmail,
          options: {
            shouldCreateUser: false,
            emailRedirectTo: getEmailConfirmRedirectUrl(),
          },
        });

        if (otpError) {
          return {
            success: true,
            needsEmailConfirmation: true,
            confirmationMethod: 'otp',
            message:
              'Conta criada, mas não foi possível enviar o e-mail de confirmação automaticamente. Clique em "Reenviar e-mail" abaixo.',
          };
        }

        return {
          success: true,
          needsEmailConfirmation: true,
          confirmationMethod: 'otp',
          message:
            'Conta criada! Enviámos um link e código de confirmação para o seu e-mail. Confirme antes de entrar no painel.',
        };
      }

      return {
        success: true,
        needsEmailConfirmation: true,
        confirmationMethod: 'signup',
        message: 'Conta criada! Confirme o seu e-mail para continuar.',
      };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'Erro ao criar conta.') };
    } finally {
      isCompletingSignupVerification = false;
    }
  },

  async resendSignupConfirmation(
    email: string,
    method: 'signup' | 'otp' = 'signup'
  ): Promise<{ success: boolean; message: string }> {
    const supabase = getSupabaseClient();
    if (!supabase) return { success: false, message: 'Supabase não configurado.' };
    const normalizedEmail = email.trim();
    if (!normalizedEmail) return { success: false, message: 'Informe um e-mail válido.' };

    try {
      if (method === 'otp') {
        const { error } = await supabase.auth.signInWithOtp({
          email: normalizedEmail,
          options: {
            shouldCreateUser: false,
            emailRedirectTo: getEmailConfirmRedirectUrl(),
          },
        });
        if (error) return { success: false, message: error.message };
      } else {
        const { error } = await supabase.auth.resend({
          type: 'signup',
          email: normalizedEmail,
          options: {
            emailRedirectTo: getEmailConfirmRedirectUrl(),
          },
        });
        if (error) return { success: false, message: error.message };
      }
      return {
        success: true,
        message: 'Novo e-mail de confirmação enviado! Verifique a sua caixa de entrada e a pasta de spam.',
      };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'Erro ao reenviar confirmação.') };
    }
  },

  async verifyEmailConfirmationCode(
    email: string,
    token: string,
    method: 'signup' | 'otp' = 'signup'
  ): Promise<{ success: boolean; message: string }> {
    const supabase = getSupabaseClient();
    if (!supabase) return { success: false, message: 'Supabase não configurado.' };
    const normalizedEmail = email.trim();
    const cleanToken = token.trim();
    if (!normalizedEmail || !cleanToken) {
      return { success: false, message: 'Informe o e-mail e o código recebido.' };
    }

    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email: normalizedEmail,
        token: cleanToken,
        type: method === 'otp' ? 'email' : 'signup',
      });

      if (error) return { success: false, message: error.message };

      if (data.session?.user) {
        if (data.session.user.user_metadata?.app_email_verification_pending === true) {
          await supabase.auth.updateUser({
            data: { app_email_verification_pending: false },
          });
        }
        isExplicitSignOut = false;
        currentSessionCache = data.session;
        currentUserCache = data.session.user;
        currentUserIdCache = data.session.user.id;
        await this.completePendingSignupAssets(data.session.user);
        return { success: true, message: 'E-mail confirmado com sucesso! A entrar no painel...' };
      }

      return { success: true, message: 'E-mail confirmado! Já pode entrar com a sua palavra-passe.' };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'Código inválido ou expirado.') };
    }
  },

  async sendPasswordResetEmail(email: string): Promise<{ success: boolean; message: string }> {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return { success: false, message: 'Supabase não configurado.' };
    }
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: typeof window !== 'undefined' ? `${window.location.origin}/entrar?recovery=1` : undefined,
      });
      if (error) return { success: false, message: error.message };
      return {
        success: true,
        message: 'Se existir uma conta com este e-mail, enviámos um link para redefinir a sua palavra-passe.',
      };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'Erro ao enviar e-mail de recuperação.') };
    }
  },

  async updateUserPassword(newPassword: string): Promise<{ success: boolean; message: string }> {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return { success: false, message: 'Supabase não configurado.' };
    }
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) return { success: false, message: error.message };
      return { success: true, message: 'Palavra-passe atualizada com sucesso! Já pode continuar no sistema.' };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'Erro ao atualizar palavra-passe.') };
    }
  },

  async signInWithPassword(
    email: string,
    password: string
  ): Promise<{
    success: boolean;
    message: string;
    needsEmailConfirmation?: boolean;
    confirmationMethod?: 'signup' | 'otp';
  }> {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return { success: false, message: 'Supabase não configurado. Por favor, configure o Supabase para utilizar autenticação real.' };
    }
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) {
        if (/email not confirmed/i.test(error.message)) {
          return {
            success: false,
            needsEmailConfirmation: true,
            confirmationMethod: 'signup',
            message: 'O seu e-mail ainda não foi confirmado. Verifique a sua caixa de entrada ou reenvie a confirmação.',
          };
        }
        return { success: false, message: error.message };
      }

      if (data.session?.user && isUserEmailConfirmationPending(data.session.user)) {
        const method: 'signup' | 'otp' =
          data.session.user.user_metadata?.app_email_verification_pending === true ? 'otp' : 'signup';
        isExplicitSignOut = true;
        currentSessionCache = null;
        currentUserCache = null;
        currentUserIdCache = null;
        await supabase.auth.signOut().catch(() => null);
        return {
          success: false,
          needsEmailConfirmation: true,
          confirmationMethod: method,
          message: 'Confirme o seu e-mail antes de entrar no painel.',
        };
      }

      if (data.session?.user) {
        isExplicitSignOut = false;
        currentSessionCache = data.session;
        currentUserCache = data.session.user;
        currentUserIdCache = data.session.user.id;
        await this.completePendingSignupAssets(data.session.user);
      }
      return { success: true, message: 'Login efetuado com sucesso!' };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'Erro ao fazer login.') };
    }
  },

  async signInWithEmail(email: string): Promise<{ success: boolean; message: string }> {
    const supabase = getSupabaseClient();
    if (!supabase) return { success: false, message: 'Supabase não configurado.' };
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: typeof window !== 'undefined' ? `${window.location.origin}/painel` : undefined,
        },
      });
      if (error) return { success: false, message: error.message };
      return { success: true, message: 'Link de acesso enviado para o seu e-mail!' };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'Erro ao enviar link de acesso.') };
    }
  },

  async signInWithGoogle(): Promise<{ success: boolean; message: string }> {
    const supabase = getSupabaseClient();
    if (!supabase) return { success: false, message: 'Supabase não configurado.' };
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: typeof window !== 'undefined' ? `${window.location.origin}/painel` : undefined,
        },
      });
      if (error) return { success: false, message: error.message };
      return { success: true, message: 'Redirecionando para o Google...' };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'Erro ao autenticar com Google.') };
    }
  },

  async signOut(): Promise<boolean> {
    isExplicitSignOut = true;
    currentSessionCache = null;
    currentUserCache = null;
    currentUserIdCache = null;
    if (typeof window !== 'undefined') {
      localStorage.removeItem('local_user_session');
    }
    const supabase = getSupabaseClient();
    if (!supabase) return true;
    try {
      const { error } = await supabase.auth.signOut();
      return !error;
    } catch {
      return false;
    }
  },

  async getCurrentUser(): Promise<User | null> {
    const supabase = getSupabaseClient();

    if (!supabase) {
      return null;
    }

    if (currentUserCache && !isUserEmailConfirmationPending(currentUserCache)) {
      return currentUserCache;
    }

    const userId = await getAuthenticatedUserId();
    if (userId) {
      return currentUserCache;
    }

    return null;
  },

  onAuthStateChange(callback: (event: AuthChangeEvent, session: Session | null) => void) {
    const supabase = getSupabaseClient();
    if (!supabase) {
      queueMicrotask(() => callback('INITIAL_SESSION', null));
      return { unsubscribe: () => {} };
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (isCompletingSignupVerification) {
        return;
      }

      if (session?.user) {
        if (!isUserEmailConfirmationPending(session.user)) {
          isExplicitSignOut = false;
          currentSessionCache = session;
          currentUserCache = session.user;
          currentUserIdCache = session.user.id;
        } else {
          currentSessionCache = null;
          currentUserCache = null;
          currentUserIdCache = null;
        }
        callback(event, session);
      } else if (event === 'SIGNED_OUT' || !session) {
        if (isExplicitSignOut || event === 'SIGNED_OUT' || !isSessionFresh(currentSessionCache)) {
          currentSessionCache = null;
          currentUserCache = null;
          currentUserIdCache = null;
          isExplicitSignOut = false;
          callback('SIGNED_OUT', null);
        } else {
          console.warn('[AUTH] Sessão nula temporária/429 ignorada para evitar logout automático:', event);
          callback('TOKEN_REFRESHED', currentSessionCache);
        }
      } else {
        callback(event, session);
      }
    });

    return subscription;
  },

  // Test connection
  async testConnection(): Promise<{ success: boolean; message: string }> {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return { success: false, message: 'URL ou Anon Key do Supabase não configurados.' };
    }
    try {
      const { error } = await supabase.from('products').select('id').limit(1);
      if (error) {
        if (error.code === '42P01') {
          return {
            success: false,
            message: 'Conectado ao Supabase, mas as tabelas ainda não foram criadas. Execute o script schema.sql no SQL Editor!',
          };
        }
        return { success: false, message: `Erro ao conectar: ${error.message}` };
      }
      return { success: true, message: 'Conexão com o banco de dados Supabase realizada com sucesso!' };
    } catch (err: unknown) {
      return { success: false, message: `Falha na conexão: ${getErrorMessage(err, String(err))}` };
    }
  },

  // PRODUCTS
  async fetchProductsPage(
    page = 1,
    pageSize = 200
  ): Promise<PaginatedResult<Product> | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    const userId = await getAuthenticatedUserId();
    if (!userId) return { items: [], total: 0, page: 1, pageSize, hasMore: false };

    const safePage = Math.max(1, Math.floor(page));
    const safeSize = Math.min(1000, Math.max(1, Math.floor(pageSize)));
    const from = (safePage - 1) * safeSize;
    const to = from + safeSize - 1;

    try {
      const { data, error, count } = await supabase
        .from('products')
        .select('*', { count: 'exact' })
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to);

      if (error || !data) return null;
      const items = (data as ProductRow[]).map((p) => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        category: p.category,
        quantity: Number(p.quantity),
        minQuantity: Number(p.min_quantity),
        purchasePrice: Number(p.purchase_price),
        salePrice: Number(p.sale_price),
        unit: p.unit,
        description: p.description || '',
        paymentMethod: p.payment_method || '',
      }));
      const total = count ?? from + items.length;
      return {
        items,
        total,
        page: safePage,
        pageSize: safeSize,
        hasMore: from + items.length < total,
      };
    } catch {
      return null;
    }
  },

  async fetchProducts(knownUserId?: string): Promise<Product[] | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    const userId = knownUserId || (await getAuthenticatedUserId());
    if (!userId) return []; // Not logged in -> no records

    try {
      const { data, error } = await fetchAllRangePages<ProductRow>((from, to) =>
        supabase
          .from('products')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to)
      );
      if (error) return null;
      return data.map((p) => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        category: p.category,
        quantity: Number(p.quantity),
        minQuantity: Number(p.min_quantity),
        purchasePrice: Number(p.purchase_price),
        salePrice: Number(p.sale_price),
        unit: p.unit,
        description: p.description || '',
        paymentMethod: p.payment_method || '',
      }));
    } catch {
      return null;
    }
  },

  async upsertProduct(product: Product): Promise<boolean> {
    const supabase = getSupabaseClient();
    if (!supabase) {
      console.warn('[SUPABASE] Cliente Supabase não inicializado ao atualizar produto:', product.name);
      return false;
    }
    const userId = await getAuthenticatedUserId();
    if (!userId) {
      console.warn('[SUPABASE] Usuário não autenticado para escrita de produto:', product.name);
      return false; // Prevent saving if not logged in
    }

    try {
      const { error } = await supabase.from('products').upsert({
        id: product.id,
        user_id: userId,
        sku: product.sku,
        name: product.name,
        category: product.category || 'Geral',
        quantity: Number(product.quantity) || 0,
        min_quantity: Number(product.minQuantity) || 5,
        purchase_price: Number(product.purchasePrice) || 0,
        sale_price: Number(product.salePrice) || 0,
        unit: product.unit || 'un',
        description: product.description || null,
        payment_method: product.paymentMethod || null,
        updated_at: new Date().toISOString(),
      });
      if (error) {
        console.error('[SUPABASE] Erro ao salvar produto no Supabase:', error.message, error.details);
        return false;
      }
      return true;
    } catch (err) {
      console.error('[SUPABASE] Exceção ao atualizar produto:', err);
      return false;
    }
  },

  async deleteProduct(id: string): Promise<boolean> {
    const supabase = getSupabaseClient();
    if (!supabase) return false;
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;

    try {
      const { error } = await supabase.from('products').delete().eq('id', id).eq('user_id', userId);
      return !error;
    } catch {
      return false;
    }
  },

  // TRANSACTIONS
  async fetchTransactionsPage(
    page = 1,
    pageSize = 200
  ): Promise<PaginatedResult<Transaction> | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    const userId = await getAuthenticatedUserId();
    if (!userId) return { items: [], total: 0, page: 1, pageSize, hasMore: false };

    const safePage = Math.max(1, Math.floor(page));
    const safeSize = Math.min(1000, Math.max(1, Math.floor(pageSize)));
    const from = (safePage - 1) * safeSize;
    const to = from + safeSize - 1;

    try {
      const { data, error, count } = await supabase
        .from('transactions')
        .select('*', { count: 'exact' })
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to);

      if (error || !data) return null;
      const items = (data as TransactionRow[]).map((t) => ({
        id: t.id,
        date: t.date,
        type: t.type,
        category: t.category,
        description: t.description,
        amount: Number(t.amount),
        paymentMethod: t.payment_method,
        productId: t.product_id || undefined,
        quantity: t.quantity ? Number(t.quantity) : undefined,
      }));
      const total = count ?? from + items.length;
      return {
        items,
        total,
        page: safePage,
        pageSize: safeSize,
        hasMore: from + items.length < total,
      };
    } catch {
      return null;
    }
  },

  async fetchTransactions(knownUserId?: string): Promise<Transaction[] | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    const userId = knownUserId || (await getAuthenticatedUserId());
    if (!userId) return [];

    try {
      const { data, error } = await fetchAllRangePages<TransactionRow>((from, to) =>
        supabase
          .from('transactions')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to)
      );
      if (error) return null;
      return data.map((t) => ({
        id: t.id,
        date: t.date,
        type: t.type,
        category: t.category,
        description: t.description,
        amount: Number(t.amount),
        paymentMethod: t.payment_method,
        productId: t.product_id || undefined,
        quantity: t.quantity ? Number(t.quantity) : undefined,
      }));
    } catch {
      return null;
    }
  },

  async upsertTransaction(tx: Transaction): Promise<boolean> {
    const supabase = getSupabaseClient();
    if (!supabase) return false;
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;

    try {
      const { error } = await supabase.from('transactions').upsert({
        id: tx.id,
        user_id: userId,
        date: tx.date,
        type: tx.type,
        category: tx.category,
        description: tx.description,
        amount: tx.amount,
        payment_method: tx.paymentMethod,
        product_id: tx.productId || null,
        quantity: tx.quantity || null,
      });
      return !error;
    } catch {
      return false;
    }
  },

  async deleteTransaction(id: string): Promise<boolean> {
    const supabase = getSupabaseClient();
    if (!supabase) return false;
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;

    try {
      const { error } = await supabase.from('transactions').delete().eq('id', id).eq('user_id', userId);
      return !error;
    } catch {
      return false;
    }
  },

  // DEBTS
  async fetchDebtsPage(
    page = 1,
    pageSize = 200
  ): Promise<PaginatedResult<Debt> | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    const userId = await getAuthenticatedUserId();
    if (!userId) return { items: [], total: 0, page: 1, pageSize, hasMore: false };

    const safePage = Math.max(1, Math.floor(page));
    const safeSize = Math.min(1000, Math.max(1, Math.floor(pageSize)));
    const from = (safePage - 1) * safeSize;
    const to = from + safeSize - 1;

    try {
      const { data, error, count } = await supabase
        .from('debts')
        .select('*', { count: 'exact' })
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to);

      if (error || !data) return null;
      const items = (data as DebtRow[]).map((d) => ({
        id: d.id,
        clientName: d.client_name,
        phone: d.phone,
        amount: Number(d.amount),
        description: d.description,
        date: d.date,
        status: d.status,
        dueDate: d.due_date,
      }));
      const total = count ?? from + items.length;
      return {
        items,
        total,
        page: safePage,
        pageSize: safeSize,
        hasMore: from + items.length < total,
      };
    } catch {
      return null;
    }
  },

  async fetchDebts(knownUserId?: string): Promise<Debt[] | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    const userId = knownUserId || (await getAuthenticatedUserId());
    if (!userId) return [];

    try {
      const { data, error } = await fetchAllRangePages<DebtRow>((from, to) =>
        supabase
          .from('debts')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to)
      );
      if (error) return null;
      return data.map((d) => ({
        id: d.id,
        clientName: d.client_name,
        phone: d.phone,
        amount: Number(d.amount),
        description: d.description,
        date: d.date,
        status: d.status,
        dueDate: d.due_date,
      }));
    } catch {
      return null;
    }
  },

  async upsertDebt(debt: Debt): Promise<boolean> {
    const supabase = getSupabaseClient();
    if (!supabase) return false;
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;

    try {
      const { error } = await supabase.from('debts').upsert({
        id: debt.id,
        user_id: userId,
        client_name: debt.clientName,
        phone: debt.phone || null,
        amount: debt.amount,
        description: debt.description,
        date: debt.date,
        status: debt.status,
        due_date: debt.dueDate || null,
      });
      return !error;
    } catch {
      return false;
    }
  },

  async deleteDebt(id: string): Promise<boolean> {
    const supabase = getSupabaseClient();
    if (!supabase) return false;
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;

    try {
      const { error } = await supabase.from('debts').delete().eq('id', id).eq('user_id', userId);
      return !error;
    } catch {
      return false;
    }
  },

  // MY DEBTS
  async fetchMyDebtsPage(
    page = 1,
    pageSize = 200
  ): Promise<PaginatedResult<MyDebt> | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    const userId = await getAuthenticatedUserId();
    if (!userId) return { items: [], total: 0, page: 1, pageSize, hasMore: false };

    const safePage = Math.max(1, Math.floor(page));
    const safeSize = Math.min(1000, Math.max(1, Math.floor(pageSize)));
    const from = (safePage - 1) * safeSize;
    const to = from + safeSize - 1;

    try {
      const { data, error, count } = await supabase
        .from('my_debts')
        .select('*', { count: 'exact' })
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to);

      if (error || !data) return null;
      const items = (data as MyDebtRow[]).map((d) => ({
        id: d.id,
        creditorName: d.creditor_name,
        phone: d.phone,
        amount: Number(d.amount),
        description: d.description,
        date: d.date,
        status: d.status,
        dueDate: d.due_date,
      }));
      const total = count ?? from + items.length;
      return {
        items,
        total,
        page: safePage,
        pageSize: safeSize,
        hasMore: from + items.length < total,
      };
    } catch {
      return null;
    }
  },

  async fetchMyDebts(knownUserId?: string): Promise<MyDebt[] | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    const userId = knownUserId || (await getAuthenticatedUserId());
    if (!userId) return [];

    try {
      const { data, error } = await fetchAllRangePages<MyDebtRow>((from, to) =>
        supabase
          .from('my_debts')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to)
      );
      if (error) return null;
      return data.map((d) => ({
        id: d.id,
        creditorName: d.creditor_name,
        phone: d.phone,
        amount: Number(d.amount),
        description: d.description,
        date: d.date,
        status: d.status,
        dueDate: d.due_date,
      }));
    } catch {
      return null;
    }
  },

  async upsertMyDebt(debt: MyDebt): Promise<boolean> {
    const supabase = getSupabaseClient();
    if (!supabase) return false;
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;

    try {
      const { error } = await supabase.from('my_debts').upsert({
        id: debt.id,
        user_id: userId,
        creditor_name: debt.creditorName,
        phone: debt.phone || null,
        amount: debt.amount,
        description: debt.description,
        date: debt.date,
        status: debt.status,
        due_date: debt.dueDate || null,
      });
      return !error;
    } catch {
      return false;
    }
  },

  async deleteMyDebt(id: string): Promise<boolean> {
    const supabase = getSupabaseClient();
    if (!supabase) return false;
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;

    try {
      const { error } = await supabase.from('my_debts').delete().eq('id', id).eq('user_id', userId);
      return !error;
    } catch {
      return false;
    }
  },

  // CHAT SESSIONS & AI MESSAGES
  async fetchAiMessages(sessionId?: string, limit: number = 50): Promise<ChatMessage[] | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    const userId = await getAuthenticatedUserId();
    if (!userId) return [];

    try {
      let query = supabase
        .from('ai_messages')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: true })
        .limit(limit);

      if (sessionId) {
        query = query.eq('session_id', sessionId);
      }

      const { data, error } = await query;
      if (error || !data) return null;

      return (data as AiMessageRow[]).map((m) => ({
        id: m.id,
        role: (m.role === 'assistant' || m.role === 'model' || m.role === 'ai') ? 'ai' : 'user',
        text: m.content,
        timestamp: m.created_at ? new Date(m.created_at).toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' }) : '',
      }));
    } catch (err) {
      console.error('Erro ao buscar mensagens da IA no Supabase:', err);
      return null;
    }
  },

  async saveAiMessage(msg: { id?: string; sessionId?: string; role: 'user' | 'ai' | 'assistant'; text: string }): Promise<boolean> {
    const supabase = getSupabaseClient();
    if (!supabase) return false;
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;

    try {
      const { error } = await supabase.from('ai_messages').insert({
        user_id: userId,
        session_id: msg.sessionId || null,
        role: msg.role === 'ai' ? 'assistant' : msg.role,
        content: msg.text,
        created_at: new Date().toISOString(),
      });
      return !error;
    } catch (err) {
      console.error('Erro ao guardar mensagem de IA no Supabase:', err);
      return false;
    }
  },

  async deleteAiMessages(sessionId?: string): Promise<boolean> {
    const supabase = getSupabaseClient();
    if (!supabase) return false;
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;

    try {
      let query = supabase.from('ai_messages').delete().eq('user_id', userId);
      if (sessionId) {
        query = query.eq('session_id', sessionId);
      }
      const { error } = await query;
      return !error;
    } catch {
      return false;
    }
  },

  async fetchChatSessions(): Promise<ChatSession[] | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    const userId = await getAuthenticatedUserId();
    if (!userId) return [];

    try {
      const { data, error } = await supabase
        .from('chat_sessions')
        .select('*')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false });
      if (error || !data) return null;
      return (data as ChatSessionRow[]).map((s) => ({
        id: s.id,
        userId: s.user_id,
        title: s.title,
        date: s.date,
        updatedAt: Number(s.updated_at),
        messages: s.messages || [],
        summary: s.summary,
      }));
    } catch {
      return null;
    }
  },

  async uploadChatImage(dataUrl: string): Promise<string | null> {
    if (!dataUrl || !dataUrl.startsWith('data:image/')) return null;
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    const userId = await getAuthenticatedUserId();
    if (!userId) return null;

    try {
      const response = await fetch(dataUrl);
      const blob = await response.blob();
      const ext = blob.type.includes('png') ? 'png' : blob.type.includes('webp') ? 'webp' : 'jpg';
      const filePath = `${userId}/chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, blob, { upsert: false, contentType: blob.type || 'image/jpeg' });
      if (uploadError) {
        console.warn('[SUPABASE] Falha ao enviar anexo de chat para Storage:', uploadError.message);
        return null;
      }
      const { data: publicData } = supabase.storage.from('avatars').getPublicUrl(filePath);
      return publicData?.publicUrl || null;
    } catch (err) {
      console.warn('[SUPABASE] Exceção ao enviar imagem do chat:', err);
      return null;
    }
  },

  async saveChatSession(session: ChatSession): Promise<boolean> {
    const supabase = getSupabaseClient();
    if (!supabase) return false;
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;

    const compactMessages = (session.messages || []).map((msg) => {
      if (msg.imagePreview && msg.imagePreview.startsWith('data:') && msg.imagePreview.length > 15000) {
        return {
          ...msg,
          imagePreview: undefined,
          attachmentLabel: msg.attachmentLabel || 'Imagem anexada',
        };
      }
      return msg;
    });

    try {
      const { error } = await supabase.from('chat_sessions').upsert({
        id: session.id,
        user_id: userId,
        title: session.title,
        date: session.date,
        updated_at: session.updatedAt || Date.now(),
        messages: compactMessages,
        summary: session.summary || null,
      });
      return !error;
    } catch {
      return false;
    }
  },

  async deleteChatSession(sessionId: string): Promise<boolean> {
    const supabase = getSupabaseClient();
    if (!supabase) return false;
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;

    try {
      const { error } = await supabase
        .from('chat_sessions')
        .delete()
        .eq('id', sessionId)
        .eq('user_id', userId);
      return !error;
    } catch {
      return false;
    }
  },

  // AI LONG-TERM MEMORY
  async fetchLongTermMemory(): Promise<LongTermMemory | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    const userId = await getAuthenticatedUserId();
    if (!userId) return null;

    try {
      const { data, error } = await supabase
        .from('ai_long_term_memory')
        .select('preferences, key_facts, goals, updated_at')
        .eq('user_id', userId)
        .maybeSingle();

      if (error || !data) return null;
      return {
        language: 'Português (Moçambique)',
        preferences: Array.isArray(data.preferences) ? data.preferences.map(String) : [],
        keyFacts: Array.isArray(data.key_facts) ? data.key_facts.map(String) : [],
        goals: Array.isArray(data.goals) ? data.goals.map(String) : [],
        lastUpdated: data.updated_at || new Date().toISOString(),
      };
    } catch {
      return null;
    }
  },

  async saveLongTermMemory(memory: LongTermMemory): Promise<boolean> {
    const supabase = getSupabaseClient();
    if (!supabase) return false;
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;

    try {
      const { error } = await supabase.from('ai_long_term_memory').upsert(
        {
          user_id: userId,
          preferences: Array.isArray(memory.preferences) ? memory.preferences.slice(0, 30) : [],
          key_facts: Array.isArray(memory.keyFacts) ? memory.keyFacts.slice(0, 40) : [],
          goals: Array.isArray(memory.goals) ? memory.goals.slice(0, 20) : [],
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );
      return !error;
    } catch {
      return false;
    }
  },

  // AI EXECUTIVE REPORTS HISTORY
  async fetchAiReports(): Promise<AiReportRecord[] | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    const userId = await getAuthenticatedUserId();
    if (!userId) return [];

    try {
      const { data, error } = await supabase
        .from('ai_reports')
        .select('id, month_key, month_label, revenue, expenses, net_profit, report_text, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(36);

      if (error || !data) return null;
      return data.map((row) => ({
        id: String(row.id),
        monthKey: String(row.month_key),
        monthLabel: String(row.month_label),
        revenue: Number(row.revenue) || 0,
        expenses: Number(row.expenses) || 0,
        netProfit: Number(row.net_profit) || 0,
        reportText: String(row.report_text || ''),
        createdAt: row.created_at ? String(row.created_at) : new Date().toISOString(),
      }));
    } catch {
      return null;
    }
  },

  async saveAiReport(report: AiReportRecord): Promise<boolean> {
    const supabase = getSupabaseClient();
    if (!supabase) return false;
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;

    try {
      const { error } = await supabase.from('ai_reports').upsert({
        id: report.id,
        user_id: userId,
        month_key: report.monthKey,
        month_label: report.monthLabel,
        revenue: Number(report.revenue) || 0,
        expenses: Number(report.expenses) || 0,
        net_profit: Number(report.netProfit) || 0,
        report_text: report.reportText,
        created_at: report.createdAt || new Date().toISOString(),
      });
      return !error;
    } catch {
      return false;
    }
  },

  async deleteAiReport(reportId: string): Promise<boolean> {
    const supabase = getSupabaseClient();
    if (!supabase) return false;
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;

    try {
      const { error } = await supabase
        .from('ai_reports')
        .delete()
        .eq('id', reportId)
        .eq('user_id', userId);
      return !error;
    } catch {
      return false;
    }
  },

  async getProfile(userId: string): Promise<UserProfile | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    try {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).single();
      if (error || !data) return null;
      return data as UserProfile;
    } catch {
      return null;
    }
  },

  async updateUserProfile(input: {
    fullName: string;
    businessName?: string;
    avatarDataUrl?: string;
  }): Promise<{ success: boolean; avatarUrl?: string; message: string }> {
    const supabase = getSupabaseClient();
    if (!supabase) return { success: false, message: 'Supabase não configurado.' };
    const userId = await getAuthenticatedUserId();
    if (!userId) return { success: false, message: 'Faça login para atualizar o perfil.' };

    try {
      const trimmedName = input.fullName.trim();
      const trimmedBiz = input.businessName?.trim();
      let resolvedAvatarUrl: string | undefined = undefined;

      if (input.avatarDataUrl && input.avatarDataUrl.startsWith('data:image/')) {
        const response = await fetch(input.avatarDataUrl);
        const blob = await response.blob();
        const ext = blob.type.includes('png') ? 'png' : blob.type.includes('webp') ? 'webp' : 'jpg';
        const filePath = `${userId}/avatar-${Date.now()}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from('avatars')
          .upload(filePath, blob, { upsert: true, contentType: blob.type || 'image/jpeg' });
        if (uploadError) {
          return { success: false, message: `Erro ao enviar foto: ${uploadError.message}` };
        }
        const { data: publicData } = supabase.storage.from('avatars').getPublicUrl(filePath);
        if (publicData?.publicUrl) {
          resolvedAvatarUrl = publicData.publicUrl;
        }
      }

      const authData: Record<string, unknown> = {
        full_name: trimmedName,
        name: trimmedName,
      };
      if (trimmedBiz) authData.business_name = trimmedBiz;
      if (resolvedAvatarUrl) authData.avatar_url = resolvedAvatarUrl;

      const { data: updatedUserRes, error: authErr } = await supabase.auth.updateUser({ data: authData });
      if (authErr) {
        return { success: false, message: authErr.message };
      }
      if (updatedUserRes.user) {
        currentUserCache = updatedUserRes.user;
      }

      const profileUpdate: Record<string, unknown> = {
        id: userId,
        full_name: trimmedName,
        updated_at: new Date().toISOString(),
      };
      if (trimmedBiz) profileUpdate.business_name = trimmedBiz;
      if (resolvedAvatarUrl) profileUpdate.avatar_url = resolvedAvatarUrl;

      const { error: profErr } = await supabase.from('profiles').upsert(profileUpdate, { onConflict: 'id' });
      if (profErr) {
        return { success: false, message: profErr.message };
      }

      return {
        success: true,
        avatarUrl: resolvedAvatarUrl,
        message: 'Perfil atualizado com sucesso!',
      };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'Erro ao atualizar perfil.') };
    }
  },

  // STORE & BUSINESS SETTINGS
  async fetchSettings(knownUserId?: string): Promise<{ storeName: string; currency: string; taxRate: number } | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    const userId = knownUserId || (await getAuthenticatedUserId());
    if (!userId) return null;

    try {
      const { data, error } = await supabase
        .from('settings')
        .select('store_name, currency, tax_rate')
        .eq('user_id', userId)
        .maybeSingle();

      if (error || !data) return null;

      return {
        storeName: data.store_name || 'Gestão de Negócio',
        currency: data.currency || 'MT (Meticais)',
        taxRate: Number(data.tax_rate) || 0,
      };
    } catch (e) {
      console.warn('[SETTINGS] Erro ao carregar configurações do banco de dados:', e);
      return null;
    }
  },

  async saveSettings(settings: { storeName: string; currency: string; taxRate: number }): Promise<boolean> {
    const supabase = getSupabaseClient();
    if (!supabase) return false;
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;

    try {
      const { error } = await supabase.from('settings').upsert(
        {
          user_id: userId,
          store_name: settings.storeName,
          currency: settings.currency,
          tax_rate: settings.taxRate,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );

      if (error) {
        console.warn('[SETTINGS] Erro ao gravar configurações no banco de dados:', error);
        return false;
      }
      return true;
    } catch (e) {
      console.warn('[SETTINGS] Exceção ao gravar configurações:', e);
      return false;
    }
  },

  // BULK SYNC
  async syncAllToSupabase(
    products: Product[],
    transactions: Transaction[],
    debts: Debt[],
    myDebts: MyDebt[]
  ): Promise<{ success: boolean; message: string }> {
    const supabase = getSupabaseClient();
    if (!supabase) return { success: false, message: 'Supabase não está configurado.' };
    const userId = await getAuthenticatedUserId();
    if (!userId) return { success: false, message: 'Faça login para sincronizar dados com o Supabase.' };

    try {
      const safeNum = (v: unknown, fallback = 0) => {
        const n = Number(v);
        return Number.isFinite(n) && n >= 0 ? n : fallback;
      };

      if (products.length > 0) {
        const productRows = products.map((p) => ({
          id: p.id,
          user_id: userId,
          sku: p.sku || `SKU-${p.id.slice(-4)}`,
          name: p.name,
          category: p.category || 'Geral',
          quantity: Math.round(safeNum(p.quantity)),
          min_quantity: Math.round(safeNum(p.minQuantity, 5)),
          purchase_price: Number(safeNum(p.purchasePrice).toFixed(2)),
          sale_price: Number(safeNum(p.salePrice).toFixed(2)),
          unit: p.unit || 'un',
          description: p.description || null,
          payment_method: p.paymentMethod || null,
          updated_at: new Date().toISOString(),
        }));
        for (const chunk of chunkArray(productRows, 500)) {
          const { error } = await supabase.from('products').upsert(chunk, { onConflict: 'id' });
          if (error) {
            console.error('[SUPABASE] Erro ao sincronizar produtos:', error.message);
            return { success: false, message: `Erro ao sincronizar produtos: ${error.message}` };
          }
        }
      }

      if (transactions.length > 0) {
        const txRows = transactions.map((t) => ({
          id: t.id,
          user_id: userId,
          date: t.date,
          type: t.type === 'expense' ? 'expense' : 'income',
          category: t.category || 'Geral',
          description: t.description,
          amount: Number(safeNum(t.amount).toFixed(2)),
          payment_method: t.paymentMethod || 'Numerário',
          product_id: t.productId || null,
          quantity: t.quantity && Number(t.quantity) > 0 ? Math.round(Number(t.quantity)) : null,
        }));
        for (const chunk of chunkArray(txRows, 500)) {
          const { error } = await supabase.from('transactions').upsert(chunk, { onConflict: 'id' });
          if (error) {
            console.error('[SUPABASE] Erro ao sincronizar transações:', error.message);
            return { success: false, message: `Erro ao sincronizar transações: ${error.message}` };
          }
        }
      }

      if (debts.length > 0) {
        const debtRows = debts.map((d) => ({
          id: d.id,
          user_id: userId,
          client_name: d.clientName,
          phone: d.phone || null,
          amount: Number(safeNum(d.amount).toFixed(2)),
          description: d.description,
          date: d.date,
          status: d.status === 'paid' ? 'paid' : 'pending',
          due_date: d.dueDate || null,
        }));
        for (const chunk of chunkArray(debtRows, 500)) {
          const { error } = await supabase.from('debts').upsert(chunk, { onConflict: 'id' });
          if (error) {
            console.error('[SUPABASE] Erro ao sincronizar dívidas de clientes:', error.message);
            return { success: false, message: `Erro ao sincronizar dívidas: ${error.message}` };
          }
        }
      }

      if (myDebts.length > 0) {
        const myDebtRows = myDebts.map((md) => ({
          id: md.id,
          user_id: userId,
          creditor_name: md.creditorName,
          phone: md.phone || null,
          amount: Number(safeNum(md.amount).toFixed(2)),
          description: md.description,
          date: md.date,
          status: md.status === 'paid' ? 'paid' : 'pending',
          due_date: md.dueDate || null,
        }));
        for (const chunk of chunkArray(myDebtRows, 500)) {
          const { error } = await supabase.from('my_debts').upsert(chunk, { onConflict: 'id' });
          if (error) {
            console.error('[SUPABASE] Erro ao sincronizar contas a pagar:', error.message);
            return { success: false, message: `Erro ao sincronizar contas a pagar: ${error.message}` };
          }
        }
      }

      return { success: true, message: 'Todos os dados foram sincronizados com o Supabase!' };
    } catch (err: unknown) {
      return { success: false, message: `Erro durante a sincronização: ${getErrorMessage(err, String(err))}` };
    }
  },

  async deleteOperationalData(): Promise<boolean> {
    const supabase = getSupabaseClient();
    if (!supabase) return false;
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;

    try {
      // Clear referencing/dependent rows before products to respect FK relationships cleanly
      const { error: txErr } = await supabase.from('transactions').delete().eq('user_id', userId);
      const { error: debtsErr } = await supabase.from('debts').delete().eq('user_id', userId);
      const { error: myDebtsErr } = await supabase.from('my_debts').delete().eq('user_id', userId);
      const { error: prodErr } = await supabase.from('products').delete().eq('user_id', userId);

      const errors = [txErr, debtsErr, myDebtsErr, prodErr].filter(Boolean);
      if (errors.length > 0) {
        console.error('[SUPABASE] Erro ao limpar dados operacionais:', errors);
        return false;
      }
      return true;
    } catch (err) {
      console.error('[SUPABASE] Exceção ao limpar dados operacionais:', err);
      return false;
    }
  },

  async deleteAllUserData(): Promise<boolean> {
    const supabase = getSupabaseClient();
    if (!supabase) return false;
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;

    try {
      const results = await Promise.all([
        supabase.from('transactions').delete().eq('user_id', userId),
        supabase.from('debts').delete().eq('user_id', userId),
        supabase.from('my_debts').delete().eq('user_id', userId),
        supabase.from('products').delete().eq('user_id', userId),
        supabase.from('ai_messages').delete().eq('user_id', userId),
        supabase.from('chat_sessions').delete().eq('user_id', userId),
        supabase.from('ai_long_term_memory').delete().eq('user_id', userId),
        supabase.from('ai_reports').delete().eq('user_id', userId),
      ]);
      const hasError = results.some((r) => Boolean(r.error));
      if (hasError) {
        console.error('[SUPABASE] Erro ao apagar dados do usuário:', results.map((r) => r.error).filter(Boolean));
        return false;
      }
      return true;
    } catch (err) {
      console.error('[SUPABASE] Exceção ao apagar todos os dados:', err);
      return false;
    }
  }
};
