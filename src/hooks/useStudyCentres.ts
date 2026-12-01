import { useCallback, useEffect, useRef, useState } from 'react';

import { errorMessage } from '@/services/api';
import * as studyCentreService from '@/services/studyCentre.service';
import { AsyncStatus } from '@/types/common';
import { Program, StudyCentre, StudyCentreFilters, StudyCentreLocation } from '@/types/studyCentre';

const SEARCH_DEBOUNCE_MS = 300;

interface Origin {
  latitude: number;
  longitude: number;
}

/**
 * Live study halls for the filters, a page at a time (GET /api/studyhalls). `origin` adds a distance to each
 * hall. Pass enabled = false to hold the first request, e.g. until the student's location is known.
 */
export function useStudyCentres(initialFilters?: StudyCentreFilters, enabled = true, origin?: Origin | null) {
  const [studyCentres, setStudyCentres] = useState<StudyCentre[]>([]);
  const [status, setStatus] = useState<AsyncStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<StudyCentreFilters>(initialFilters ?? {});
  const [page, setPage] = useState(0);
  const [last, setLast] = useState(true);
  const [total, setTotal] = useState(0);
  const [matchedCity, setMatchedCity] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const originRef = useRef(origin ?? undefined);
  useEffect(() => {
    originRef.current = origin ?? undefined;
  }, [origin]);
  const originKey = origin ? `${origin.latitude.toFixed(3)},${origin.longitude.toFixed(3)}` : '';

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        setStatus('loading');
        setError(null);
      }
    });
    // Debounced so typing in the search bar doesn't fire a request per keystroke.
    const timer = setTimeout(() => {
      studyCentreService
        .getStudyCentrePage(filters, 0, originRef.current)
        .then((result) => {
          if (cancelled) return;
          setStudyCentres(result.items);
          setPage(0);
          setLast(result.last);
          setTotal(result.totalElements);
          setMatchedCity(result.matchedCity ?? null);
          setStatus('success');
        })
        .catch((err) => {
          if (cancelled) return;
          setError(errorMessage(err, 'Failed to load study centres'));
          setStatus('error');
        });
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [filters, reloadToken, enabled, originKey]);

  const loadMore = useCallback(async () => {
    if (last || loadingMore || status !== 'success') return;
    setLoadingMore(true);
    try {
      const next = await studyCentreService.getStudyCentrePage(filters, page + 1, originRef.current);
      setStudyCentres((current) => [...current, ...next.items.filter((item) => !current.some((c) => c.id === item.id))]);
      setPage(page + 1);
      setLast(next.last);
    } catch {
      // the next scroll tries again
    } finally {
      setLoadingMore(false);
    }
  }, [filters, last, loadingMore, page, status]);

  const refresh = useCallback(() => setReloadToken((token) => token + 1), []);

  return {
    studyCentres,
    status,
    error,
    filters,
    setFilters,
    refresh,
    loadMore,
    loadingMore,
    hasMore: !last,
    total,
    matchedCity,
  };
}

/** Cities that currently have live study halls (GET /api/studyhalls/locations). */
export function useStudyCentreLocations() {
  const [locations, setLocations] = useState<StudyCentreLocation[]>([]);

  useEffect(() => {
    let cancelled = false;
    studyCentreService
      .getLocations()
      .then((results) => !cancelled && setLocations(results))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  return locations;
}

/** Exams/courses from GET /api/programs, used for the "Aspiring for" choices. */
export function usePrograms() {
  const [programs, setPrograms] = useState<Program[]>([]);
  const [status, setStatus] = useState<AsyncStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) setStatus('loading');
    });
    studyCentreService
      .getPrograms()
      .then((results) => {
        if (cancelled) return;
        setPrograms(results);
        setStatus('success');
      })
      .catch((err) => {
        if (cancelled) return;
        setError(errorMessage(err, 'Failed to load exams'));
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  const refresh = useCallback(() => setReloadToken((token) => token + 1), []);

  return { programs, status, error, refresh };
}
