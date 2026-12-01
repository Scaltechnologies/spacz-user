import { useEffect, useState } from 'react';

/** Seconds left until `deadline` (ISO timestamp), ticking every second; null when there is no deadline. */
export function useCountdown(deadline: string | null | undefined): number | null {
  const target = deadline ? new Date(deadline).getTime() : null;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (target == null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [target]);

  if (target == null || Number.isNaN(target)) return null;
  return Math.max(0, Math.floor((target - now) / 1000));
}

/** 754 → "12:34"; 4000 → "1:06:40". */
export function formatCountdown(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return `${h > 0 ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`;
}
