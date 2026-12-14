import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SessionsFace } from '../src/client/host';
import { acquireSession, forgetSession } from '../src/client/layout/retain';

interface RetainOptions {
    source: string;
    facets?: { conversation: boolean };
}

interface FakeHandle {
    released: number;
    release: () => void;
}

function fakeSessions(outcome: 'ok' | 'unknown') {
    const calls: { id: string; options: RetainOptions }[] = [];
    const handles: FakeHandle[] = [];
    return {
        calls,
        handles,
        sessions: {
            retain(id: string, options: RetainOptions) {
                calls.push({ id, options });
                if (outcome === 'unknown')
                    throw new Error(`sessions.retain: unknown session ${id}`);
                const handle: FakeHandle = {
                    released: 0,
                    release() {
                        handle.released += 1;
                    },
                };
                handles.push(handle);
                return handle;
            },
        },
    };
}

describe('acquireSession', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('keeps one handle across a move inside the grace window', () => {
        const { sessions, calls, handles } = fakeSessions('ok');
        const releaseA = acquireSession(sessions, 'move');
        releaseA();
        const releaseB = acquireSession(sessions, 'move');
        vi.advanceTimersByTime(400);
        expect(calls).toHaveLength(1);
        expect(handles[0]!.released).toBe(0);
        releaseB();
        vi.advanceTimersByTime(600);
        expect(handles[0]!.released).toBe(1);
    });

    it('waits for the last reference before releasing', () => {
        const { sessions, handles } = fakeSessions('ok');
        const releaseA = acquireSession(sessions, 'count');
        const releaseB = acquireSession(sessions, 'count');
        releaseA();
        vi.advanceTimersByTime(1000);
        expect(handles[0]!.released).toBe(0);
        releaseB();
        vi.advanceTimersByTime(600);
        expect(handles[0]!.released).toBe(1);
    });

    it('retries without the conversation facet before giving up', () => {
        const calls: RetainOptions[] = [];
        const handle = {
            released: 0,
            release() {
                this.released += 1;
            },
        };
        const sessions: SessionsFace = {
            retain(_id: string, options: RetainOptions) {
                calls.push(options);
                if (calls.length === 1) throw new Error('facets unsupported');
                return handle;
            },
        };
        acquireSession(sessions, 'retry');
        expect(calls).toHaveLength(2);
        expect(calls[0]!.facets).toEqual({ conversation: true });
        expect(calls[1]!.facets).toBeUndefined();
    });

    it('calls retain with the service as its receiver', () => {
        let receiverOk = false;
        const sessions = {
            closed: false,
            retain(this: { closed: boolean }) {
                receiverOk = this.closed === false;
                return { release: () => {} };
            },
        } as unknown as SessionsFace;
        acquireSession(sessions, 'receiver');
        expect(receiverOk).toBe(true);
    });

    it('forgets a session immediately', () => {
        const { sessions, handles } = fakeSessions('ok');
        const release = acquireSession(sessions, 'forget');
        expect(handles[0]!.released).toBe(0);
        release();
        forgetSession(sessions, 'forget');
        expect(handles[0]!.released).toBe(1);
    });

    it('keeps the reference map per service identity', () => {
        const first = fakeSessions('ok');
        const second = fakeSessions('ok');
        acquireSession(first.sessions, 'same');
        acquireSession(second.sessions, 'same');
        expect(first.calls).toHaveLength(1);
        expect(second.calls).toHaveLength(1);
    });

    it('throws on an unknown session and leaves no entry behind', () => {
        const { sessions, calls } = fakeSessions('unknown');
        expect(() => acquireSession(sessions, 'gone')).toThrow(/unknown session/);
        expect(calls).toHaveLength(2);
        // A later acquire starts from a clean entry and retries the service.
        expect(() => acquireSession(sessions, 'gone')).toThrow(/unknown session/);
        expect(calls).toHaveLength(4);
    });
});
