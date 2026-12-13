import { describe, it, expect } from 'vitest';
import { memorySql } from '../../test/fakes';
import { saveDeal, claimDeal } from '../deals';
import type { Deal } from '../../core/types';

const deal = { id: 'D0', summitId: 'S', operations: [], respects: [], overrides: [], forecastBefore: null, forecastAfter: null, status: 'proposed', errors: [] };

describe('claimDeal expiry', () => {
  it('lets a stale claim (older than 10 minutes, or from before claims were timed) be taken over, but not a fresh one', async () => {
    const sql = await memorySql();
    await saveDeal(sql, { ...deal, id: 'DX' } as Deal);
    const t0 = new Date('2026-12-13T10:00:00Z');
    expect(await claimDeal(sql, 'DX', 'aaaaaaa', t0)).toBe(true);
    expect(await claimDeal(sql, 'DX', 'bbbbbbb', new Date('2026-12-13T10:05:00Z'))).toBe(false);
    expect(await claimDeal(sql, 'DX', 'ccccccc', new Date('2026-12-13T10:11:00Z'))).toBe(true);
    await sql.exec("UPDATE deals SET status = 'applying:old', claimed_at = NULL WHERE id = 'DX'");
    expect(await claimDeal(sql, 'DX', 'ddddddd', t0)).toBe(true);
  });
});
