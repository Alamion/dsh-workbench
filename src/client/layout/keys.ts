/**
 * A tab of the layout as a string: `s:<session id>` for a conversation, `t:<tool id>` for a tool
 * page (the session board later). Strings keep order, dedup and the stored layout simple.
 */
export type TabKey = string;

export const sessionKey = (sessionId: string): TabKey => `s:${sessionId}`;

export const sessionIdOf = (key: TabKey): string | null =>
    key.startsWith('s:') && key.length > 2 ? key.slice(2) : null;
