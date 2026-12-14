import { expect, it, vi } from 'vitest';

import { selectSession } from '../src/client/navigation';

it('does not re-retain the current host session on a pane focus change', () => {
    const host = {
        selection: { getSnapshot: () => ({ sessionId: 'current' }) },
        openSession: vi.fn(),
    };
    selectSession(host, 'current');
    selectSession(host, null);
    selectSession(host, 'next');
    expect(host.openSession.mock.calls).toEqual([['next']]);
});
