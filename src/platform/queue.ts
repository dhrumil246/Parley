export type QueueName = 'decision-extract' | 'summit-round' | 'forecast' | 'history-scan';
export interface Enqueuer { push(queue: QueueName, payload: unknown): Promise<void> }
