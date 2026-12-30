'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Transaction, ViewTab } from '@/types/business';
import { formatMZN } from '@/lib/utils';
import { ArrowDownRight, ArrowUpRight, Plus } from 'lucide-react';

interface WeeklyCashChartProps {
  transactions: Transaction[];
  currency?: string;
  onNavigate?: (tab: ViewTab) => void;
}

type WeekPeriod = 'current' | 'previous';

interface DayBucket {
  dateKey: string;
  shortLabel: string;
  fullLabel: string;
  dateDisplay: string;
  income: number;
  expense: number;
  isToday: boolean;
  isFuture: boolean;
}

const WEEKDAY_SHORT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'] as const;
const WEEKDAY_FULL = [
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
  'Domingo',
] as const;

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatCompactValue(value: number): string {
  if (value <= 0) return '0';
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace('.', ',')}M`;
  }
  if (value >= 1_000) {
    const k = value / 1_000;
    return Number.isInteger(k) ? `${k}mil` : `${k.toFixed(1).replace('.', ',')}mil`;
  }
  return Math.round(value).toString();
}

export const WeeklyCashChart: React.FC<WeeklyCashChartProps> = ({
  transactions,
  currency,
  onNavigate,
}) => {
  const [period, setPeriod] = useState<WeekPeriod>('current');
  const [todayKey, setTodayKey] = useState<string>('');
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  useEffect(() => {
    setTodayKey(toLocalDateKey(new Date()));
  }, []);

  const { currentDays, previousDays } = useMemo(() => {
    const now = todayKey
      ? (() => {
          const [y, m, d] = todayKey.split('-').map(Number);
          return new Date(y, m - 1, d, 12, 0, 0);
        })()
      : new Date();
    const resolvedTodayKey = todayKey || toLocalDateKey(now);

    const dayOfWeek = now.getDay(); // 0 = Sun, 1 = Mon...
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const currentMonday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday);
    const previousMonday = new Date(
      currentMonday.getFullYear(),
      currentMonday.getMonth(),
      currentMonday.getDate() - 7
    );

    const totalsByDay = new Map<string, { income: number; expense: number }>();
    for (const tx of transactions) {
      const key = String(tx.date || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) continue;
      const entry = totalsByDay.get(key) || { income: 0, expense: 0 };
      const amt = Number(tx.amount || 0);
      if (tx.type === 'income') entry.income += amt;
      else if (tx.type === 'expense') entry.expense += amt;
      totalsByDay.set(key, entry);
    }

    const buildWeek = (monday: Date): DayBucket[] => {
      const result: DayBucket[] = [];
      for (let i = 0; i < 7; i++) {
        const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
        const key = toLocalDateKey(d);
        const totals = totalsByDay.get(key) || { income: 0, expense: 0 };
        result.push({
          dateKey: key,
          shortLabel: WEEKDAY_SHORT[i],
          fullLabel: WEEKDAY_FULL[i],
          dateDisplay: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`,
          income: totals.income,
          expense: totals.expense,
          isToday: key === resolvedTodayKey,
          isFuture: key > resolvedTodayKey,
        });
      }
      return result;
    };

    return {
      currentDays: buildWeek(currentMonday),
      previousDays: buildWeek(previousMonday),
    };
  }, [transactions, todayKey]);

  const activeDays = period === 'current' ? currentDays : previousDays;

  const weekIncome = useMemo(
    () => activeDays.reduce((acc, d) => acc + d.income, 0),
    [activeDays]
  );
  const weekExpense = useMemo(
    () => activeDays.reduce((acc, d) => acc + d.expense, 0),
    [activeDays]
  );
  const weekNet = weekIncome - weekExpense;
  const hasAnyMovement = weekIncome > 0 || weekExpense > 0;

  const prevIncomeTotal = useMemo(
    () => previousDays.reduce((acc, d) => acc + d.income, 0),
    [previousDays]
  );
  const currentIncomeTotal = useMemo(
    () => currentDays.reduce((acc, d) => acc + d.income, 0),
    [currentDays]
  );

  const comparisonInfo = useMemo(() => {
    if (period !== 'current') return null;
    if (prevIncomeTotal <= 0 || currentIncomeTotal <= 0) return null;
    const pct = Math.round(((currentIncomeTotal - prevIncomeTotal) / prevIncomeTotal) * 100);
    if (pct === 0) {
      return { text: 'Mesmo ritmo de entradas da semana passada', direction: 'flat' as const };
    }
    return {
      text:
        pct > 0
          ? `${pct}% mais entradas que na semana passada`
          : `${Math.abs(pct)}% menos entradas que na semana passada`,
      direction: pct > 0 ? ('up' as const) : ('down' as const),
    };
  }, [period, prevIncomeTotal, currentIncomeTotal]);

  const maxBarValue = useMemo(() => {
    const rawMax = activeDays.reduce(
      (max, d) => Math.max(max, d.income, d.expense),
      0
    );
    return rawMax > 0 ? rawMax : 100;
  }, [activeDays]);

  const activeSelectedDay = useMemo(() => {
    if (selectedDateKey) {
      const found = activeDays.find((d) => d.dateKey === selectedDateKey);
      if (found) return found;
    }
    const todayBucket = activeDays.find((d) => d.isToday);
    if (todayBucket) return todayBucket;
    const lastWithActivity = [...activeDays].reverse().find((d) => d.income > 0 || d.expense > 0);
    return lastWithActivity || activeDays[0];
  }, [activeDays, selectedDateKey]);

  const bestDay = useMemo(() => {
    if (!hasAnyMovement) return null;
    return activeDays.reduce<DayBucket | null>((best, d) => {
      if (d.income <= 0) return best;
      if (!best || d.income > best.income) return d;
      return best;
    }, null);
  }, [activeDays, hasAnyMovement]);

  const selectedDayNet = activeSelectedDay
    ? activeSelectedDay.income - activeSelectedDay.expense
    : 0;

  return (
    <section
      aria-label="Gráfico semanal de entradas e saídas"
      className="rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5 flex flex-col gap-4"
    >
      {/* Cabeçalho com título claro, frase resumo e seletor de semana */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="flex flex-col gap-1 min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <h3 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white">
              Movimento da semana
            </h3>
            {comparisonInfo && (
              <span
                className={`inline-flex items-center gap-1 text-xs font-medium ${
                  comparisonInfo.direction === 'up'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : comparisonInfo.direction === 'down'
                      ? 'text-rose-700 dark:text-rose-400'
                      : 'text-gray-500 dark:text-gray-400'
                }`}
              >
                {comparisonInfo.direction === 'up' && (
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                )}
                {comparisonInfo.direction === 'down' && (
                  <ArrowDownRight className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{comparisonInfo.text}</span>
              </span>
            )}
          </div>

          {hasAnyMovement ? (
            <p className="text-sm text-gray-600 dark:text-gray-300 leading-snug">
              {period === 'current' ? 'Esta semana entrou ' : 'Na semana passada entrou '}
              <strong className="font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {formatMZN(weekIncome, currency)}
              </strong>{' '}
              e saiu{' '}
              <strong className="font-semibold text-rose-700 dark:text-rose-400 tabular-nums">
                {formatMZN(weekExpense, currency)}
              </strong>
              {' · '}
              <span
                className={`font-semibold tabular-nums ${
                  weekNet >= 0
                    ? 'text-gray-900 dark:text-white'
                    : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                {weekNet >= 0
                  ? `sobrou ${formatMZN(weekNet, currency)}`
                  : `saiu ${formatMZN(Math.abs(weekNet), currency)} a mais`}
              </span>
            </p>
          ) : (
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {period === 'current'
                ? 'Ainda sem vendas ou despesas registadas esta semana.'
                : 'Sem vendas ou despesas registadas na semana passada.'}
            </p>
          )}
        </div>

        {/* Controlo segmentado simples: Esta semana | Semana passada */}
        <div className="flex items-center gap-1 p-1 bg-gray-100 dark:bg-zinc-800 rounded-lg self-start shrink-0">
          <button
            type="button"
            onClick={() => {
              setPeriod('current');
              setSelectedDateKey(null);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              period === 'current'
                ? 'bg-white dark:bg-zinc-700 text-gray-900 dark:text-white shadow-xs'
                : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            Esta semana
          </button>
          <button
            type="button"
            onClick={() => {
              setPeriod('previous');
              setSelectedDateKey(null);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              period === 'previous'
                ? 'bg-white dark:bg-zinc-700 text-gray-900 dark:text-white shadow-xs'
                : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            Semana passada
          </button>
        </div>
      </div>

      {/* Legenda direta na língua do dia a dia */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-400">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-medium text-gray-700 dark:text-gray-300">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block shrink-0" aria-hidden="true" />
            Entrou (Vendas)
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-gray-700 dark:text-gray-300">
            <span className="w-2.5 h-2.5 rounded-xs bg-rose-500 inline-block shrink-0" aria-hidden="true" />
            Saiu (Despesas)
          </span>
        </div>

        {bestDay && (
          <span className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
            Melhor dia: <strong className="font-semibold text-gray-800 dark:text-gray-200">{bestDay.fullLabel}</strong> ({formatMZN(bestDay.income, currency)})
          </span>
        )}
      </div>

      {/* Área das barras (Seg a Dom) */}
      {hasAnyMovement ? (
        <div className="flex flex-col gap-2">
          <div className="relative">
            {/* Linhas de referência horizontais alinhadas exatamente com a altura das barras (top-2 até bottom-12) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-2 bottom-12 flex flex-col justify-between"
            >
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-gray-400 dark:text-gray-500 tabular-nums w-11 text-right shrink-0 leading-none">
                  {formatCompactValue(maxBarValue)}
                </span>
                <div className="flex-1 border-t border-dashed border-gray-200 dark:border-zinc-800" />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-gray-400 dark:text-gray-500 tabular-nums w-11 text-right shrink-0 leading-none">
                  {formatCompactValue(maxBarValue / 2)}
                </span>
                <div className="flex-1 border-t border-dashed border-gray-100 dark:border-zinc-800/70" />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-gray-400 dark:text-gray-500 tabular-nums w-11 text-right shrink-0 leading-none">
                  0
                </span>
                <div className="flex-1 border-t border-gray-200 dark:border-zinc-700" />
              </div>
            </div>

            {/* Colunas dos 7 dias */}
            <div className="relative pl-13 grid grid-cols-7 gap-1 sm:gap-2 items-end">
              {activeDays.map((day) => {
                const isSelected = activeSelectedDay?.dateKey === day.dateKey;
                const incomePct = day.income > 0 ? Math.max(8, Math.round((day.income / maxBarValue) * 100)) : 0;
                const expensePct = day.expense > 0 ? Math.max(8, Math.round((day.expense / maxBarValue) * 100)) : 0;

                return (
                  <button
                    key={day.dateKey}
                    type="button"
                    onClick={() => setSelectedDateKey(day.dateKey)}
                    onMouseEnter={() => setSelectedDateKey(day.dateKey)}
                    aria-pressed={isSelected}
                    aria-label={`${day.fullLabel}, ${day.dateDisplay}: Entrou ${formatMZN(day.income, currency)}, Saiu ${formatMZN(day.expense, currency)}`}
                    className={`group flex flex-col items-center rounded-lg pt-2 pb-1.5 px-0.5 sm:px-1 transition-colors focus-visible:outline-2 focus-visible:outline-blue-500 ${
                      isSelected
                        ? 'bg-gray-100/90 dark:bg-zinc-800/80'
                        : 'hover:bg-gray-50 dark:hover:bg-zinc-800/40'
                    }`}
                  >
                    {/* Altura fixa da zona de barras */}
                    <div className="w-full h-36 sm:h-44 flex items-end justify-center gap-1 sm:gap-1.5 px-0.5">
                      {/* Barra Verde: Entrou */}
                      <div className="h-full flex items-end justify-center w-2.5 sm:w-5">
                        {incomePct > 0 ? (
                          <div
                            style={{ height: `${incomePct}%` }}
                            className={`w-full rounded-t-sm transition-opacity duration-150 ${
                              isSelected
                                ? 'bg-emerald-500'
                                : 'bg-emerald-500/85 group-hover:bg-emerald-500'
                            }`}
                          />
                        ) : (
                          <div className="w-full h-[3px] rounded-xs bg-gray-200 dark:bg-zinc-700" />
                        )}
                      </div>

                      {/* Barra Vermelha: Saiu */}
                      <div className="h-full flex items-end justify-center w-2.5 sm:w-5">
                        {expensePct > 0 ? (
                          <div
                            style={{ height: `${expensePct}%` }}
                            className={`w-full rounded-t-sm transition-opacity duration-150 ${
                              isSelected
                                ? 'bg-rose-500'
                                : 'bg-rose-500/85 group-hover:bg-rose-500'
                            }`}
                          />
                        ) : (
                          <div className="w-full h-[3px] rounded-xs bg-gray-200 dark:bg-zinc-700" />
                        )}
                      </div>
                    </div>

                    {/* Rótulo do dia com altura fixa (h-9 = 36px) */}
                    <div className="mt-1.5 h-9 flex flex-col items-center justify-center leading-tight">
                      <span
                        className={`text-xs font-semibold ${
                          day.isToday
                            ? 'text-blue-700 dark:text-blue-400'
                            : isSelected
                              ? 'text-gray-900 dark:text-white'
                              : day.isFuture
                                ? 'text-gray-400 dark:text-gray-500'
                                : 'text-gray-700 dark:text-gray-300'
                        }`}
                      >
                        {day.shortLabel}
                      </span>
                      <span className="text-[11px] text-gray-500 dark:text-gray-400 tabular-nums">
                        {day.isToday ? 'Hoje' : day.dateDisplay}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Linha de detalhe do dia tocado/selecionado (zero sobreposição em ecrãs pequenos) */}
          {activeSelectedDay && (
            <div className="border-t border-gray-100 dark:border-zinc-800 pt-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
              <div className="flex items-center gap-2 text-gray-700 dark:text-gray-300">
                <span className="font-bold text-gray-900 dark:text-white">
                  {activeSelectedDay.fullLabel}
                </span>
                <span aria-hidden="true" className="text-gray-300 dark:text-zinc-600">·</span>
                <span className="text-gray-500 dark:text-gray-400 tabular-nums">
                  {activeSelectedDay.isToday ? `Hoje (${activeSelectedDay.dateDisplay})` : activeSelectedDay.dateDisplay}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums">
                <span className="text-gray-600 dark:text-gray-400">
                  Entrou:{' '}
                  <strong className="font-semibold text-emerald-700 dark:text-emerald-400">
                    {formatMZN(activeSelectedDay.income, currency)}
                  </strong>
                </span>
                <span className="text-gray-600 dark:text-gray-400">
                  Saiu:{' '}
                  <strong className="font-semibold text-rose-700 dark:text-rose-400">
                    {formatMZN(activeSelectedDay.expense, currency)}
                  </strong>
                </span>
                <span className="text-gray-600 dark:text-gray-400">
                  Resultado:{' '}
                  <strong
                    className={`font-bold ${
                      selectedDayNet >= 0
                        ? 'text-gray-900 dark:text-white'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {selectedDayNet >= 0 ? '+' : ''}
                    {formatMZN(selectedDayNet, currency)}
                  </strong>
                </span>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Estado vazio amigável com ação direta */
        <div className="border-t border-gray-100 dark:border-zinc-800 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
            Assim que registar a primeira venda ou despesa desta semana, as barras verdes e vermelhas aparecem aqui dia a dia.
          </p>
          {period === 'current' && onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('quicksale')}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Registar 1ª venda</span>
            </button>
          )}
        </div>
      )}
    </section>
  );
};
