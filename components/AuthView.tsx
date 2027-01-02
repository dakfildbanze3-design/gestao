'use client';

import React, { useEffect, useState } from 'react';
import { supabaseService } from '@/lib/supabaseService';
import { BrandLogo } from '@/components/BrandLogo';
import {
  Mail,
  Lock,
  User,
  Store,
  Camera,
  ArrowRight,
  ArrowLeft,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  ShieldCheck,
  FileText,
  FileSpreadsheet,
  Sparkles,
  BarChart3,
  KeyRound,
  RefreshCw,
  MailCheck,
} from 'lucide-react';
import { LegalModal } from './LegalModal';

type AuthScreenView = 'login' | 'register' | 'forgot' | 'recovery' | 'confirm_email';

interface AuthViewProps {
  onLoginSuccess: () => void;
  initialMode?: 'login' | 'register';
  isRecoveryFlow?: boolean;
  onRecoveryComplete?: () => void;
  onModeChange?: (mode: 'login' | 'register') => void;
  onBackHome?: () => void;
  onOpenLegal?: (type: 'terms' | 'privacy') => void;
}

export const AuthView: React.FC<AuthViewProps> = ({
  onLoginSuccess,
  initialMode = 'login',
  isRecoveryFlow = false,
  onRecoveryComplete,
  onModeChange,
  onBackHome,
  onOpenLegal,
}) => {
  const [view, setView] = useState<AuthScreenView>(
    isRecoveryFlow ? 'recovery' : initialMode === 'register' ? 'register' : 'login'
  );

  useEffect(() => {
    if (isRecoveryFlow) {
      setView('recovery');
    } else {
      setView(initialMode === 'register' ? 'register' : 'login');
    }
  }, [initialMode, isRecoveryFlow]);

  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const [pendingConfirmEmail, setPendingConfirmEmail] = useState('');
  const [confirmationMethod, setConfirmationMethod] = useState<'signup' | 'otp'>('signup');
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [needsEmailConfirmationAction, setNeedsEmailConfirmationAction] = useState(false);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const raw = `${window.location.search}&${window.location.hash}`.replace(/^[?#&]+/, '').replace(/#/g, '&');
    if (!raw) return;
    const params = new URLSearchParams(raw);
    const errorDesc = params.get('error_description') || params.get('error');
    if (errorDesc) {
      const translated = /expired|invalid|otp/i.test(errorDesc)
        ? 'O link de confirmação expirou ou já foi utilizado. Introduza o seu e-mail para reenviar a confirmação.'
        : errorDesc;
      setMessage({ text: translated, isError: true });
      return;
    }
    if (params.get('confirmed') === '1') {
      setMessage({
        text: 'E-mail confirmado! Se não entrou automaticamente, faça login abaixo com a sua conta.',
        isError: false,
      });
    }
  }, []);

  const [legalModalState, setLegalModalState] = useState<{ isOpen: boolean; type: 'terms' | 'privacy' }>({
    isOpen: false,
    type: 'terms',
  });

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setMessage({ text: 'A imagem deve ter no máximo 10 MB.', isError: true });
      return;
    }

    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement('canvas');
      let width = img.width;
      let height = img.height;
      const maxDim = 400;

      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }

      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, width, height);
        setAvatarUrl(canvas.toDataURL('image/jpeg', 0.82));
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => setAvatarUrl(reader.result as string);
      reader.readAsDataURL(file);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      const reader = new FileReader();
      reader.onloadend = () => setAvatarUrl(reader.result as string);
      reader.readAsDataURL(file);
    };
    img.src = url;
  };

  const switchTab = (nextMode: 'login' | 'register') => {
    setMessage(null);
    setNeedsEmailConfirmationAction(false);
    setOtpCode('');
    setView(nextMode);
    if (onModeChange) {
      onModeChange(nextMode);
    }
  };

  const handleResendConfirmation = async () => {
    const targetEmail = (pendingConfirmEmail || email).trim();
    if (!targetEmail || resendCooldown > 0 || isLoading) return;
    setIsLoading(true);
    setMessage(null);
    const res = await supabaseService.resendSignupConfirmation(targetEmail, confirmationMethod);
    setIsLoading(false);
    setMessage({ text: res.message, isError: !res.success });
    if (res.success) {
      setResendCooldown(60);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setNeedsEmailConfirmationAction(false);

    if (view === 'confirm_email') {
      const targetEmail = (pendingConfirmEmail || email).trim();
      const cleanCode = otpCode.trim();
      if (!targetEmail || !cleanCode) {
        setMessage({ text: 'Introduza o código de confirmação recebido no seu e-mail.', isError: true });
        return;
      }
      setIsLoading(true);
      const res = await supabaseService.verifyEmailConfirmationCode(
        targetEmail,
        cleanCode,
        confirmationMethod
      );
      setIsLoading(false);
      setMessage({ text: res.message, isError: !res.success });
      if (res.success) {
        const currentUser = await supabaseService.getCurrentUser();
        if (currentUser) {
          onLoginSuccess();
        } else {
          setEmail(targetEmail);
          setOtpCode('');
          setView('login');
        }
      }
      return;
    }

    if (view === 'forgot') {
      if (!email.trim()) return;
      setIsLoading(true);
      const res = await supabaseService.sendPasswordResetEmail(email.trim());
      setIsLoading(false);
      setMessage({ text: res.message, isError: !res.success });
      return;
    }

    if (view === 'recovery') {
      if (password.trim().length < 6) {
        setMessage({ text: 'A nova palavra-passe deve ter pelo menos 6 caracteres.', isError: true });
        return;
      }
      if (password !== confirmPassword) {
        setMessage({ text: 'As duas palavras-passe não coincidem.', isError: true });
        return;
      }
      setIsLoading(true);
      const res = await supabaseService.updateUserPassword(password.trim());
      setIsLoading(false);
      setMessage({ text: res.message, isError: !res.success });
      if (res.success) {
        setTimeout(() => {
          onRecoveryComplete?.();
          onLoginSuccess();
        }, 900);
      }
      return;
    }

    if (!email.trim() || !password.trim()) return;

    if (view === 'register') {
      if (!fullName.trim()) {
        setMessage({ text: 'Por favor, informe o seu nome completo.', isError: true });
        return;
      }
      if (password.trim().length < 6) {
        setMessage({ text: 'A palavra-passe deve ter pelo menos 6 caracteres.', isError: true });
        return;
      }
    }

    setIsLoading(true);

    if (view === 'register') {
      const normalizedEmail = email.trim();
      const result = await supabaseService.signUpWithPassword(normalizedEmail, password.trim(), {
        full_name: fullName.trim(),
        business_name: businessName.trim() || undefined,
        avatar_url: avatarUrl,
      });
      setIsLoading(false);
      setMessage({ text: result.message, isError: !result.success });
      if (result.success) {
        if (result.needsEmailConfirmation) {
          setPendingConfirmEmail(normalizedEmail);
          setConfirmationMethod(result.confirmationMethod || 'signup');
          setOtpCode('');
          setResendCooldown(60);
          setView('confirm_email');
        } else {
          onLoginSuccess();
        }
      }
    } else {
      const normalizedEmail = email.trim();
      const result = await supabaseService.signInWithPassword(normalizedEmail, password.trim());
      setIsLoading(false);
      setMessage({ text: result.message, isError: !result.success });
      if (result.success) {
        onLoginSuccess();
      } else if (result.needsEmailConfirmation) {
        setPendingConfirmEmail(normalizedEmail);
        setConfirmationMethod(result.confirmationMethod || 'signup');
        setNeedsEmailConfirmationAction(true);
      }
    }
  };

  const handleGoogleAuth = async () => {
    setIsLoading(true);
    setMessage(null);
    const result = await supabaseService.signInWithGoogle();
    if (!result.success) {
      setIsLoading(false);
      setMessage({ text: result.message, isError: true });
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto">
      {/* Top Bar Back Action */}
      <div className="flex items-center justify-between mb-4 px-1">
        {onBackHome ? (
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:text-black dark:hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar à página inicial</span>
          </button>
        ) : (
          <span />
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[0.95fr_1.05fr] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl overflow-hidden">
        {/* Left Editorial Brand Column (Desktop & Tablet Context Panel) */}
        <div className="hidden md:flex flex-col justify-between p-8 lg:p-10 bg-[linear-gradient(180deg,#CFE8FF_0%,#EAF4FF_55%,#FFF9E2_100%)] dark:bg-[linear-gradient(180deg,#0F2440_0%,#111927_60%,#1C1910_100%)] border-r border-zinc-200/80 dark:border-zinc-800">
          <div className="flex flex-col gap-6">
            <div className="flex items-center gap-3">
              <BrandLogo size="lg" />
              <div>
                <div className="text-base font-bold tracking-tight text-black dark:text-white">
                  Gestão de Negócio
                </div>
                <div className="font-mono text-[11px] text-black/65 dark:text-zinc-400">
                  Controlo financeiro completo
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3 pt-2">
              <h2 className="text-2xl lg:text-3xl font-medium tracking-[-0.03em] leading-[1.08] text-black dark:text-white">
                Clareza no balcão,
                <span className="font-serif block font-normal mt-0.5">
                  controlo total no fecho.
                </span>
              </h2>
              <p className="font-serif text-sm lg:text-base leading-relaxed text-black/75 dark:text-zinc-300">
                Acompanhe vendas, despesas, stock mínimo, dívidas e ligue as suas planilhas Excel ou Google Sheets num único painel.
              </p>
            </div>

            <div className="flex flex-col gap-3 pt-2">
              <div className="flex items-start gap-3 p-3 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08]">
                <BarChart3 className="w-4 h-4 text-blue-700 dark:text-blue-400 mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-black dark:text-white">Painel simples de entender</div>
                  <div className="text-xs text-black/70 dark:text-zinc-400">
                    Saldo em caixa, entradas, despesas e gráfico semanal prontos no mesmo instante.
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08]">
                <FileSpreadsheet className="w-4 h-4 text-emerald-700 dark:text-emerald-400 mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-black dark:text-white">Qualquer planilha externa</div>
                  <div className="text-xs text-black/70 dark:text-zinc-400">
                    Importe Excel, CSV ou ligue o Google Sheets com mapeamento automático feito pela IA.
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08]">
                <Sparkles className="w-4 h-4 text-amber-700 dark:text-amber-400 mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-black dark:text-white">Assistente por texto, voz ou foto</div>
                  <div className="text-xs text-black/70 dark:text-zinc-400">
                    Lance faturas, dívidas e vendas falando normalmente como no WhatsApp.
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-black/10 dark:border-white/10 flex items-center justify-between text-xs font-mono text-black/70 dark:text-zinc-400">
            <span>Gratuito · Sem cartão</span>
            <span>Nuvem protegida</span>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6">
          <div className="flex flex-col gap-5">
            {/* Compact Mobile Logo Header */}
            <div className="flex md:hidden items-center justify-center gap-2.5">
              <BrandLogo size="md" />
              <span className="text-lg font-bold tracking-tight text-zinc-900 dark:text-white">
                Gestão de Negócio
              </span>
            </div>

            {/* Mode Switcher Tabs (Only in login/register views) */}
            {(view === 'login' || view === 'register') && (
              <div className="grid grid-cols-2 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700">
                <button
                  type="button"
                  onClick={() => switchTab('login')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors ${
                    view === 'login'
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  Entrar na Conta
                </button>
                <button
                  type="button"
                  onClick={() => switchTab('register')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors ${
                    view === 'register'
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  Criar Conta Grátis
                </button>
              </div>
            )}

            {/* Heading */}
            <div className="flex flex-col gap-1">
              <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-white tracking-tight">
                {view === 'login' && 'Bem-vindo de volta'}
                {view === 'register' && 'Crie a sua conta'}
                {view === 'forgot' && 'Recuperar palavra-passe'}
                {view === 'recovery' && 'Definir nova palavra-passe'}
                {view === 'confirm_email' && 'Confirme o seu e-mail'}
              </h1>
              <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
                {view === 'login' && 'Aceda ao seu painel com e-mail e palavra-passe ou com o Google.'}
                {view === 'register' && 'Configure o seu perfil e comece a controlar o negócio em menos de 1 minuto.'}
                {view === 'forgot' && 'Informe o e-mail da sua conta para receber o link de redefinição.'}
                {view === 'recovery' && 'Escolha uma nova palavra-passe segura para a sua conta.'}
                {view === 'confirm_email' &&
                  `Enviámos uma confirmação para ${pendingConfirmEmail || email || 'o seu e-mail'}. Confirme para ativar o acesso ao painel.`}
              </p>
            </div>

            {message && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold flex flex-col gap-2 ${
                  message.isError
                    ? 'bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-950/50 dark:border-rose-800 dark:text-rose-300'
                    : 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-300'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {message.isError ? (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span className="leading-relaxed">{message.text}</span>
                </div>
                {message.isError && needsEmailConfirmationAction && (
                  <button
                    type="button"
                    onClick={() => {
                      setNeedsEmailConfirmationAction(false);
                      setMessage(null);
                      setOtpCode('');
                      setView('confirm_email');
                    }}
                    className="self-start ml-6 text-xs font-bold underline text-blue-700 dark:text-blue-400 hover:opacity-80"
                  >
                    Confirmar e-mail ou reenviar código
                  </button>
                )}
              </div>
            )}

            {/* Main Form */}
            <form onSubmit={handleAuthSubmit} className="flex flex-col gap-3.5">
              {view === 'register' && (
                <>
                  <div className="flex items-center gap-3.5 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700/80">
                    <div className="relative group cursor-pointer shrink-0">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleAvatarChange}
                        aria-label="Selecionar foto de perfil"
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                      />
                      <div className="w-14 h-14 rounded-full border-2 border-dashed border-blue-500 hover:border-blue-600 bg-white dark:bg-zinc-800 flex items-center justify-center overflow-hidden transition-colors">
                        {avatarUrl ? (
                          <img src={avatarUrl} alt="Prévia do avatar" className="w-full h-full object-cover" />
                        ) : (
                          <Camera className="w-5 h-5 text-zinc-400 group-hover:text-blue-600" />
                        )}
                      </div>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                        Foto de perfil (opcional)
                      </span>
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">
                        Clique no círculo ao lado para escolher uma foto.
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                        Nome completo *
                      </label>
                      <div className="relative">
                        <User className="absolute left-3 top-2.5 w-4 h-4 text-zinc-400" />
                        <input
                          type="text"
                          required
                          maxLength={100}
                          placeholder="Ex: Maria Banze"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white text-sm pl-9 pr-3 py-2 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                        Nome da loja
                      </label>
                      <div className="relative">
                        <Store className="absolute left-3 top-2.5 w-4 h-4 text-zinc-400" />
                        <input
                          type="text"
                          maxLength={100}
                          placeholder="Ex: Mercearia Central"
                          value={businessName}
                          onChange={(e) => setBusinessName(e.target.value)}
                          className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white text-sm pl-9 pr-3 py-2 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    </div>
                  </div>
                </>
              )}

              {view !== 'recovery' && view !== 'confirm_email' && (
                <div>
                  <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                    E-mail *
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 w-4 h-4 text-zinc-400" />
                    <input
                      type="email"
                      required
                      maxLength={160}
                      autoComplete="email"
                      placeholder="seu.email@exemplo.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white text-sm pl-9 pr-3 py-2 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>
              )}

              {view !== 'forgot' && view !== 'confirm_email' && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                      {view === 'recovery' ? 'Nova palavra-passe *' : 'Palavra-passe *'}
                    </label>
                    {view === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMessage(null);
                          setNeedsEmailConfirmationAction(false);
                          setView('forgot');
                        }}
                        className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        Esqueci a palavra-passe
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3 top-2.5 w-4 h-4 text-zinc-400" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      maxLength={128}
                      autoComplete={view === 'login' ? 'current-password' : 'new-password'}
                      placeholder="Mínimo 6 caracteres"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white text-sm pl-9 pr-10 py-2 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-2.5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 transition-colors"
                      aria-label={showPassword ? 'Ocultar palavra-passe' : 'Ver palavra-passe'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {view === 'recovery' && (
                <div>
                  <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                    Confirmar nova palavra-passe *
                  </label>
                  <div className="relative">
                    <KeyRound className="absolute left-3 top-2.5 w-4 h-4 text-zinc-400" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      maxLength={128}
                      autoComplete="new-password"
                      placeholder="Repita a nova palavra-passe"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white text-sm pl-9 pr-3 py-2 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>
              )}

              {view === 'confirm_email' && (
                <div className="flex flex-col gap-3">
                  <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/70 flex items-start gap-3">
                    <MailCheck className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                    <div className="flex flex-col gap-1 text-xs text-blue-900 dark:text-blue-200">
                      <span className="font-bold">Verifique a sua caixa de entrada ou spam</span>
                      <span className="leading-relaxed opacity-90">
                        Clique no link recebido no e-mail ou introduza abaixo o código numérico de confirmação.
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                      Código de verificação (OTP)
                    </label>
                    <div className="relative">
                      <KeyRound className="absolute left-3 top-2.5 w-4 h-4 text-zinc-400" />
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={12}
                        placeholder="Ex: 123456"
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\s+/g, ''))}
                        className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white text-sm font-mono tracking-widest pl-9 pr-3 py-2 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading || (view === 'confirm_email' && !otpCode.trim())}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 px-4 rounded-xl text-sm transition-colors shadow-sm flex items-center justify-center gap-2 disabled:opacity-50 mt-1"
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <span>
                      {view === 'login' && 'Entrar no Painel'}
                      {view === 'register' && 'Criar Minha Conta'}
                      {view === 'forgot' && 'Enviar Link de Recuperação'}
                      {view === 'recovery' && 'Guardar Nova Palavra-passe'}
                      {view === 'confirm_email' && 'Confirmar Código'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              {view === 'confirm_email' && (
                <div className="flex flex-col gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleResendConfirmation}
                    disabled={isLoading || resendCooldown > 0}
                    className="w-full bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 font-bold py-2 px-4 rounded-xl text-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>
                      {resendCooldown > 0
                        ? `Reenviar e-mail em ${resendCooldown}s`
                        : 'Reenviar e-mail de confirmação'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchTab('login')}
                    className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white text-center py-1"
                  >
                    Voltar para Entrar
                  </button>
                </div>
              )}

              {view === 'forgot' && (
                <button
                  type="button"
                  onClick={() => {
                    setMessage(null);
                    setView('login');
                  }}
                  className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white text-center py-1"
                >
                  Voltar ao ecrã de entrada
                </button>
              )}
            </form>

            {(view === 'login' || view === 'register') && (
              <>
                <div className="relative flex items-center">
                  <div className="flex-grow border-t border-zinc-200 dark:border-zinc-800" />
                  <span className="shrink mx-3 text-zinc-400 text-[11px] font-bold uppercase tracking-wider">
                    Ou continuar com
                  </span>
                  <div className="flex-grow border-t border-zinc-200 dark:border-zinc-800" />
                </div>

                <button
                  type="button"
                  onClick={handleGoogleAuth}
                  disabled={isLoading}
                  className="w-full bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-zinc-900 dark:text-white font-bold py-2.5 px-4 rounded-xl text-sm transition-colors flex items-center justify-center gap-2.5 disabled:opacity-50"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  <span>Continuar com Google</span>
                </button>
              </>
            )}
          </div>

          <div className="flex items-center justify-center gap-4 text-xs pt-3 border-t border-zinc-100 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
            <button
              type="button"
              onClick={() => {
                if (onOpenLegal) onOpenLegal('terms');
                else setLegalModalState({ isOpen: true, type: 'terms' });
              }}
              className="hover:text-blue-600 dark:hover:text-blue-400 underline flex items-center gap-1 font-medium"
            >
              <FileText className="w-3 h-3" />
              Termos de Serviço
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={() => {
                if (onOpenLegal) onOpenLegal('privacy');
                else setLegalModalState({ isOpen: true, type: 'privacy' });
              }}
              className="hover:text-blue-600 dark:hover:text-blue-400 underline flex items-center gap-1 font-medium"
            >
              <ShieldCheck className="w-3 h-3" />
              Política de Privacidade
            </button>
          </div>
        </div>
      </div>

      <LegalModal
        isOpen={legalModalState.isOpen}
        type={legalModalState.type}
        onClose={() => setLegalModalState((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};
