import { useCallback, useEffect, useState } from 'react';

import { errorMessage } from '@/services/api';
import * as studyCentreService from '@/services/studyCentre.service';
import { LayoutFloor } from '@/types/booking';

/**
 * The hall's layout (GET /layout) for the dates, with the `selectedSeatIds` drawn as SELECTED. Re-read with
 * `refresh()` (e.g. when a seat was just taken by someone else).
 */
export function useSeatMap(
  studyCentreId: string | null,
  startDate: string | null,
  endDate: string | null,
  selectedSeatIds: string[]
) {
  const [floors, setFloors] = useState<LayoutFloor[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!studyCentreId || !startDate || !endDate) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        setIsLoading(true);
        setError(null);
      }
    });
    studyCentreService
      .getHallLayout(studyCentreId, startDate, endDate)
      .then((results) => {
        if (!cancelled) setFloors(results);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, 'Unable to load the seat layout. Please try again.'));
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [studyCentreId, startDate, endDate, reloadToken]);

  const refresh = useCallback(() => setReloadToken((token) => token + 1), []);

  const withSelection: LayoutFloor[] = floors.map((floor) => ({
    ...floor,
    blocks: floor.blocks.map((block) => ({
      ...block,
      cells: block.cells.map((cell) =>
        cell.seat && cell.seat.status === 'AVAILABLE' && selectedSeatIds.includes(cell.seat.id)
          ? { ...cell, seat: { ...cell.seat, status: 'SELECTED' as const } }
          : cell
      ),
    })),
  }));

  return { floors: withSelection, isLoading, error, refresh };
}
