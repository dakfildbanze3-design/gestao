'use client';

import React, { useState, useMemo, useEffect } from 'react';
import Image from 'next/image';
import {
  motion,
  AnimatePresence,
  useReducedMotion,
  useScroll,
  useMotionValueEvent,
} from 'motion/react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Globe,
  Moon,
  Package,
  PieChart,
  Sun,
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
  targetRoute?: 'dashboard' | 'chat';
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

type CapabilityIndex = '001' | '002' | '003' | '004' | '005';

const CURRENCIES = [
  { value: 'MT (Meticais)', symbol: 'MT', label: 'MT' },
  { value: 'KZ (Kwanzas)', symbol: 'KZ', label: 'KZ' },
  { value: '$ (Dólar)', symbol: '$', label: 'USD' },
  { value: 'R$ (Real)', symbol: 'R$', label: 'BRL' },
  { value: '€ (Euro)', symbol: '€', label: 'EUR' },
] as const;

const CAPABILITIES: {
  code: CapabilityIndex;
  title: string;
  desc: string;
  metricLabel: string;
}[] = [
  {
    code: '001',
    title: 'Estoque',
    desc: 'Entradas, saídas e alertas automáticos antes de faltar produto na prateleira.',
    metricLabel: 'Reposição controlada',
  },
  {
    code: '002',
    title: 'Caixa',
    desc: 'Registo diário por Dinheiro, M-Pesa, POS ou transferência em um só lugar.',
    metricLabel: 'Fluxo conciliado',
  },
  {
    code: '003',
    title: 'Dívidas',
    desc: 'Acompanhe contas de clientes a receber e compromissos com fornecedores.',
    metricLabel: 'Cobrança organizada',
  },
  {
    code: '004',
    title: 'Agir',
    desc: 'Lance vendas, despesas ou consultas do mês por texto simples com o assistente.',
    metricLabel: 'Decisão imediata',
  },
  {
    code: '005',
    title: 'Planilhas Externas',
    desc: 'Conecte ficheiros Excel, CSV, ODS ou links do Google Sheets e deixe a IA mapear cada coluna automaticamente.',
    metricLabel: 'Importação assistida',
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
    title: 'Comece sem digitar do zero',
    body: 'Importe as suas planilhas antigas de Excel, CSV ou Google Sheets em segundos — a IA organiza produtos, preços e dívidas por si.',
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
  {
    title: 'Como ligar qualquer planilha ou pedir à IA para criar planilhas por você (texto ou voz)',
    category: 'Integração IA',
    readTime: '3 min',
    summary: 'Importe Excel, CSV ou Google Sheets com 1 clique ou peça diretamente ao assistente para gerar planilhas prontas do seu negócio.',
    steps: [
      'Para importar: em Configurações -> Conectar Planilha Externa (ou no Chat IA), envie .xlsx/.xls/.ods/.csv, cole uma tabela ou cole o link público do Google Sheets ("Qualquer pessoa com o link pode ver").',
      'Para a IA criar por você: fale no microfone ou escreva no Chat algo como "Cria uma planilha Excel dos meus produtos com margem" ou "Faz uma planilha de vendas deste mês".',
      'Confira o resumo preparado pela IA para atualizar estoque/caixa ou descarregar o ficheiro Excel (.xlsx) e CSV pronto na hora.',
    ],
  },
] as const;

const PANEL_SAMPLE = {
  storeName: 'Painel Gestão de Negócio',
  segmentLabel: 'Mercearia Central',
  sales: 48500,
  expenses: 19200,
  receivable: 4200,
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
};

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const VIEWPORT_ONCE = { once: true, amount: 0.2 } as const;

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
  onToggleDarkMode,
  initialStoreName = '',
  initialCurrency = 'MT (Meticais)',
  initialTaxRate = 0,
  isAuthenticated = false,
  onComplete,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [activeCapability, setActiveCapability] = useState<CapabilityIndex>('001');
  const [activeGuideIndex, setActiveGuideIndex] = useState<number | null>(null);
  const [selectedCurrency, setSelectedCurrency] = useState<string>(() =>
    normalizeCurrencyValue(initialCurrency)
  );
  const [isScrolled, setIsScrolled] = useState(false);

  const { scrollY } = useScroll();
  useMotionValueEvent(scrollY, 'change', (latest) => {
    const next = latest > 24;
    if (next !== isScrolled) {
      setIsScrolled(next);
    }
  });

  useEffect(() => {
    setSelectedCurrency(normalizeCurrencyValue(initialCurrency));
  }, [initialCurrency]);

  useEffect(() => {
    if (activeGuideIndex === null) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveGuideIndex(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeGuideIndex]);

  const currencyMeta = useMemo(
    () => CURRENCIES.find((c) => c.value === selectedCurrency) || CURRENCIES[0],
    [selectedCurrency]
  );

  const netProfit = PANEL_SAMPLE.sales - PANEL_SAMPLE.expenses;

  const enterAnim = (delay: number) =>
    prefersReducedMotion
      ? { initial: { opacity: 1 }, animate: { opacity: 1 } }
      : {
          initial: { opacity: 0, y: 12 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.45, delay, ease: EASE_OUT },
        };

  const revealAnim = (delay = 0) =>
    prefersReducedMotion
      ? { initial: { opacity: 1 }, whileInView: { opacity: 1 } }
      : {
          initial: { opacity: 0, y: 18 },
          whileInView: { opacity: 1, y: 0 },
          viewport: VIEWPORT_ONCE,
          transition: { duration: 0.5, delay, ease: EASE_OUT },
        };

  const handleStartOnboarding = (targetRoute: 'dashboard' | 'chat' = 'dashboard') => {
    onComplete({
      storeName: initialStoreName.trim() || 'Minha Loja',
      segment: 'Mercearia / Mini-mercado',
      currency: selectedCurrency,
      taxRate: initialTaxRate || 0,
      openAuthAfter: !isAuthenticated,
      targetRoute,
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
      {/* SCROLL-REACTIVE 3-ZONE STICKY HEADER */}
      <header
        className={`sticky top-0 z-40 h-[64px] sm:h-[68px] w-full transition-colors duration-200 ${
          isScrolled
            ? 'bg-white/90 dark:bg-[#0B0E14]/90 backdrop-blur-md shadow-[0_1px_0_rgba(0,0,0,0.06)] dark:shadow-[0_1px_0_rgba(255,255,255,0.08)]'
            : 'bg-transparent backdrop-blur-xs'
        }`}
      >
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

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => handleStartOnboarding('dashboard')}
              className="group bg-transparent rounded-[8px] px-2 py-1.5 text-[15px] font-bold text-black dark:text-white inline-flex items-center gap-1.5 hover:opacity-80 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{isAuthenticated ? 'Abrir painel' : 'Começar agora'}</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-200 ease-out group-hover:translate-x-1.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full -mt-[64px] sm:-mt-[68px]">
        {/* SECTION 1: LIGHT SKY-TO-YELLOW HERO + STATIC 3PX PURE-BLACK REAL-SCREENSHOT MOCKUPS */}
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

          <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-8 pt-[104px] sm:pt-[132px] pb-4 flex flex-col items-center">
            {/* Editorial Display Headline, Subtitle & Immediate Hero Action */}
            <div className="w-full text-center flex flex-col items-center gap-4 max-w-4xl">
              <motion.h1
                {...enterAnim(0.02)}
                className="text-[2.45rem] sm:text-[4rem] lg:text-[4.85rem] leading-[0.98] tracking-[-0.04em] text-black dark:text-white"
                style={{ textWrap: 'balance' }}
              >
                <span className="font-medium block">Clareza financeira,</span>
                <span className="font-serif font-normal block mt-1">feita para o seu negócio.</span>
              </motion.h1>

              <motion.p
                {...enterAnim(0.1)}
                className="font-serif text-base sm:text-xl leading-[1.35] tracking-[-0.015em] text-black/80 dark:text-zinc-300 max-w-3xl"
              >
                Acompanhe o estoque, organize o caixa e reduza perdas — com precisão e controle desde o primeiro dia.
              </motion.p>

              <motion.div
                {...enterAnim(0.18)}
                className="flex flex-wrap items-center justify-center gap-3 sm:gap-5 pt-2"
              >
                <button
                  type="button"
                  onClick={() => handleStartOnboarding('dashboard')}
                  className="group h-11 px-6 rounded-[8px] bg-black hover:bg-zinc-800 text-white dark:bg-white dark:hover:bg-zinc-200 dark:text-black font-mono text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]"
                >
                  <span>{isAuthenticated ? 'Abrir painel' : 'Começar agora'}</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-200 ease-out group-hover:translate-x-1" />
                </button>

                <a
                  href="#previa"
                  className="h-11 px-3 inline-flex items-center gap-1.5 text-sm font-semibold text-black/80 dark:text-zinc-200 hover:text-black dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Ver prévia</span>
                  <ArrowDown className="w-3.5 h-3.5" />
                </a>
              </motion.div>
            </div>

            {/* DUPLA VISÃO PC + CELULAR COM PRINTS REAIS E BORDAS DE 3PX (TOTALMENTE ESTÁTICOS, SEM ANIMAÇÕES E SEM LINHAS INTERNAS) */}
            <div
              id="previa"
              className="relative w-full max-w-5xl mt-7 mb-4 md:mb-14 md:pr-8 lg:pr-12 scroll-mt-24"
            >
              {/* Mockup Principal: Print Real de PC Fixo mesmo no Celular (Borda 3px, sem linhas internas) */}
              <div className="w-full bg-white dark:bg-[#0F131C] border-[3px] border-[#000000] dark:border-white rounded-[12px] sm:rounded-[18px] shadow-[0_32px_90px_-36px_rgba(15,23,42,0.22)] dark:shadow-[0_40px_100px_-36px_rgba(0,0,0,0.85)] overflow-hidden">
                {/* Barra Superior Fixa estilo Janela de PC sem linha divisória */}
                <div className="px-2.5 sm:px-5 py-1.5 sm:py-2.5 bg-white dark:bg-[#141925] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
                    <div className="flex items-center gap-1 sm:gap-1.5 shrink-0" aria-hidden="true">
                      <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-black/25 dark:bg-white/25" />
                      <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-black/25 dark:bg-white/25" />
                      <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-black/25 dark:bg-white/25" />
                    </div>
                    <span className="text-[10px] sm:text-xs font-bold truncate text-black dark:text-white">
                      {PANEL_SAMPLE.storeName}
                    </span>
                  </div>

                  <span className="font-mono text-[9px] sm:text-[11px] text-[#6C6C6C] dark:text-zinc-400 whitespace-nowrap shrink-0">
                    Visão no Computador
                  </span>
                </div>

                {/* Print Real da Tela de PC (Proporção 1332x635 fixa em qualquer tela) */}
                <div className="w-full bg-white">
                  <Image
                    src="/assets/aistudio/Captura_de_Tela__40__7b627681.png"
                    alt="Prévia do painel Gestão de Negócio no computador"
                    width={1332}
                    height={635}
                    priority
                    referrerPolicy="no-referrer"
                    className="w-full h-auto block select-none"
                  />
                </div>
              </div>

              {/* Mockup Secundário Sobreposto: Print Real de Celular (Borda 3px cruzando as bordas do PC, sem linhas internas) */}
              <div
                aria-label="Prévia real na visão de celular"
                className="relative z-20 -mt-10 ml-auto mr-2 w-[48%] max-w-[196px] md:mt-0 md:ml-0 md:mr-0 md:w-[210px] lg:w-[228px] md:max-w-none md:absolute md:right-0 md:-bottom-8 bg-white dark:bg-[#0B0E14] border-[3px] border-[#000000] dark:border-white rounded-[20px] sm:rounded-[26px] shadow-[0_24px_60px_-14px_rgba(15,23,42,0.38)] dark:shadow-[0_28px_70px_-14px_rgba(0,0,0,0.9)] overflow-hidden"
              >
                {/* Barra superior estilo smartphone sem linha divisória */}
                <div className="pt-1.5 sm:pt-2 pb-1 px-2.5 sm:px-3.5 flex items-center justify-between text-[8px] sm:text-[9px] font-mono text-black/65 dark:text-zinc-400 bg-white dark:bg-[#0B0E14]">
                  <span className="tabular-nums">09:41</span>
                  <span aria-hidden="true" className="w-10 sm:w-12 h-1 rounded-full bg-black/85 dark:bg-white/80" />
                  <span className="font-bold">4G</span>
                </div>

                {/* Print Real da Tela de Celular (Proporção 475x636) */}
                <div className="w-full bg-white">
                  <Image
                    src="/assets/aistudio/Captura_de_Tela__39__61bd8b6a.png"
                    alt="Prévia do painel Gestão de Negócio no celular"
                    width={475}
                    height={636}
                    priority
                    referrerPolicy="no-referrer"
                    className="w-full h-auto block select-none"
                  />
                </div>

                {/* Indicador inferior estilo smartphone sem linha divisória */}
                <div className="py-1 sm:py-1.5 flex justify-center bg-white dark:bg-[#0B0E14]">
                  <span aria-hidden="true" className="w-10 sm:w-14 h-1 rounded-full bg-black/25 dark:bg-white/25" />
                </div>
              </div>
            </div>

            {/* DESCRIPTION DIRECTLY BELOW MOCKUPS */}
            <motion.div
              {...revealAnim(0.05)}
              className="w-full mt-2 md:mt-4 text-center flex flex-col items-center gap-2 pt-2 pb-4 max-w-3xl"
            >
              <p className="text-base sm:text-lg font-medium tracking-[-0.015em] text-black dark:text-white">
                Do balcão ao fecho do mês, no computador e no celular.
              </p>
              <p className="font-serif text-sm sm:text-base leading-relaxed text-black/75 dark:text-zinc-300 max-w-2xl">
                Visualize vendas diárias, estoque mínimo, entradas por M-Pesa e contas a receber com precisão — ou conecte qualquer planilha Excel, CSV e Google Sheets para a IA organizar por si.
              </p>
            </motion.div>
          </div>

          {/* EDGE-TO-EDGE SOFT YELLOW BAND BLENDING INTO APP BLUE-MINT GRADIENT */}
          <div className="relative z-10 w-full py-10 sm:py-14 px-4 sm:px-8 bg-[linear-gradient(180deg,rgba(255,255,255,0)_0%,#FEF9DC_18%,#FEF4C3_56%,#ECF4FF_88%,#E3F0FF_100%)] dark:bg-[linear-gradient(180deg,rgba(11,14,20,0)_0%,#1D1B10_20%,#262211_56%,#132036_88%,#0F1D33_100%)]">
            <div className="max-w-7xl mx-auto w-full grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
              {/* Drawing 1: Prateleira & Estoque */}
              <motion.div
                {...revealAnim(0.04)}
                className="rounded-[12px] bg-white/75 dark:bg-white/[0.04] p-5 sm:p-6 flex flex-col justify-between gap-5 transition-transform duration-200 hover:-translate-y-1"
              >
                <div className="flex items-center justify-between">
                  <Package className="w-5 h-5 text-black dark:text-white" strokeWidth={1.5} />
                  <span className="font-mono text-[11px] text-[#6C6C6C] dark:text-zinc-400">01</span>
                </div>
                <div aria-hidden="true" className="h-16 flex flex-col justify-end gap-2">
                  <div className="flex items-end gap-2">
                    <motion.div
                      initial={prefersReducedMotion ? false : { scaleY: 0.2 }}
                      whileInView={{ scaleY: 1 }}
                      viewport={VIEWPORT_ONCE}
                      transition={{ duration: 0.4, delay: 0.12, ease: EASE_OUT }}
                      className="w-8 h-9 rounded-[4px] bg-[#CFE8FF] origin-bottom"
                    />
                    <motion.div
                      initial={prefersReducedMotion ? false : { scaleY: 0.2 }}
                      whileInView={{ scaleY: 1 }}
                      viewport={VIEWPORT_ONCE}
                      transition={{ duration: 0.45, delay: 0.2, ease: EASE_OUT }}
                      className="w-10 h-12 rounded-[4px] bg-black/85 dark:bg-white/80 origin-bottom"
                    />
                    <motion.div
                      initial={prefersReducedMotion ? false : { scaleY: 0.2 }}
                      whileInView={{ scaleY: 1 }}
                      viewport={VIEWPORT_ONCE}
                      transition={{ duration: 0.35, delay: 0.28, ease: EASE_OUT }}
                      className="flex-1 h-6 rounded-[4px] bg-[#CFE8FF]/70 origin-bottom"
                    />
                  </div>
                  <div className="w-full h-[1.5px] bg-black/20 dark:bg-white/20" />
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs sm:text-sm font-medium text-black dark:text-white">Controle de prateleira</span>
                  <span className="font-serif text-xs text-black/70 dark:text-zinc-400">Reposição antes da falta</span>
                </div>
              </motion.div>

              {/* Drawing 2: Ritmo de Vendas */}
              <motion.div
                {...revealAnim(0.1)}
                className="rounded-[12px] bg-white/75 dark:bg-white/[0.04] p-5 sm:p-6 flex flex-col justify-between gap-5 transition-transform duration-200 hover:-translate-y-1"
              >
                <div className="flex items-center justify-between">
                  <TrendingUp className="w-5 h-5 text-black dark:text-white" strokeWidth={1.5} />
                  <span className="font-mono text-[11px] text-[#6C6C6C] dark:text-zinc-400">02</span>
                </div>
                <div aria-hidden="true" className="h-16 flex items-end gap-1.5 pt-2">
                  {[
                    { h: 'h-5', cls: 'bg-[#CFE8FF]', delay: 0.1 },
                    { h: 'h-8', cls: 'bg-[#CFE8FF]', delay: 0.16 },
                    { h: 'h-6', cls: 'bg-[#CFE8FF]/80', delay: 0.22 },
                    { h: 'h-11', cls: 'bg-[#6CB8FF]', delay: 0.28 },
                    { h: 'h-14', cls: 'bg-black/85 dark:bg-white/80', delay: 0.34 },
                  ].map((bar, idx) => (
                    <motion.div
                      key={idx}
                      initial={prefersReducedMotion ? false : { scaleY: 0.15 }}
                      whileInView={{ scaleY: 1 }}
                      viewport={VIEWPORT_ONCE}
                      transition={{ duration: 0.45, delay: bar.delay, ease: EASE_OUT }}
                      className={`flex-1 ${bar.h} rounded-t-[3px] ${bar.cls} origin-bottom`}
                    />
                  ))}
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs sm:text-sm font-medium text-black dark:text-white">Curva de receitas</span>
                  <span className="font-serif text-xs text-black/70 dark:text-zinc-400">Crescimento dia após dia</span>
                </div>
              </motion.div>

              {/* Drawing 3: Fluxo de Caixa */}
              <motion.div
                {...revealAnim(0.16)}
                className="rounded-[12px] bg-white/75 dark:bg-white/[0.04] p-5 sm:p-6 flex flex-col justify-between gap-5 transition-transform duration-200 hover:-translate-y-1"
              >
                <div className="flex items-center justify-between">
                  <Wallet className="w-5 h-5 text-black dark:text-white" strokeWidth={1.5} />
                  <span className="font-mono text-[11px] text-[#6C6C6C] dark:text-zinc-400">03</span>
                </div>
                <div aria-hidden="true" className="h-16 flex flex-col justify-center gap-2">
                  <div className="flex items-center gap-2">
                    <motion.div
                      initial={prefersReducedMotion ? false : { scaleX: 0.25 }}
                      whileInView={{ scaleX: 1 }}
                      viewport={VIEWPORT_ONCE}
                      transition={{ duration: 0.5, delay: 0.16, ease: EASE_OUT }}
                      className="h-3.5 w-3/4 rounded-[4px] bg-[#CFE8FF] origin-left"
                    />
                    <div className="h-3.5 flex-1 rounded-[4px] bg-black/15 dark:bg-white/15" />
                  </div>
                  <div className="flex items-center gap-2">
                    <motion.div
                      initial={prefersReducedMotion ? false : { scaleX: 0.25 }}
                      whileInView={{ scaleX: 1 }}
                      viewport={VIEWPORT_ONCE}
                      transition={{ duration: 0.5, delay: 0.24, ease: EASE_OUT }}
                      className="h-3.5 w-1/2 rounded-[4px] bg-black/85 dark:bg-white/80 origin-left"
                    />
                    <div className="h-3.5 flex-1 rounded-[4px] bg-[#CFE8FF]/60" />
                  </div>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs sm:text-sm font-medium text-black dark:text-white">Entradas e despesas</span>
                  <span className="font-serif text-xs text-black/70 dark:text-zinc-400">Saldo líquido sem desvios</span>
                </div>
              </motion.div>

              {/* Drawing 4: Fecho & Relatórios */}
              <motion.div
                {...revealAnim(0.22)}
                className="rounded-[12px] bg-white/75 dark:bg-white/[0.04] p-5 sm:p-6 flex flex-col justify-between gap-5 transition-transform duration-200 hover:-translate-y-1"
              >
                <div className="flex items-center justify-between">
                  <BarChart3 className="w-5 h-5 text-black dark:text-white" strokeWidth={1.5} />
                  <span className="font-mono text-[11px] text-[#6C6C6C] dark:text-zinc-400">04</span>
                </div>
                <div aria-hidden="true" className="h-16 flex flex-col justify-center gap-2">
                  <motion.div
                    initial={prefersReducedMotion ? false : { scaleX: 0.35 }}
                    whileInView={{ scaleX: 1 }}
                    viewport={VIEWPORT_ONCE}
                    transition={{ duration: 0.45, delay: 0.18, ease: EASE_OUT }}
                    className="w-full h-7 rounded-[6px] bg-[#CFE8FF]/80 flex items-center px-2.5 gap-2 origin-left"
                  >
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-black dark:bg-white shrink-0" />
                    <span className="h-1.5 flex-1 rounded-[2px] bg-black/25 dark:bg-white/30" />
                  </motion.div>
                  <motion.div
                    initial={prefersReducedMotion ? false : { scaleX: 0.35 }}
                    whileInView={{ scaleX: 1 }}
                    viewport={VIEWPORT_ONCE}
                    transition={{ duration: 0.5, delay: 0.26, ease: EASE_OUT }}
                    className="w-4/5 h-5 rounded-[6px] bg-black/85 dark:bg-white/80 origin-left"
                  />
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs sm:text-sm font-medium text-black dark:text-white">Resumo executivo</span>
                  <span className="font-serif text-xs text-black/70 dark:text-zinc-400">Decisões em segundos</span>
                </div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* SECTION 2: APP-MATCHED SKY BLUE TO EMERALD-MINT GRADIENT & INTERACTIVE CAPABILITIES */}
        <section
          id="plataforma"
          className="w-full bg-[linear-gradient(180deg,#E3F0FF_0%,#EDF7FE_34%,#EAFAF3_68%,#FFFFFF_100%)] dark:bg-[linear-gradient(180deg,#0F1D33_0%,#101A2C_38%,#0D1D1A_72%,#0B0E14_100%)] scroll-mt-16"
        >
          <div className="max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24">
            <motion.h2
              {...revealAnim(0)}
              className="text-3xl sm:text-4xl lg:text-[2.75rem] font-medium tracking-[-0.03em] leading-[1.05] text-center max-w-2xl mx-auto mb-12 sm:mb-16 text-black dark:text-white"
              style={{ textWrap: 'balance' }}
            >
              Tudo o que precisa para controlar, prever e agir.
            </motion.h2>

            <div className="grid grid-cols-1 lg:grid-cols-[0.92fr_1.08fr] gap-8 lg:gap-12 items-stretch">
              {/* Left Showcase Card */}
              <motion.div
                {...revealAnim(0.06)}
                className="bg-[#F6F8FB] dark:bg-[#121620] border border-[#DBE0EC] dark:border-white/[0.1] rounded-[12px] p-6 sm:p-8 flex flex-col justify-between gap-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 font-mono text-xs text-[#6C6C6C] dark:text-zinc-400">
                    <span className="tabular-nums">Módulo {selectedCapability.code}</span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedCapability.metricLabel}</span>
                  </div>

                  {/* Interactive Currency Switcher */}
                  <div
                    role="group"
                    aria-label="Selecionar moeda da prévia"
                    className="flex items-center gap-0.5 p-0.5 rounded-[8px] bg-white dark:bg-[#0B0E14] border border-[#DBE0EC] dark:border-white/[0.1]"
                  >
                    {CURRENCIES.map((cur) => {
                      const active = cur.value === selectedCurrency;
                      return (
                        <button
                          key={cur.value}
                          type="button"
                          onClick={() => setSelectedCurrency(cur.value)}
                          className={`px-2 py-1 rounded-[6px] font-mono text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'bg-[#CFE8FF] text-black'
                              : 'text-[#6C6C6C] dark:text-zinc-400 hover:text-black dark:hover:text-white'
                          }`}
                        >
                          {cur.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={`${selectedCapability.code}-${currencyMeta.label}`}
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
                      <div className="flex flex-col gap-3.5">
                        {PANEL_SAMPLE.items.map((item) => {
                          const ratio = Math.min(1, item.qty / item.max);
                          const isLow = item.qty <= item.min;
                          return (
                            <div key={item.name} className="flex flex-col gap-1.5">
                              <div className="flex items-center justify-between gap-4 text-xs">
                                <span className="font-medium text-black dark:text-zinc-200 truncate">{item.name}</span>
                                <span
                                  className={`font-mono tabular-nums whitespace-nowrap ${
                                    isLow
                                      ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                      : 'text-[#6C6C6C] dark:text-zinc-400'
                                  }`}
                                >
                                  {item.qty} / {item.max} un{isLow ? ' · Baixo' : ''}
                                </span>
                              </div>
                              <div className="w-full h-1.5 rounded-full bg-[#F0F3F8] dark:bg-white/[0.07] overflow-hidden">
                                <motion.div
                                  initial={prefersReducedMotion ? false : { scaleX: 0 }}
                                  animate={{ scaleX: ratio }}
                                  transition={{ duration: 0.45, ease: EASE_OUT }}
                                  className={`h-full w-full rounded-full origin-left ${
                                    isLow ? 'bg-amber-500' : 'bg-[#3B82F6] dark:bg-[#6CB8FF]'
                                  }`}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {selectedCapability.code === '002' && (
                      <div className="flex flex-col gap-3">
                        {PANEL_SAMPLE.entries.map((entry, i) => (
                          <div key={i} className="flex items-center justify-between gap-4 text-xs">
                            <div className="flex flex-col min-w-0">
                              <span className="font-medium text-black dark:text-zinc-200 truncate">{entry.label}</span>
                              <span className="font-mono text-[11px] text-[#6C6C6C] dark:text-zinc-400">{entry.method}</span>
                            </div>
                            <span
                              className={`font-mono tabular-nums font-medium whitespace-nowrap ${
                                entry.type === 'income'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-[#6C6C6C] dark:text-zinc-400'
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

                    {selectedCapability.code === '005' && (
                      <div className="flex flex-col gap-2.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[#6C6C6C] dark:text-zinc-400">Excel · CSV · Google Sheets</span>
                          <span className="font-mono font-medium text-emerald-700 dark:text-emerald-400">IA Mapeada</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-black dark:text-zinc-200 font-medium">Coluna &ldquo;Mercadoria&rdquo; → Produto</span>
                          <span className="font-mono tabular-nums text-[#6C6C6C] dark:text-zinc-400">42 linhas</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-black dark:text-zinc-200 font-medium">Coluna &ldquo;PVP&rdquo; → Preço de venda</span>
                          <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">Pronto</span>
                        </div>
                      </div>
                    )}
                  </motion.div>
                </AnimatePresence>

                <p className="font-serif text-sm text-[#6C6C6C] dark:text-zinc-400">
                  {selectedCapability.desc}
                </p>
              </motion.div>

              {/* Right Hairline-Divided 001..005 List with Shared Spring Highlight */}
              <motion.div {...revealAnim(0.12)} className="flex flex-col justify-between gap-6">
                <div className="border-t border-b border-[#DBE0EC] dark:border-white/[0.1] divide-y divide-[#DBE0EC] dark:divide-white/[0.1]">
                  {CAPABILITIES.map((cap) => {
                    const isActive = activeCapability === cap.code;
                    return (
                      <button
                        key={cap.code}
                        type="button"
                        onClick={() => setActiveCapability(cap.code)}
                        className="relative w-full py-5 px-4 rounded-[8px] text-left flex flex-col gap-2 transition-colors hover:bg-[#F6F8FB]/70 dark:hover:bg-white/[0.03] cursor-pointer"
                      >
                        {isActive && (
                          <motion.span
                            layoutId="onboarding-capability-highlight"
                            transition={
                              prefersReducedMotion
                                ? { duration: 0.1 }
                                : { type: 'spring', stiffness: 420, damping: 34 }
                            }
                            aria-hidden="true"
                            className="absolute inset-0 rounded-[8px] bg-[#CFE8FF]/55 dark:bg-[#CFE8FF]/15 pointer-events-none"
                          />
                        )}
                        <div className="relative z-10 w-full flex items-baseline justify-between gap-4">
                          <span className="text-xl font-medium tracking-[-0.02em] text-black dark:text-white">
                            {cap.title}
                          </span>
                          <span className="font-mono text-sm tabular-nums text-[#6C6C6C] dark:text-zinc-400">
                            {cap.code}
                          </span>
                        </div>
                        <p className="relative z-10 font-serif text-[17px] leading-[1.3] text-black/80 dark:text-zinc-300">
                          {cap.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => handleStartOnboarding('dashboard')}
                    className="group h-11 px-5 rounded-[8px] bg-[#CFE8FF] hover:bg-[#BBE0FF] text-black font-mono text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]"
                  >
                    <span>{isAuthenticated ? 'Abrir painel' : 'Começar agora'}</span>
                    <ArrowRight className="w-4 h-4 transition-transform duration-200 ease-out group-hover:translate-x-1" />
                  </button>
                </div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* SECTION 3: EDITORIAL CONTRAST BAND ("Feito para clareza / Pensado para ação") */}
        <section id="recursos" className="relative w-full border-y border-[#DBE0EC] dark:border-white/[0.08] overflow-hidden scroll-mt-16">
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
            <motion.div {...revealAnim(0)} className="text-center flex flex-col items-center">
              <h2
                className="text-[2.35rem] sm:text-[4rem] lg:text-[5rem] leading-[0.98] tracking-[-0.04em] text-black dark:text-white"
                style={{ textWrap: 'balance' }}
              >
                <span className="font-serif font-normal block">Feito para clareza</span>
                <span className="font-sans font-normal block mt-1">Pensado para ação</span>
              </h2>
            </motion.div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 border-t border-[#DBE0EC] dark:border-white/[0.12] pt-10">
              {PRINCIPLES.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <motion.div
                    key={item.title}
                    {...revealAnim(0.06 * idx)}
                    className="bg-white/90 dark:bg-[#111520]/90 border border-[#DBE0EC] dark:border-white/[0.1] rounded-[12px] p-6 sm:p-7 flex flex-col gap-4 shadow-xs transition-transform duration-200 hover:-translate-y-1"
                  >
                    <Icon className="w-6 h-6 text-black dark:text-white shrink-0" strokeWidth={1.6} />
                    <h3 className="text-lg font-medium tracking-[-0.02em] text-black dark:text-white">
                      {item.title}
                    </h3>
                    <p className="font-serif text-[16px] leading-[1.45] text-black/80 dark:text-zinc-300">
                      {item.body}
                    </p>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>

        {/* SECTION 4: BLUE DUOTONE CASE STUDY SPLIT */}
        <section id="impacto" className="max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24 scroll-mt-16">
          <motion.div
            {...revealAnim(0)}
            className="grid grid-cols-1 lg:grid-cols-2 border border-[#DBE0EC] dark:border-white/[0.1] rounded-[16px] items-stretch overflow-hidden bg-[#F6F8FB] dark:bg-[#10141E]"
          >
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
                  <motion.div {...revealAnim(0.08)} className="flex flex-col gap-1">
                    <span className="font-mono text-2xl font-medium tabular-nums text-black dark:text-white">
                      34%
                    </span>
                    <span className="text-xs text-[#6C6C6C] dark:text-zinc-400">
                      menos rupturas de estoque por mês
                    </span>
                  </motion.div>
                  <motion.div {...revealAnim(0.14)} className="flex flex-col gap-1">
                    <span className="font-mono text-2xl font-medium tabular-nums text-black dark:text-white">
                      1 min
                    </span>
                    <span className="text-xs text-[#6C6C6C] dark:text-zinc-400">
                      para fechar o caixa diário
                    </span>
                  </motion.div>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => handleStartOnboarding('dashboard')}
                    className="group h-11 px-5 rounded-[8px] bg-[#CFE8FF] hover:bg-[#BBE0FF] text-black font-mono text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]"
                  >
                    <span>Começar com minha loja</span>
                    <ArrowRight className="w-4 h-4 transition-transform duration-200 ease-out group-hover:translate-x-1" />
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </section>

        {/* SECTION 5: GUIDES + EDITORIAL QUOTE */}
        <section className="max-w-6xl mx-auto px-5 sm:px-8 pb-16 sm:pb-24 flex flex-col gap-16 sm:gap-20">
          <div className="flex flex-col gap-8">
            <motion.h2
              {...revealAnim(0)}
              className="text-2xl sm:text-3xl font-medium tracking-[-0.03em] text-center text-black dark:text-white"
            >
              Guias práticos de gestão
            </motion.h2>
            <div className="grid grid-cols-1 md:grid-cols-2 border-y border-[#DBE0EC] dark:border-white/[0.1] gap-px bg-[#DBE0EC] dark:bg-white/[0.1]">
              {GUIDES.map((guide, index) => (
                <motion.button
                  key={guide.title}
                  type="button"
                  {...revealAnim(0.05 * index)}
                  onClick={() => setActiveGuideIndex(index)}
                  className="p-6 flex flex-col justify-between gap-4 text-left group bg-white dark:bg-[#0B0E14] hover:bg-[#F6F8FB] dark:hover:bg-[#111520] transition-colors cursor-pointer"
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
                      Ler <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                    </span>
                  </div>
                </motion.button>
              ))}
            </div>
          </div>

          <motion.blockquote
            {...revealAnim(0.05)}
            className="max-w-3xl mx-auto text-center flex flex-col items-center gap-5 py-4"
          >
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
          </motion.blockquote>
        </section>

        {/* SECTION 6: PRE-FOOTER #F6F8FB CTA CARD */}
        <section className="w-full bg-[#F6F8FB] dark:bg-[#111520] border-t border-[#DBE0EC] dark:border-white/[0.08] py-16 sm:py-24 px-5 sm:px-8">
          <motion.div
            {...revealAnim(0)}
            className="max-w-3xl mx-auto text-center flex flex-col items-center gap-7"
          >
            <h2
              className="text-3xl sm:text-4xl lg:text-5xl font-medium tracking-[-0.035em] leading-[1.05] text-black dark:text-white"
              style={{ textWrap: 'balance' }}
            >
              Pronto para organizar as metas da sua loja?
            </h2>
            <button
              type="button"
              onClick={() => handleStartOnboarding('dashboard')}
              className="group h-12 px-7 rounded-[8px] bg-[#CFE8FF] hover:bg-[#BBE0FF] text-black font-mono text-sm font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]"
            >
              <span>{isAuthenticated ? 'Ir para o painel' : 'Começar agora'}</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-200 ease-out group-hover:translate-x-1" />
            </button>
          </motion.div>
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
                onClick={() => handleStartOnboarding('dashboard')}
                className="rounded-[8px] hover:underline underline-offset-4 whitespace-nowrap text-left cursor-pointer"
              >
                {isAuthenticated ? 'Abrir painel' : 'Começar agora'}
              </button>
              {onToggleDarkMode && (
                <button
                  type="button"
                  onClick={onToggleDarkMode}
                  aria-label={isDarkMode ? 'Ativar modo claro' : 'Ativar modo escuro'}
                  className="inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1 bg-black/10 hover:bg-black/15 text-black transition-colors whitespace-nowrap cursor-pointer"
                >
                  {isDarkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  <span>{isDarkMode ? 'Modo claro' : 'Modo escuro'}</span>
                </button>
              )}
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

      <AnimatePresence>
        {activeGuideIndex !== null && GUIDES[activeGuideIndex] && (
          <motion.div
            key="guide-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: EASE_OUT }}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setActiveGuideIndex(null)}
          >
            <motion.div
              key={`guide-modal-card-${activeGuideIndex}`}
              role="dialog"
              aria-modal="true"
              aria-labelledby="guide-modal-title"
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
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
                  <h3
                    id="guide-modal-title"
                    className="text-lg sm:text-xl font-semibold tracking-[-0.02em] text-black dark:text-white leading-snug"
                  >
                    {GUIDES[activeGuideIndex].title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveGuideIndex(null)}
                  aria-label="Fechar guia"
                  className="p-1.5 rounded-[8px] text-[#6C6C6C] hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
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
                    <span className="font-mono text-xs font-bold text-black dark:text-white mt-0.5 tabular-nums">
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
                  className="px-4 py-2 rounded-[8px] text-xs font-bold text-[#6C6C6C] dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  Fechar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const isAiGuide = activeGuideIndex === 3;
                    setActiveGuideIndex(null);
                    handleStartOnboarding(isAiGuide ? 'chat' : 'dashboard');
                  }}
                  className="px-4 py-2 rounded-[8px] bg-[#CFE8FF] hover:bg-[#BBE0FF] text-black text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span>
                    {activeGuideIndex === 3
                      ? isAuthenticated
                        ? 'Abrir Chat IA'
                        : 'Começar e testar IA'
                      : isAuthenticated
                        ? 'Abrir painel'
                        : 'Começar agora'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
