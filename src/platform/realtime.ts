export interface Publisher { publish(channel: string, payload: unknown): Promise<void> }
