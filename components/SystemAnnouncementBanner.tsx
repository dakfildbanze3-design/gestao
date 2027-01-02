'use client';

import React, { useEffect, useState } from 'react';
import { Info, AlertTriangle, CheckCircle2, X } from 'lucide-react';
import type { SystemAnnouncementRow } from '@/lib/adminTypes';

const DISMISSED_KEY = 'gn_dismissed_announcements';

interface SystemAnnouncementBannerProps {
  prefetchedAnnouncements?: SystemAnnouncementRow[] | null;
}

export function SystemAnnouncementBanner({
  prefetchedAnnouncements,
}: SystemAnnouncementBannerProps = {}) {
  const [announcements, setAnnouncements] = useState<SystemAnnouncementRow[]>(
    Array.isArray(prefetchedAnnouncements) ? prefetchedAnnouncements : []
  );
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(DISMISSED_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setDismissedIds(parsed.map(String));
        }
      }
    } catch {
      // ignore corrupted storage
    }

    if (prefetchedAnnouncements !== undefined) {
      setAnnouncements(Array.isArray(prefetchedAnnouncements) ? prefetchedAnnouncements : []);
      return;
    }

    let cancelled = false;
    fetch('/api/announcements')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json && Array.isArray(json.announcements)) {
          setAnnouncements(json.announcements);
        }
      })
      .catch(() => null);

    return () => {
      cancelled = true;
    };
  }, [prefetchedAnnouncements]);

  const current = announcements.find((a) => !dismissedIds.includes(a.id));
  if (!current) return null;

  const handleDismiss = () => {
    const next = [...dismissedIds, current.id].slice(-30);
    setDismissedIds(next);
    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const styles =
    current.severity === 'warning'
      ? 'bg-amber-50 border-amber-200 text-amber-950 dark:bg-amber-950/40 dark:border-amber-800/70 dark:text-amber-100'
      : current.severity === 'success'
        ? 'bg-emerald-50 border-emerald-200 text-emerald-950 dark:bg-emerald-950/40 dark:border-emerald-800/70 dark:text-emerald-100'
        : 'bg-sky-50 border-sky-200 text-sky-950 dark:bg-sky-950/40 dark:border-sky-800/70 dark:text-sky-100';

  const Icon =
    current.severity === 'warning'
      ? AlertTriangle
      : current.severity === 'success'
        ? CheckCircle2
        : Info;

  return (
    <div
      role="status"
      className={`w-full rounded-xl border px-3.5 py-2.5 flex items-start gap-2.5 text-xs sm:text-sm ${styles}`}
    >
      <Icon className="w-4 h-4 mt-0.5 shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="font-bold leading-snug">{current.title}</p>
        <p className="opacity-85 leading-snug mt-0.5">{current.message}</p>
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dispensar aviso"
        className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
