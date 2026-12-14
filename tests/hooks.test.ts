import { describe, expect, it } from 'vitest';

import { snapshotReady } from '../src/client/hooks';
import type { SessionListSnapshot } from '../src/client/host';

const snap = (value: Partial<SessionListSnapshot>): SessionListSnapshot =>
    value as SessionListSnapshot;

describe('catalogue readiness', () => {
    it('never treats a pending snapshot as ready, even with rows', () => {
        expect(snapshotReady(undefined)).toBe(false);
        expect(snapshotReady(snap({ phase: 'pending', ids: ['a'] }))).toBe(false);
        expect(snapshotReady(snap({ phase: 'error', ids: ['a'] }))).toBe(false);
        expect(snapshotReady(snap({ phase: 'ready', ids: [] }))).toBe(false);
    });

    it('requires rows even when the host reports ready', () => {
        expect(snapshotReady(snap({ phase: 'ready', ids: ['a'] }))).toBe(true);
        expect(snapshotReady(snap({ ids: ['a'] }))).toBe(true);
        expect(snapshotReady(snap({ ids: [] }))).toBe(false);
    });
});
