import { AspiringCategory } from '@/types/common';

/**
 * The app's "Aspiring for" chips mapped to backend program codes (GET /api/programs).
 * The first code in each list is the one saved when a student picks that chip.
 */
export const ASPIRING_PROGRAM_CODES: Record<AspiringCategory, string[]> = {
  Groups: ['GROUP_1', 'STATE_PSC'],
  Banking: ['IBPS_PO', 'IBPS_CLERK', 'SBI_PO'],
  DSE: ['CTET_TET'],
  SSC: ['SSC_CGL', 'SSC_CHSL'],
  Railways: ['RRB_NTPC'],
};

export function categoriesForProgramCodes(codes: string[]): AspiringCategory[] {
  return (Object.keys(ASPIRING_PROGRAM_CODES) as AspiringCategory[]).filter((category) =>
    ASPIRING_PROGRAM_CODES[category].some((code) => codes.includes(code))
  );
}
