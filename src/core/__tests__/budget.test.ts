import { describe, it, expect } from 'vitest';
import { Budget, BudgetExhausted } from '../budget';
import { MemoryKv } from '../../test/fakes';

const day = (d: string) => () => new Date(`${d}T12:00:00Z`);

describe('Budget', () => {
  it('throws BudgetExhausted when killSwitch is on', async () => {
    const b = new Budget(new MemoryKv(), { dailyTokenCap: 1000, killSwitch: true });
    await expect(b.assertAvailable()).rejects.toBeInstanceOf(BudgetExhausted);
  });
  it('throws BudgetExhausted once today usage >= dailyTokenCap', async () => {
    const b = new Budget(new MemoryKv(), { dailyTokenCap: 1000, killSwitch: false }, day('2026-12-13'));
    await b.assertAvailable();
    await b.charge(1000);
    await expect(b.assertAvailable()).rejects.toBeInstanceOf(BudgetExhausted);
  });
  it('resets usage on a new UTC day', async () => {
    const kv = new MemoryKv();
    await new Budget(kv, { dailyTokenCap: 1000, killSwitch: false }, day('2026-12-13')).charge(1000);
    const next = new Budget(kv, { dailyTokenCap: 1000, killSwitch: false }, day('2026-12-14'));
    expect(await next.remainingToday()).toBe(1000);
    expect(kv.data.get('budget:2026-12-13')).toBe(1000);
  });
});
