export interface Publisher { publish(channel: string, payload: unknown): Promise<void> }

export const forgeRealtime: Publisher = {
  async publish(channel, payload) {
    const { publishGlobal } = await import('@forge/realtime');
    await publishGlobal(channel, payload as Record<string, unknown>);
  },
};
