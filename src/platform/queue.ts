export type QueueName = 'decision-extract' | 'summit-round' | 'forecast' | 'history-scan';
export interface Enqueuer { push(queue: QueueName, payload: unknown): Promise<void> }

export const forgeQueues: Enqueuer = {
  async push(queue, payload) {
    const { Queue } = await import('@forge/events');
    await new Queue({ key: queue }).push({ body: payload as Record<string, unknown> } as never);
  },
};
