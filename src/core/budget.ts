import type { Kv } from '../platform/kvs';
import type { Settings } from './types';

export class BudgetExhausted extends Error {
  constructor(reason: string) { super(`Budget exhausted: ${reason}`); this.name = 'BudgetExhausted'; }
}

export class Budget {
  constructor(
    private kv: Kv,
    private settings: Pick<Settings, 'dailyTokenCap' | 'killSwitch'>,
    private now: () => Date = () => new Date(),
  ) {}

  private key() { return `budget:${this.now().toISOString().slice(0, 10)}`; }
  private async used() { return (await this.kv.get<number>(this.key())) ?? 0; }

  async assertAvailable(): Promise<void> {
    if (this.settings.killSwitch) throw new BudgetExhausted('kill switch on');
    if ((await this.used()) >= this.settings.dailyTokenCap) throw new BudgetExhausted('daily token cap reached');
  }
  // ponytail: read-modify-write on KVS is not atomic; concurrent consumers can undercount slightly. Fine for a soft cap.
  async charge(tokens: number): Promise<void> { await this.kv.set(this.key(), (await this.used()) + tokens); }
  async remainingToday(): Promise<number> { return Math.max(0, this.settings.dailyTokenCap - (await this.used())); }
}
