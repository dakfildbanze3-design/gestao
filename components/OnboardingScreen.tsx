'use client';

import React, { useState, useMemo } from 'react';
import Image from 'next/image';
import {
  motion,
  AnimatePresence,
  useReducedMotion,
} from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Globe,
  Menu,
  Package,
  PieChart,
  Sparkles,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';

export interface OnboardingResult {
  storeName: string;
  segment: string;
  currency: string;
  taxRate: number;
  openAuthAfter?: boolean;
}

interface OnboardingScreenProps {
  isDarkMode: boolean;
  onToggleDarkMode?: () => void;
  initialStoreName?: string;
  initialCurrency?: string;
  initialTaxRate?: number;
  isAuthenticated?: boolean;
  onComplete: (result: OnboardingResult) => void;
  onSkip: () => void;
}

type PreviewTab = 'resumo' | 'estoque' | 'caixa';
type CapabilityIndex = '001' | '002' | '003' | '004';

const CURRENCIES = [
  { value: 'MT (Meticais)', symbol: 'MT', label: 'MT' },
  { value: 'KZ (Kwanzas)', symbol: 'KZ', label: 'KZ' },
  { value: '$ (Dólar)', symbol: '$', label: 'USD' },
  { value: 'R$ (Real)', symbol: 'R$', label: 'BRL' },
  { value: '€ (Euro)', symbol: '€', label: 'EUR' },
] as const;

const PREVIEW_TABS: { id: PreviewTab; label: string }[] = [
  { id: 'resumo', label: 'Resumo' },
  { id: 'estoque', label: 'Estoque' },
  { id: 'caixa', label: 'Caixa' },
];

const CAPABILITIES: {
  code: CapabilityIndex;
  title: string;
  desc: string;
  tab: PreviewTab;
  metricLabel: string;
}[] = [
  {
    code: '001',
    title: 'Estoque',
    desc: 'Entradas, saídas e alertas automáticos antes de faltar produto na prateleira.',
    tab: 'estoque',
    metricLabel: 'Reposição controlada',
  },
  {
    code: '002',
    title: 'Caixa',
    desc: 'Registo diário por Dinheiro, M-Pesa, POS ou transferência em um só lugar.',
    tab: 'caixa',
    metricLabel: 'Fluxo conciliado',
  },
  {
    code: '003',
    title: 'Dívidas',
    desc: 'Acompanhe contas de clientes a receber e compromissos com fornecedores.',
    tab: 'resumo',
    metricLabel: 'Cobrança organizada',
  },
  {
    code: '004',
    title: 'Agir',
    desc: 'Lance vendas, despesas ou consultas do mês por texto simples com o assistente.',
    tab: 'resumo',
    metricLabel: 'Decisão imediata',
  },
];

const PRINCIPLES = [
  {
    icon: PieChart,
    title: 'Clareza gera decisão',
    body: 'Acreditamos que pequenas e médias lojas crescem quando cada venda, custo e margem ficam visíveis na hora.',
  },
  {
    icon: Globe,
    title: 'Gestão como sistema único',
    body: 'Conectamos prateleira, caixa e cobranças pendentes para que nenhuma informação se perca em cadernos soltos.',
  },
  {
    icon: ArrowUpRight,
    title: 'Ritmo acima de planilhas',
    body: 'Comece com a sua conta e configure a loja em segundos — do primeiro produto cadastrado ao fechamento mensal.',
  },
] as const;

const GUIDES = [
  {
    title: 'Como sair do caderno e organizar o estoque mínimo da sua loja em 15 minutos',
    category: 'Operação',
    readTime: '4 min',
    summary: 'Passo a passo direto para cadastrar os 20 produtos de maior giro e definir alertas antes de faltar mercadoria.',
    steps: [
      'Comece pelos itens que vendem todos os dias — não tente cadastrar toda a prateleira de uma vez.',
      'Defina o estoque mínimo para cobrir pelo menos 3 a 5 dias de vendas até a chegada do fornecedor.',
      'Registe preço de custo e preço de venda desde o início para visualizar a margem real em cada saída.',
    ],
  },
  {
    title: 'Separando o caixa do negócio das contas pessoais para enxergar o lucro real',
    category: 'Finanças',
    readTime: '6 min',
    summary: 'Como evitar que retiradas do dia a dia mascarem a rentabilidade da loja no fechamento do mês.',
    steps: [
      'Registe toda retirada pessoal como uma despesa identificada na categoria Retirada / Pró-labore.',
      'Separe os recebimentos por canal (Dinheiro, M-Pesa, Transferência) para conferir o saldo físico ao final do turno.',
      'Compare entradas e despesas semanais nos relatórios antes de decidir novas compras de estoque.',
    ],
  },
  {
    title: 'Alertas de reposição e controle de fiados sem perder clientes fiéis',
    category: 'Estratégia',
    readTime: '5 min',
    summary: 'Organize limites e datas de vencimento claras para reduzir atrasos sem desgastar a relação com o cliente.',
    steps: [
      'Registe imediatamente o nome, contacto, valor e data de vencimento ao conceder crédito no balcão.',
      'Ao marcar uma dívida como paga, confirme que a entrada entrou no fluxo de caixa do dia.',
      'Acompanhe em paralelo as suas contas a pagar a fornecedores para evitar descasamento de caixa.',
    ],
  },
] as const;

const PANEL_SAMPLE = {
  storeName: 'Painel Gestão de Negócio',
  segmentLabel: 'Mercearia Central',
  sales: 48500,
  expenses: 19200,
  receivable: 4200,
  weeklySales: [5200, 6800, 5900, 7400, 8900, 9100, 5200],
  items: [
    { name: 'Arroz 25kg', qty: 24, min: 8, max: 30 },
    { name: 'Óleo Alimentar 5L', qty: 3, min: 6, max: 20 },
    { name: 'Açúcar Branco 1kg', qty: 18, min: 10, max: 40 },
  ],
  entries: [
    { label: 'Vendas do balcão', type: 'income' as const, amount: 6450, method: 'M-Pesa' },
    { label: 'Reposição de bebidas', type: 'expense' as const, amount: 3100, method: 'Transferência' },
    { label: 'Dívida quitada — Carlos M.', type: 'income' as const, amount: 1800, method: 'Dinheiro' },
  ],
  aiPrompt: 'Vendi 2x Arroz 25kg por M-Pesa',
  aiReply: 'Venda registrada. Estoque de Arroz atualizado para 22 un e receita adicionada ao caixa do dia.',
  aiTag: 'Venda e estoque atualizados',
  desc: 'Cada venda no balcão atualiza o estoque, o fluxo de caixa e o lucro líquido no mesmo instante.',
};

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const WEEK_DAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

function normalizeCurrencyValue(raw?: string): string {
  if (!raw) return CURRENCIES[0].value;
  const exact = CURRENCIES.find((c) => c.value === raw);
  if (exact) return exact.value;
  const upper = raw.toUpperCase();
  if (upper === 'MT' || upper === 'MZN') return 'MT (Meticais)';
  if (upper === 'KZ' || upper === 'AOA') return 'KZ (Kwanzas)';
  if (upper === 'BRL' || upper.includes('REAL')) return 'R$ (Real)';
  if (upper === 'USD' || upper.includes('DÓLAR') || upper.includes('DOLAR')) return '$ (Dólar)';
  if (upper === 'EUR' || upper.includes('EURO')) return '€ (Euro)';
  return CURRENCIES[0].value;
}

function formatPreviewMoney(amount: number, symbol: string): string {
  const rounded = Math.round(amount);
  const formatted = rounded.toLocaleString('pt-PT', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  if (symbol === 'R$' || symbol === '$' || symbol === '€') {
    return `${symbol} ${formatted}`;
  }
  return `${formatted} ${symbol}`;
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({
  isDarkMode,
  initialStoreName = '',
  initialCurrency = 'MT (Meticais)',
  initialTaxRate = 0,
  isAuthenticated = false,
  onComplete,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [previewTab, setPreviewTab] = useState<PreviewTab>('resumo');
  const [activeCapability, setActiveCapability] = useState<CapabilityIndex>('001');
  const [activeGuideIndex, setActiveGuideIndex] = useState<number | null>(null);

  const normalizedCurrency = useMemo(
    () => normalizeCurrencyValue(initialCurrency),
    [initialCurrency]
  );

  const currencyMeta = useMemo(
    () => CURRENCIES.find((c) => c.value === normalizedCurrency) || CURRENCIES[0],
    [normalizedCurrency]
  );

  const netProfit = PANEL_SAMPLE.sales - PANEL_SAMPLE.expenses;
  const maxWeeklySale = Math.max(...PANEL_SAMPLE.weeklySales, 1);

  const enterAnim = (delay: number) =>
    prefersReducedMotion
      ? { initial: { opacity: 1 }, animate: { opacity: 1 } }
      : {
          initial: { opacity: 0, y: 12 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.45, delay, ease: EASE_OUT },
        };

  const handleStartOnboarding = () => {
    onComplete({
      storeName: initialStoreName.trim() || 'Minha Loja',
      segment: 'Mercearia / Mini-mercado',
      currency: normalizedCurrency,
      taxRate: initialTaxRate || 0,
      openAuthAfter: !isAuthenticated,
    });
  };

  const selectedCapability = CAPABILITIES.find((c) => c.code === activeCapability) || CAPABILITIES[0];

  return (
    <motion.div
      id="onboarding-top"
      key="onboarding-screen"
      initial={false}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
      transition={{ duration: prefersReducedMotion ? 0.15 : 0.24, ease: EASE_OUT }}
      className={`min-h-[100dvh] w-full flex flex-col overflow-x-clip ${
        isDarkMode ? 'dark bg-[#0B0E14] text-zinc-100' : 'bg-white text-black'
      }`}
    >
      {/* TRANSPARENT STICKY HEADER (NO BACKGROUND, NO DIVIDER LINE) */}
      <header className="sticky top-0 z-40 h-[68px] w-full bg-transparent backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full px-5 sm:px-8 flex items-center justify-between gap-8">
          <a
            href="#onboarding-top"
            className="flex items-center gap-3 whitespace-nowrap shrink-0 text-black dark:text-white"
          >
            <img
              src="/logo.png"
              alt="Gestão de Negócio"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-[8px] object-contain bg-white shrink-0"
            />
            <span className="text-lg sm:text-xl font-bold tracking-[-0.025em] whitespace-nowrap shrink-0">
              Gestão de Negócio
            </span>
          </a>

          <div className="flex items-center gap-6 sm:gap-8 shrink-0">
            <nav className="hidden md:flex items-center gap-7 text-[15px] font-bold text-black dark:text-white">
              <a href="#previa" className="hover:opacity-70 hover:underline underline-offset-4 transition-all whitespace-nowrap shrink-0">
                Prévia
              </a>
              <a href="#plataforma" className="hover:opacity-70 hover:underline underline-offset-4 transition-all whitespace-nowrap shrink-0">
                Plataforma
              </a>
              <a href="#recursos" className="hover:opacity-70 hover:underline underline-offset-4 transition-all whitespace-nowrap shrink-0">
                Princípios
              </a>
              <a href="#impacto" className="hover:opacity-70 hover:underline underline-offset-4 transition-all whitespace-nowrap shrink-0">
                Impacto
              </a>
            </nav>

            <button
              type="button"
              onClick={handleStartOnboarding}
              className="group bg-transparent rounded-[8px] px-1.5 py-1.5 text-[15px] font-bold text-black dark:text-white inline-flex items-center gap-1.5 hover:opacity-80 transition-opacity whitespace-nowrap shrink-0"
            >
              <span>{isAuthenticated ? 'Abrir painel' : 'Começar agora'}</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-200 ease-out group-hover:translate-x-1.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full -mt-[68px]">
        {/* SECTION 1: LIGHT SKY-TO-YELLOW HERO + VERTICALLY ALIGNED 5PX PURE-BLACK MOCKUP */}
        <section className="relative w-full">
          {/* Sky-to-Soft-Yellow Atmospheric Gradient Extending Down to the Mockup Base */}
          <div
            aria-hidden="true"
            className={`absolute inset-0 pointer-events-none ${
              isDarkMode
                ? 'bg-[linear-gradient(180deg,#132945_0%,#152130_44%,#221F14_82%,#0B0E14_100%)]'
                : 'bg-[linear-gradient(180deg,#CFE8FF_0%,#E3F1FF_38%,#FFF6D8_76%,#FEF4C7_93%,#FFFFFF_100%)]'
            }`}
          />

          <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-8 pt-[112px] sm:pt-[140px] pb-4 flex flex-col items-center">
            {/* Editorial Display Headline & Description */}
            <motion.div {...enterAnim(0.02)} className="w-full text-center flex flex-col items-center gap-4 max-w-4xl">
              <h1
                className="text-[2.45rem] sm:text-[4rem] lg:text-[4.85rem] leading-[0.98] tracking-[-0.04em] text-black dark:text-white"
                style={{ textWrap: 'balance' }}
              >
                <span className="font-medium block">Clareza financeira,</span>
                <span className="font-serif font-normal block mt-1">feita para o seu negócio.</span>
              </h1>
              <p className="font-serif text-base sm:text-xl leading-[1.35] tracking-[-0.015em] text-black/80 dark:text-zinc-300 max-w-3xl">
                Acompanhe o estoque, organize o caixa e reduza perdas — com precisão e controle desde o primeiro dia.
              </p>
            </motion.div>

            {/* DUPLA VISÃO PC + CELULAR FIXA E SEM ANIMAÇÕES (BORDAS DE 3PX COM O CELULAR CRUZANDO AS LINHAS DO PC) */}
            <div
              id="previa"
              className="relative w-full max-w-5xl mt-6 mb-4 md:mb-12 md:pr-6 lg:pr-10"
            >
              {/* Mockup Principal: Visão Fixa de PC mesmo no Celular (Borda 3px) */}
              <div className="w-full bg-white dark:bg-[#0F131C] border-[3px] border-[#000000] dark:border-white rounded-[14px] sm:rounded-[18px] shadow-[0_32px_90px_-36px_rgba(15,23,42,0.22)] dark:shadow-[0_40px_100px_-36px_rgba(0,0,0,0.85)] overflow-hidden pb-6 md:pb-0">
                {/* Barra Superior Fixa estilo Janela de PC */}
                <div className="px-2.5 sm:px-6 py-2 sm:py-3 border-b border-[#DBE0EC] dark:border-white/[0.1] bg-[#F6F8FB] dark:bg-[#141925] flex items-center justify-between gap-2 sm:gap-3">
                  <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
                    <div className="flex items-center gap-1 sm:gap-1.5 shrink-0" aria-hidden="true">
                      <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-black/25 dark:bg-white/25" />
                      <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-black/25 dark:bg-white/25" />
                      <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-black/25 dark:bg-white/25" />
                    </div>
                    <span className="text-[10px] sm:text-sm font-bold truncate text-black dark:text-white">
                      {PANEL_SAMPLE.storeName}
                    </span>
                    <span className="text-[#6C6C6C] dark:text-zinc-600 hidden sm:inline" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono text-xs text-[#6C6C6C] dark:text-zinc-400 hidden sm:inline whitespace-nowrap">
                      {PANEL_SAMPLE.segmentLabel}
                    </span>
                  </div>

                  <div
                    role="tablist"
                    aria-label="Alternar prévia do painel"
                    className="inline-flex items-center gap-0.5 sm:gap-1 p-0.5 sm:p-1 rounded-[7px] sm:rounded-[8px] border border-[#DBE0EC] dark:border-white/[0.1] bg-white dark:bg-[#0B0E14] shrink-0"
                  >
                    {PREVIEW_TABS.map((tab) => {
                      const active = previewTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          role="tab"
                          aria-selected={active}
                          type="button"
                          onClick={() => setPreviewTab(tab.id)}
                          className={`px-1.5 sm:px-3.5 py-0.5 sm:py-1.5 rounded-[5px] sm:rounded-[6px] font-mono text-[9px] sm:text-xs font-semibold whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-[#CFE8FF] text-black'
                              : 'text-[#6C6C6C] dark:text-zinc-400 hover:text-black dark:hover:text-white'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Layout Horizontal Fixo de 2 Colunas (Tela de PC fixa tanto no Celular quanto no Desktop) */}
                <div className="grid grid-cols-[0.37fr_0.63fr] divide-x divide-[#DBE0EC] dark:divide-white/[0.08]">
                  {/* Coluna Esquerda: Assistente do Negócio */}
                  <div className="p-2.5 sm:p-6 flex flex-col justify-between gap-2.5 sm:gap-5 min-w-0">
                    <div className="flex flex-col gap-2 sm:gap-4">
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1 sm:gap-2 text-[9px] sm:text-xs font-mono font-semibold text-black dark:text-white min-w-0">
                          <Sparkles className="w-2.5 h-2.5 sm:w-4 sm:h-4 shrink-0" />
                          <span className="truncate">Assistente</span>
                        </div>
                        <span className="font-mono text-[8px] sm:text-[11px] text-[#6C6C6C] dark:text-zinc-400 hidden sm:inline">
                          Computador
                        </span>
                      </div>

                      <div className="flex flex-col gap-1.5 sm:gap-3">
                        <div className="self-end max-w-[95%] sm:max-w-[90%] px-2 sm:px-3 py-1 sm:py-2 rounded-[6px] sm:rounded-[8px] bg-[#CFE8FF] dark:bg-[#CFE8FF]/20 text-[8.5px] sm:text-[13px] leading-snug font-medium text-black dark:text-zinc-100">
                          {PANEL_SAMPLE.aiPrompt}
                        </div>

                        <div className="p-2 sm:p-3.5 rounded-[6px] sm:rounded-[8px] bg-[#F8FAFC] dark:bg-[#0B0E14] flex flex-col gap-1 sm:gap-1.5 border border-[#DBE0EC]/70 dark:border-white/[0.06]">
                          <div className="flex items-center gap-1 font-mono text-[8px] sm:text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 shrink-0" />
                            <span className="truncate">{PANEL_SAMPLE.aiTag}</span>
                          </div>
                          <p className="font-serif text-[8.5px] sm:text-sm leading-snug sm:leading-relaxed text-black/80 dark:text-zinc-300 line-clamp-3 sm:line-clamp-none">
                            {PANEL_SAMPLE.aiReply}
                          </p>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleStartOnboarding}
                      className="w-full px-2 sm:px-3.5 py-1.5 sm:py-2.5 rounded-[6px] sm:rounded-[8px] bg-[#CFE8FF] hover:bg-[#BBE0FF] text-[8.5px] sm:text-xs font-mono font-bold flex items-center justify-between gap-1 sm:gap-2 text-black text-left"
                    >
                      <span className="truncate">Abrir painel</span>
                      <ArrowRight className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 shrink-0" />
                    </button>
                  </div>

                  {/* Coluna Direita: Painel de Métricas e Gráfico */}
                  <div className="p-2.5 sm:p-6 md:pr-52 lg:pr-56 min-h-[180px] sm:min-h-[330px] flex flex-col justify-between gap-2.5 sm:gap-5 min-w-0">
                    {previewTab === 'resumo' && (
                      <div className="flex flex-col gap-2 sm:gap-5">
                        <div className="grid grid-cols-3 gap-1 sm:gap-3 border-b border-[#DBE0EC] dark:border-white/[0.08] pb-2 sm:pb-4">
                          <div className="p-1.5 sm:p-3 rounded-[6px] sm:rounded-[8px] bg-[#F8FAFC] dark:bg-[#0B0E14] flex flex-col gap-0.5 sm:gap-1 min-w-0">
                            <span className="font-mono text-[8px] sm:text-[11px] text-[#6C6C6C] dark:text-zinc-400 truncate">
                              Vendas
                            </span>
                            <span className="text-[9.5px] sm:text-lg font-medium font-mono tabular-nums tracking-tight truncate text-black dark:text-white">
                              {formatPreviewMoney(PANEL_SAMPLE.sales, currencyMeta.symbol)}
                            </span>
                          </div>
                          <div className="p-1.5 sm:p-3 rounded-[6px] sm:rounded-[8px] bg-[#F8FAFC] dark:bg-[#0B0E14] flex flex-col gap-0.5 sm:gap-1 min-w-0">
                            <span className="font-mono text-[8px] sm:text-[11px] text-[#6C6C6C] dark:text-zinc-400 truncate">
                              Despesas
                            </span>
                            <span className="text-[9.5px] sm:text-lg font-medium font-mono tabular-nums tracking-tight truncate text-[#6C6C6C] dark:text-zinc-300">
                              {formatPreviewMoney(PANEL_SAMPLE.expenses, currencyMeta.symbol)}
                            </span>
                          </div>
                          <div className="p-1.5 sm:p-3 rounded-[6px] sm:rounded-[8px] bg-[#F8FAFC] dark:bg-[#0B0E14] flex flex-col gap-0.5 sm:gap-1 min-w-0">
                            <span className="font-mono text-[8px] sm:text-[11px] text-[#6C6C6C] dark:text-zinc-400 truncate">
                              Lucro
                            </span>
                            <span className="text-[9.5px] sm:text-lg font-medium font-mono tabular-nums tracking-tight truncate text-emerald-700 dark:text-emerald-400">
                              {formatPreviewMoney(netProfit, currencyMeta.symbol)}
                            </span>
                          </div>
                        </div>

                        <div className="p-2 sm:p-4 rounded-[6px] sm:rounded-[8px] bg-[#F8FAFC] dark:bg-[#0B0E14] flex flex-col gap-1.5 sm:gap-3">
                          <div className="flex items-center justify-between gap-2 text-[8.5px] sm:text-xs">
                            <span className="font-semibold text-black dark:text-zinc-200 truncate">
                              Movimento da semana
                            </span>
                            <span className="font-mono text-[8px] sm:text-[11px] text-[#6C6C6C] dark:text-zinc-400 whitespace-nowrap hidden sm:inline">
                              A receber: {formatPreviewMoney(PANEL_SAMPLE.receivable, currencyMeta.symbol)}
                            </span>
                          </div>
                          <div className="h-12 sm:h-28 flex items-end gap-1 sm:gap-2.5 pt-1 sm:pt-2">
                            {PANEL_SAMPLE.weeklySales.map((val, idx) => {
                              const heightPct = Math.max(18, Math.round((val / maxWeeklySale) * 100));
                              const isPeak = val === maxWeeklySale;
                              return (
                                <div key={WEEK_DAYS[idx]} className="flex-1 h-full flex flex-col items-center justify-end gap-1">
                                  <div className="w-full flex-1 flex items-end">
                                    <div
                                      style={{ height: `${heightPct}%` }}
                                      className={`w-full rounded-t-[2px] sm:rounded-t-[4px] ${
                                        isPeak
                                          ? 'bg-emerald-500 dark:bg-emerald-400'
                                          : 'bg-[#6CB8FF] dark:bg-[#CFE8FF]/50'
                                      }`}
                                    />
                                  </div>
                                  <span className="font-mono text-[7.5px] sm:text-[10px] text-[#6C6C6C] dark:text-zinc-400">
                                    {WEEK_DAYS[idx]}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}

                    {previewTab === 'estoque' && (
                      <div className="flex flex-col gap-1.5 sm:gap-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[9px] sm:text-xs font-semibold text-black dark:text-zinc-200 truncate">
                            Destaques do estoque
                          </span>
                          <span className="font-mono text-[8px] sm:text-[11px] text-amber-700 dark:text-amber-400 flex items-center gap-1 whitespace-nowrap">
                            <AlertTriangle className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 shrink-0" />
                            <span>1 alerta</span>
                          </span>
                        </div>
                        <div className="flex flex-col gap-1 sm:gap-2">
                          {PANEL_SAMPLE.items.map((item) => {
                            const isLow = item.qty <= item.min;
                            return (
                              <div
                                key={item.name}
                                className="p-1.5 sm:p-3 rounded-[6px] sm:rounded-[8px] bg-[#F8FAFC] dark:bg-[#0B0E14] flex items-center justify-between gap-2 text-[9px] sm:text-xs"
                              >
                                <div className="flex flex-col min-w-0">
                                  <span className="font-medium truncate text-black dark:text-white">
                                    {item.name}
                                  </span>
                                  <span className="font-mono text-[8px] sm:text-[11px] text-[#6C6C6C] dark:text-zinc-400 hidden sm:inline">
                                    Mínimo configurado: {item.min} un
                                  </span>
                                </div>
                                <span
                                  className={`font-mono font-medium tabular-nums whitespace-nowrap ${
                                    isLow
                                      ? 'text-amber-700 dark:text-amber-400'
                                      : 'text-black dark:text-zinc-200'
                                  }`}
                                >
                                  {item.qty} un {isLow ? '· Repor' : '· OK'}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {previewTab === 'caixa' && (
                      <div className="flex flex-col gap-1.5 sm:gap-3">
                        <span className="text-[9px] sm:text-xs font-semibold text-black dark:text-zinc-200">
                          Últimas movimentações
                        </span>
                        <div className="flex flex-col gap-1 sm:gap-2">
                          {PANEL_SAMPLE.entries.map((ent, idx) => (
                            <div
                              key={idx}
                              className="p-1.5 sm:p-3 rounded-[6px] sm:rounded-[8px] bg-[#F8FAFC] dark:bg-[#0B0E14] flex items-center justify-between gap-2 text-[9px] sm:text-xs"
                            >
                              <div className="flex flex-col min-w-0">
                                <span className="font-medium truncate text-black dark:text-white">
                                  {ent.label}
                                </span>
                                <span className="font-mono text-[8px] sm:text-[11px] text-[#6C6C6C] dark:text-zinc-400">
                                  {ent.method}
                                </span>
                              </div>
                              <span
                                className={`font-mono font-medium tabular-nums whitespace-nowrap ${
                                  ent.type === 'income'
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-[#6C6C6C] dark:text-zinc-300'
                                }`}
                              >
                                {ent.type === 'income' ? '+' : '-'}
                                {formatPreviewMoney(ent.amount, currencyMeta.symbol)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="pt-1.5 sm:pt-3 border-t border-[#DBE0EC] dark:border-white/[0.08] flex items-center justify-between gap-2 font-mono text-[8px] sm:text-[11px] text-[#6C6C6C] dark:text-zinc-400">
                      <span className="truncate">{PANEL_SAMPLE.desc}</span>
                      <span className="text-black dark:text-white whitespace-nowrap shrink-0 hidden sm:inline">
                        Pronto para uso
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Mockup Secundário Sobreposto: Visão de Celular (Borda 3px cruzando as linhas do mockup de PC) */}
              <div
                aria-label="Prévia na visão de celular"
                className="relative z-20 -mt-9 ml-auto mr-1.5 w-[58%] max-w-[235px] md:mt-0 md:ml-0 md:mr-0 md:w-[232px] lg:w-[248px] md:max-w-none md:absolute md:right-0 lg:right-0 md:-bottom-7 bg-white dark:bg-[#0B0E14] border-[3px] border-[#000000] dark:border-white rounded-[22px] sm:rounded-[26px] shadow-[0_24px_60px_-14px_rgba(15,23,42,0.38)] dark:shadow-[0_28px_70px_-14px_rgba(0,0,0,0.9)] overflow-hidden"
              >
                {/* Barra superior do telemóvel */}
                <div className="pt-1.5 sm:pt-2 pb-1 px-3 sm:px-4 flex items-center justify-between text-[9px] sm:text-[10px] font-mono text-black/60 dark:text-zinc-400">
                  <span className="tabular-nums">09:41</span>
                  <span aria-hidden="true" className="w-12 sm:w-14 h-1 sm:h-1.5 rounded-full bg-black/85 dark:bg-white/80" />
                  <span className="text-[8px] sm:text-[9px] font-bold">4G</span>
                </div>

                {/* Topo do app móvel igual ao real (Logo à esquerda, Avatar + Menu à direita) */}
                <div className="px-2.5 sm:px-3 py-1 sm:py-1.5 border-b border-gray-100 dark:border-zinc-800 flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <img
                      src="/logo.png"
                      alt="Gestão"
                      referrerPolicy="no-referrer"
                      className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded object-contain"
                    />
                    <span className="text-[11px] sm:text-xs font-bold text-black dark:text-white tracking-tight">
                      Gestão
                    </span>
                  </div>
                  <div className="flex items-center gap-1 sm:gap-1.5">
                    <span
                      aria-hidden="true"
                      className="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-blue-600 text-white text-[8px] sm:text-[9px] font-bold flex items-center justify-center"
                    >
                      GN
                    </span>
                    <Menu className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-black dark:text-white" />
                  </div>
                </div>

                {/* Conteúdo estático sincronizado com a aba ativa */}
                <div className="p-2.5 sm:p-3 flex flex-col gap-2 sm:gap-2.5 bg-gray-50/70 dark:bg-zinc-950/60">
                  {/* Cartão Saldo em caixa */}
                  <div className="rounded-lg sm:rounded-xl bg-blue-700 text-white p-2.5 sm:p-3 flex flex-col gap-0.5">
                    <span className="text-[9px] sm:text-[10px] text-blue-100">Saldo em caixa</span>
                    <span className="text-sm sm:text-lg font-bold tracking-tight tabular-nums">
                      {formatPreviewMoney(netProfit, currencyMeta.symbol)}
                    </span>
                    <span className="text-[9px] sm:text-[10px] text-blue-100">Entrou mais do que saiu</span>
                  </div>

                  {previewTab === 'resumo' && (
                    <>
                      {/* Carrossel horizontal simulado no telemóvel */}
                      <div className="flex gap-1.5 sm:gap-2 overflow-hidden">
                        <div className="w-[66%] shrink-0 rounded-lg border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-1.5 sm:p-2 flex flex-col gap-0.5">
                          <span className="text-[9px] sm:text-[10px] text-gray-500 dark:text-gray-400">Entradas</span>
                          <span className="text-[11px] sm:text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                            {formatPreviewMoney(PANEL_SAMPLE.sales, currencyMeta.symbol)}
                          </span>
                        </div>
                        <div className="w-[50%] shrink-0 rounded-lg border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-1.5 sm:p-2 flex flex-col gap-0.5 opacity-80">
                          <span className="text-[9px] sm:text-[10px] text-gray-500 dark:text-gray-400">Despesas</span>
                          <span className="text-[11px] sm:text-xs font-bold tabular-nums text-rose-600 dark:text-rose-400 truncate">
                            {formatPreviewMoney(PANEL_SAMPLE.expenses, currencyMeta.symbol)}
                          </span>
                        </div>
                      </div>

                      {/* Mini barras da semana no celular */}
                      <div className="rounded-lg border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-2 sm:p-2.5 flex flex-col gap-1 sm:gap-1.5">
                        <div className="flex items-center justify-between text-[9px] sm:text-[10px]">
                          <span className="font-semibold text-gray-800 dark:text-gray-200">Semana</span>
                          <span className="text-emerald-700 dark:text-emerald-400 font-medium">Entrou · Saiu</span>
                        </div>
                        <div className="h-8 sm:h-10 flex items-end gap-1 sm:gap-1.5">
                          {PANEL_SAMPLE.weeklySales.map((val, idx) => {
                            const h = Math.max(22, Math.round((val / maxWeeklySale) * 100));
                            const expH = Math.max(15, Math.round(h * 0.42));
                            return (
                              <div key={WEEK_DAYS[idx]} className="flex-1 h-full flex items-end justify-center gap-0.5">
                                <span style={{ height: `${h}%` }} className="w-1 sm:w-1.5 rounded-t-[2px] bg-emerald-500" />
                                <span style={{ height: `${expH}%` }} className="w-1 sm:w-1.5 rounded-t-[2px] bg-rose-500" />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  )}

                  {previewTab === 'estoque' && (
                    <div className="rounded-lg border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-2 sm:p-2.5 flex flex-col gap-1.5">
                      <span className="text-[9px] sm:text-[10px] font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        Stock a acabar
                      </span>
                      {PANEL_SAMPLE.items.slice(0, 2).map((item) => (
                        <div key={item.name} className="flex items-center justify-between text-[9px] sm:text-[10px] gap-2">
                          <span className="truncate text-gray-800 dark:text-gray-200 font-medium">{item.name}</span>
                          <span className="tabular-nums font-bold text-gray-600 dark:text-gray-400 shrink-0">
                            {item.qty} un
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {previewTab === 'caixa' && (
                    <div className="rounded-lg border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-2 sm:p-2.5 flex flex-col gap-1.5">
                      <span className="text-[9px] sm:text-[10px] font-semibold text-gray-800 dark:text-gray-200">
                        Últimas entradas
                      </span>
                      {PANEL_SAMPLE.entries.slice(0, 2).map((ent, idx) => (
                        <div key={idx} className="flex items-center justify-between text-[9px] sm:text-[10px] gap-2">
                          <span className="truncate text-gray-700 dark:text-gray-300">{ent.label}</span>
                          <span
                            className={`tabular-nums font-bold shrink-0 ${
                              ent.type === 'income'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {ent.type === 'income' ? '+' : '-'}
                            {formatPreviewMoney(ent.amount, currencyMeta.symbol)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Indicador inferior estilo smartphone */}
                <div className="py-1 sm:py-1.5 flex justify-center bg-white dark:bg-[#0B0E14]">
                  <span aria-hidden="true" className="w-12 sm:w-16 h-1 rounded-full bg-black/20 dark:bg-white/25" />
                </div>
              </div>
            </div>

            {/* DESCRIPTION DIRECTLY BELOW MOCKUPS */}
            <motion.div
              {...enterAnim(0.2)}
              className="w-full mt-2 md:mt-4 text-center flex flex-col items-center gap-2 pt-2 pb-4 max-w-3xl"
            >
              <p className="text-base sm:text-lg font-medium tracking-[-0.015em] text-black dark:text-white">
                Do balcão ao fecho do mês, no computador e no celular.
              </p>
              <p className="font-serif text-sm sm:text-base leading-relaxed text-black/75 dark:text-zinc-300 max-w-2xl">
                Visualize vendas diárias, estoque mínimo, entradas por M-Pesa e contas a receber com precisão — sem planilhas manuais nem cálculos no papel.
              </p>
            </motion.div>
          </div>

          {/* EDGE-TO-EDGE SOFT YELLOW BAND WITH EDITORIAL COMMERCE DRAWINGS (NO BORDER LINES) */}
          <div className="relative z-10 w-full py-10 sm:py-14 px-4 sm:px-8 bg-[linear-gradient(180deg,rgba(255,255,255,0)_0%,#FEF9DC_20%,#FEF4C3_55%,#FEF9DC_84%,#FFFFFF_100%)] dark:bg-[linear-gradient(180deg,rgba(11,14,20,0)_0%,#1D1B10_25%,#262211_55%,#1D1B10_82%,#0B0E14_100%)]">
            <div className="w-full grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
              {/* Drawing 1: Prateleira & Estoque */}
              <div className="rounded-[12px] bg-white/70 dark:bg-white/[0.04] p-5 sm:p-6 flex flex-col justify-between gap-5">
                <div className="flex items-center justify-between">
                  <Package className="w-5 h-5 text-black dark:text-white" strokeWidth={1.5} />
                  <span className="font-mono text-[11px] text-[#6C6C6C] dark:text-zinc-400">01</span>
                </div>
                <div aria-hidden="true" className="h-16 flex flex-col justify-end gap-2">
                  <div className="flex items-end gap-2">
                    <div className="w-8 h-9 rounded-[4px] bg-[#CFE8FF]" />
                    <div className="w-10 h-12 rounded-[4px] bg-black/85 dark:bg-white/80" />
                    <div className="flex-1 h-6 rounded-[4px] bg-[#CFE8FF]/70" />
                  </div>
                  <div className="w-full h-[1.5px] bg-black/20 dark:bg-white/20" />
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs sm:text-sm font-medium text-black dark:text-white">Controle de prateleira</span>
                  <span className="font-serif text-xs text-black/70 dark:text-zinc-400">Reposição antes da falta</span>
                </div>
              </div>

              {/* Drawing 2: Ritmo de Vendas */}
              <div className="rounded-[12px] bg-white/70 dark:bg-white/[0.04] p-5 sm:p-6 flex flex-col justify-between gap-5">
                <div className="flex items-center justify-between">
                  <TrendingUp className="w-5 h-5 text-black dark:text-white" strokeWidth={1.5} />
                  <span className="font-mono text-[11px] text-[#6C6C6C] dark:text-zinc-400">02</span>
                </div>
                <div aria-hidden="true" className="h-16 flex items-end gap-1.5 pt-2">
                  <div className="flex-1 h-5 rounded-t-[3px] bg-[#CFE8FF]" />
                  <div className="flex-1 h-8 rounded-t-[3px] bg-[#CFE8FF]" />
                  <div className="flex-1 h-6 rounded-t-[3px] bg-[#CFE8FF]/80" />
                  <div className="flex-1 h-11 rounded-t-[3px] bg-[#6CB8FF]" />
                  <div className="flex-1 h-14 rounded-t-[3px] bg-black/85 dark:bg-white/80" />
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs sm:text-sm font-medium text-black dark:text-white">Curva de receitas</span>
                  <span className="font-serif text-xs text-black/70 dark:text-zinc-400">Crescimento dia após dia</span>
                </div>
              </div>

              {/* Drawing 3: Fluxo de Caixa */}
              <div className="rounded-[12px] bg-white/70 dark:bg-white/[0.04] p-5 sm:p-6 flex flex-col justify-between gap-5">
                <div className="flex items-center justify-between">
                  <Wallet className="w-5 h-5 text-black dark:text-white" strokeWidth={1.5} />
                  <span className="font-mono text-[11px] text-[#6C6C6C] dark:text-zinc-400">03</span>
                </div>
                <div aria-hidden="true" className="h-16 flex flex-col justify-center gap-2">
                  <div className="flex items-center gap-2">
                    <div className="h-3.5 w-3/4 rounded-[4px] bg-[#CFE8FF]" />
                    <div className="h-3.5 flex-1 rounded-[4px] bg-black/15 dark:bg-white/15" />
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-3.5 w-1/2 rounded-[4px] bg-black/85 dark:bg-white/80" />
                    <div className="h-3.5 flex-1 rounded-[4px] bg-[#CFE8FF]/60" />
                  </div>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs sm:text-sm font-medium text-black dark:text-white">Entradas e despesas</span>
                  <span className="font-serif text-xs text-black/70 dark:text-zinc-400">Saldo líquido sem desvios</span>
                </div>
              </div>

              {/* Drawing 4: Fecho & Relatórios */}
              <div className="rounded-[12px] bg-white/70 dark:bg-white/[0.04] p-5 sm:p-6 flex flex-col justify-between gap-5">
                <div className="flex items-center justify-between">
                  <BarChart3 className="w-5 h-5 text-black dark:text-white" strokeWidth={1.5} />
                  <span className="font-mono text-[11px] text-[#6C6C6C] dark:text-zinc-400">04</span>
                </div>
                <div aria-hidden="true" className="h-16 flex flex-col justify-center gap-2">
                  <div className="w-full h-7 rounded-[6px] bg-[#CFE8FF]/80 flex items-center px-2.5 gap-2">
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-black dark:bg-white shrink-0" />
                    <span className="h-1.5 flex-1 rounded-[2px] bg-black/25 dark:bg-white/30" />
                  </div>
                  <div className="w-4/5 h-5 rounded-[6px] bg-black/85 dark:bg-white/80" />
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs sm:text-sm font-medium text-black dark:text-white">Resumo executivo</span>
                  <span className="font-serif text-xs text-black/70 dark:text-zinc-400">Decisões em segundos</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: NUMBERED CAPABILITIES (001 - 004, NO DIVIDER LINES) */}
        <section id="plataforma" className="max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24">
          <h2
            className="text-3xl sm:text-4xl lg:text-[2.75rem] font-medium tracking-[-0.03em] leading-[1.05] text-center max-w-2xl mx-auto mb-12 sm:mb-16 text-black dark:text-white"
            style={{ textWrap: 'balance' }}
          >
            Tudo o que precisa para controlar, prever e agir.
          </h2>

          <div className="grid grid-cols-1 lg:grid-cols-[0.92fr_1.08fr] gap-8 lg:gap-12 items-stretch">
            {/* Left Showcase Card */}
            <div className="bg-[#F6F8FB] dark:bg-[#121620] border border-[#DBE0EC] dark:border-white/[0.1] rounded-[12px] p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="flex items-center justify-between font-mono text-xs text-[#6C6C6C] dark:text-zinc-400">
                <span>Módulo {selectedCapability.code}</span>
                <span>{selectedCapability.metricLabel}</span>
              </div>

              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={selectedCapability.code}
                  initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.2, ease: EASE_OUT }}
                  className="bg-white dark:bg-[#0B0E14] border border-[#DBE0EC] dark:border-white/[0.1] rounded-[8px] p-5 sm:p-6 flex flex-col gap-4"
                >
                  <div className="flex items-center justify-between border-b border-[#DBE0EC] dark:border-white/[0.08] pb-3">
                    <span className="text-sm font-medium text-black dark:text-white">
                      {PANEL_SAMPLE.segmentLabel} · {selectedCapability.title}
                    </span>
                    <span className="font-mono text-xs text-[#6C6C6C] dark:text-zinc-400 tabular-nums">
                      {selectedCapability.code}
                    </span>
                  </div>

                  {selectedCapability.code === '001' && (
                    <div className="flex flex-col gap-3">
                      {PANEL_SAMPLE.items.map((item) => (
                        <div key={item.name} className="flex items-center justify-between gap-4 text-xs">
                          <span className="font-medium text-black dark:text-zinc-200 truncate">{item.name}</span>
                          <span className="font-mono tabular-nums text-[#6C6C6C] dark:text-zinc-400 whitespace-nowrap">
                            {item.qty} / {item.max} un
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {selectedCapability.code === '002' && (
                    <div className="flex flex-col gap-3">
                      {PANEL_SAMPLE.entries.map((entry, i) => (
                        <div key={i} className="flex items-center justify-between gap-4 text-xs">
                          <span className="font-medium text-black dark:text-zinc-200 truncate">{entry.label}</span>
                          <span
                            className={`font-mono tabular-nums whitespace-nowrap ${
                              entry.type === 'income' ? 'text-emerald-700 dark:text-emerald-400' : 'text-[#6C6C6C] dark:text-zinc-400'
                            }`}
                          >
                            {entry.type === 'income' ? '+' : '-'}
                            {formatPreviewMoney(entry.amount, currencyMeta.symbol)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {selectedCapability.code === '003' && (
                    <div className="flex flex-col gap-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-[#6C6C6C] dark:text-zinc-400">Clientes a receber</span>
                        <span className="font-mono font-medium tabular-nums text-black dark:text-white">
                          {formatPreviewMoney(PANEL_SAMPLE.receivable, currencyMeta.symbol)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[#6C6C6C] dark:text-zinc-400">Margem líquida atual</span>
                        <span className="font-mono font-medium tabular-nums text-emerald-700 dark:text-emerald-400">
                          {formatPreviewMoney(netProfit, currencyMeta.symbol)}
                        </span>
                      </div>
                    </div>
                  )}

                  {selectedCapability.code === '004' && (
                    <div className="flex flex-col gap-2 text-xs">
                      <span className="font-mono text-[#6C6C6C] dark:text-zinc-400">Comando rápido</span>
                      <span className="font-medium text-black dark:text-white">&ldquo;{PANEL_SAMPLE.aiPrompt}&rdquo;</span>
                      <span className="font-serif text-sm text-[#6C6C6C] dark:text-zinc-300">
                        {PANEL_SAMPLE.aiReply}
                      </span>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>

              <p className="font-serif text-sm text-[#6C6C6C] dark:text-zinc-400">
                {selectedCapability.desc}
              </p>
            </div>

            {/* Right Hairline-Divided 001..004 List */}
            <div className="flex flex-col justify-between gap-6">
              <div className="border-t border-b border-[#DBE0EC] dark:border-white/[0.1] divide-y divide-[#DBE0EC] dark:divide-white/[0.1]">
                {CAPABILITIES.map((cap) => {
                  const isActive = activeCapability === cap.code;
                  return (
                    <button
                      key={cap.code}
                      type="button"
                      onClick={() => {
                        setActiveCapability(cap.code);
                        setPreviewTab(cap.tab);
                      }}
                      className={`w-full py-5 px-4 rounded-[8px] text-left flex flex-col gap-2 transition-colors ${
                        isActive
                          ? 'bg-[#CFE8FF]/55 dark:bg-[#CFE8FF]/15'
                          : 'hover:bg-[#F6F8FB] dark:hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="w-full flex items-baseline justify-between gap-4">
                        <span className="text-xl font-medium tracking-[-0.02em] text-black dark:text-white">
                          {cap.title}
                        </span>
                        <span className="font-mono text-sm tabular-nums text-[#6C6C6C] dark:text-zinc-400">
                          {cap.code}
                        </span>
                      </div>
                      <p className="font-serif text-[17px] leading-[1.3] text-black/80 dark:text-zinc-300">
                        {cap.desc}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div>
                <button
                  type="button"
                  onClick={handleStartOnboarding}
                  className="group h-11 px-5 rounded-[8px] bg-[#CFE8FF] hover:bg-[#BBE0FF] text-black font-mono text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{isAuthenticated ? 'Abrir painel' : 'Começar agora'}</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-200 ease-out group-hover:translate-x-1" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3: EDITORIAL CONTRAST BAND ("Feito para clareza / Pensado para ação") */}
        <section id="recursos" className="relative w-full border-y border-[#DBE0EC] dark:border-white/[0.08] overflow-hidden">
          <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
            <Image
              src="/images/hero_editorial_sky_fabric.jpg"
              alt=""
              fill
              referrerPolicy="no-referrer"
              className="object-cover opacity-35 dark:opacity-15"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-white/85 via-[#F6F8FB]/75 to-white/95 dark:from-[#0B0E14]/90 dark:via-[#0F1522]/85 dark:to-[#0B0E14]/95" />
          </div>

          <div className="relative z-10 max-w-6xl mx-auto px-5 sm:px-8 py-20 sm:py-28 flex flex-col gap-16 sm:gap-20">
            <div className="text-center flex flex-col items-center">
              <h2
                className="text-[2.35rem] sm:text-[4rem] lg:text-[5rem] leading-[0.98] tracking-[-0.04em] text-black dark:text-white"
                style={{ textWrap: 'balance' }}
              >
                <span className="font-serif font-normal block">Feito para clareza</span>
                <span className="font-sans font-normal block mt-1">Pensado para ação</span>
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 border-t border-[#DBE0EC] dark:border-white/[0.12] pt-10">
              {PRINCIPLES.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="bg-white/90 dark:bg-[#111520]/90 border border-[#DBE0EC] dark:border-white/[0.1] rounded-[12px] p-6 sm:p-7 flex flex-col gap-4 shadow-xs"
                  >
                    <Icon className="w-6 h-6 text-black dark:text-white shrink-0" strokeWidth={1.6} />
                    <h3 className="text-lg font-medium tracking-[-0.02em] text-black dark:text-white">
                      {item.title}
                    </h3>
                    <p className="font-serif text-[16px] leading-[1.45] text-black/80 dark:text-zinc-300">
                      {item.body}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* SECTION 4: BLUE DUOTONE CASE STUDY SPLIT */}
        <section id="impacto" className="max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-2 border border-[#DBE0EC] dark:border-white/[0.1] rounded-[16px] items-stretch overflow-hidden bg-[#F6F8FB] dark:bg-[#10141E]">
            {/* Left Blue Duotone Photo */}
            <div className="relative min-h-[280px] sm:min-h-[380px] bg-[#CFE8FF]/50 dark:bg-[#132945]">
              <Image
                src="/images/commerce_duotone_editorial.jpg"
                alt="Comerciante analisando o estoque e registros financeiros da loja"
                fill
                referrerPolicy="no-referrer"
                className="object-cover"
              />
            </div>

            {/* Right Editorial Narrative */}
            <div className="p-7 sm:p-12 flex flex-col justify-between gap-8">
              <div className="flex flex-col gap-4">
                <span className="font-mono text-xs text-[#6C6C6C] dark:text-zinc-400">
                  Caso prático · Comércio local
                </span>
                <h2
                  className="text-2xl sm:text-3xl lg:text-4xl font-medium tracking-[-0.03em] leading-[1.06] text-black dark:text-white"
                  style={{ textWrap: 'balance' }}
                >
                  Por que lojas independentes trocam planilhas pelo Gestão de Negócio
                </h2>
                <p className="font-serif text-lg leading-[1.45] text-black/80 dark:text-zinc-300">
                  Com registros espalhados entre cadernos e mensagens, pequenos comércios perdiam visibilidade da margem real. Ao centralizar estoque, caixa e cobranças, decisões diárias passaram a levar segundos.
                </p>
              </div>

              <div className="flex flex-col gap-6">
                <div className="grid grid-cols-2 gap-4 pt-5 border-t border-[#DBE0EC] dark:border-white/[0.08]">
                  <div className="flex flex-col gap-1">
                    <span className="font-mono text-2xl font-medium tabular-nums text-black dark:text-white">
                      34%
                    </span>
                    <span className="text-xs text-[#6C6C6C] dark:text-zinc-400">
                      menos rupturas de estoque por mês
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="font-mono text-2xl font-medium tabular-nums text-black dark:text-white">
                      1 min
                    </span>
                    <span className="text-xs text-[#6C6C6C] dark:text-zinc-400">
                      para fechar o caixa diário
                    </span>
                  </div>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={handleStartOnboarding}
                    className="group h-11 px-5 rounded-[8px] bg-[#CFE8FF] hover:bg-[#BBE0FF] text-black font-mono text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Começar com minha loja</span>
                    <ArrowRight className="w-4 h-4 transition-transform duration-200 ease-out group-hover:translate-x-1" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 5: GUIDES + EDITORIAL QUOTE (NO DIVIDER LINES) */}
        <section className="max-w-6xl mx-auto px-5 sm:px-8 pb-16 sm:pb-24 flex flex-col gap-16 sm:gap-20">
          <div className="flex flex-col gap-8">
            <h2 className="text-2xl sm:text-3xl font-medium tracking-[-0.03em] text-center text-black dark:text-white">
              Guias práticos de gestão
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 border-y border-[#DBE0EC] dark:border-white/[0.1] divide-y md:divide-y-0 md:divide-x divide-[#DBE0EC] dark:divide-white/[0.1]">
              {GUIDES.map((guide, index) => (
                <button
                  key={guide.title}
                  type="button"
                  onClick={() => setActiveGuideIndex(index)}
                  className="py-6 md:px-6 first:md:pl-0 last:md:pr-0 flex flex-col justify-between gap-4 text-left group hover:bg-[#F6F8FB]/70 dark:hover:bg-white/[0.03] transition-colors rounded-[8px]"
                >
                  <h3 className="text-base sm:text-lg font-medium tracking-[-0.01em] leading-snug text-black dark:text-white group-hover:underline underline-offset-4">
                    {guide.title}
                  </h3>
                  <div className="flex items-center justify-between gap-2 font-mono text-xs text-[#6C6C6C] dark:text-zinc-400 w-full">
                    <div className="flex items-center gap-2">
                      <span>{guide.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{guide.readTime}</span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-black dark:text-white font-semibold">
                      Ler <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <blockquote className="max-w-3xl mx-auto text-center flex flex-col items-center gap-5 py-4">
            <p
              className="text-2xl sm:text-3xl lg:text-4xl font-medium tracking-[-0.03em] leading-[1.12] text-black dark:text-white"
              style={{ textWrap: 'balance' }}
            >
              &ldquo;Finalmente saímos das planilhas e dos palpites. Agora temos números claros para decidir todos os dias.&rdquo;
            </p>
            <footer className="flex flex-col items-center gap-1">
              <span className="text-sm font-medium text-black dark:text-white">Mariana Langa</span>
              <span className="font-serif text-sm text-[#6C6C6C] dark:text-zinc-400">
                Proprietária, Mercearia Horizonte
              </span>
            </footer>
          </blockquote>
        </section>

        {/* SECTION 6: PRE-FOOTER #F6F8FB CTA CARD */}
        <section className="w-full bg-[#F6F8FB] dark:bg-[#111520] border-t border-[#DBE0EC] dark:border-white/[0.08] py-16 sm:py-24 px-5 sm:px-8">
          <div className="max-w-3xl mx-auto text-center flex flex-col items-center gap-7">
            <h2
              className="text-3xl sm:text-4xl lg:text-5xl font-medium tracking-[-0.035em] leading-[1.05] text-black dark:text-white"
              style={{ textWrap: 'balance' }}
            >
              Pronto para organizar as metas da sua loja?
            </h2>
            <button
              type="button"
              onClick={handleStartOnboarding}
              className="group h-12 px-7 rounded-[8px] bg-[#CFE8FF] hover:bg-[#BBE0FF] text-black font-mono text-sm font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <span>{isAuthenticated ? 'Ir para o painel' : 'Começar agora'}</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-200 ease-out group-hover:translate-x-1" />
            </button>
          </div>
        </section>
      </main>

      {/* SIGNATURE SULFUR-YELLOW FOOTER (#FFF546) */}
      <footer className="w-full bg-[#FFF546] text-black px-5 sm:px-8 pt-10 pb-8 border-t border-black/10">
        <div className="max-w-7xl mx-auto flex flex-col gap-12">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <nav className="flex flex-wrap items-center gap-6 font-mono text-xs sm:text-sm font-medium text-black">
              <a href="#previa" className="hover:underline underline-offset-4 whitespace-nowrap">
                Prévia
              </a>
              <a href="#plataforma" className="hover:underline underline-offset-4 whitespace-nowrap">
                Plataforma
              </a>
              <a href="#recursos" className="hover:underline underline-offset-4 whitespace-nowrap">
                Princípios
              </a>
              <button
                type="button"
                onClick={handleStartOnboarding}
                className="rounded-[8px] hover:underline underline-offset-4 whitespace-nowrap text-left"
              >
                {isAuthenticated ? 'Abrir painel' : 'Começar agora'}
              </button>
            </nav>

            <span className="font-mono text-xs text-[#4A4807]">
              © 2026 Gestão de Negócio · Todos os direitos reservados
            </span>
          </div>

          <div className="pt-4 border-t border-black/15 flex items-end justify-between gap-4 overflow-hidden">
            <span className="text-[2.1rem] sm:text-[4.25rem] lg:text-[5.5rem] font-medium tracking-[-0.04em] leading-none text-black select-none truncate">
              Gestão de Negócio
            </span>
          </div>
        </div>
      </footer>

      {activeGuideIndex !== null && GUIDES[activeGuideIndex] && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setActiveGuideIndex(null)}
        >
          <div
            className="w-full max-w-lg rounded-[16px] bg-white dark:bg-[#0F131C] border border-[#DBE0EC] dark:border-white/[0.12] shadow-2xl p-6 flex flex-col gap-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2 font-mono text-xs text-[#6C6C6C] dark:text-zinc-400">
                  <span>{GUIDES[activeGuideIndex].category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{GUIDES[activeGuideIndex].readTime}</span>
                </div>
                <h3 className="text-lg sm:text-xl font-semibold tracking-[-0.02em] text-black dark:text-white leading-snug">
                  {GUIDES[activeGuideIndex].title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveGuideIndex(null)}
                aria-label="Fechar guia"
                className="p-1.5 rounded-[8px] text-[#6C6C6C] hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="font-serif text-base leading-relaxed text-black/80 dark:text-zinc-300">
              {GUIDES[activeGuideIndex].summary}
            </p>

            <ul className="flex flex-col gap-2.5">
              {GUIDES[activeGuideIndex].steps.map((step, i) => (
                <li
                  key={i}
                  className="p-3 rounded-[8px] bg-[#F6F8FB] dark:bg-white/[0.04] text-sm text-black/90 dark:text-zinc-200 flex items-start gap-2.5"
                >
                  <span className="font-mono text-xs font-bold text-black dark:text-white mt-0.5">
                    0{i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ul>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveGuideIndex(null)}
                className="px-4 py-2 rounded-[8px] text-xs font-bold text-[#6C6C6C] dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveGuideIndex(null);
                  handleStartOnboarding();
                }}
                className="px-4 py-2 rounded-[8px] bg-[#CFE8FF] hover:bg-[#BBE0FF] text-black text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
              >
                <span>{isAuthenticated ? 'Abrir painel' : 'Começar agora'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
};
