export interface Publisher { publish(channel: string, payload: unknown): Promise<void> }

export const forgeRealtime: Publisher = {
  async publish(channel, payload) {
    const { publish } = await import('@forge/realtime');
    await publish(channel, payload as Record<string, unknown>);
  },
};
