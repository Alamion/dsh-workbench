// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { HostProps, SessionRow, SessionsFace } from '../src/client/host';
import { installWorkspace } from '../src/client/install';

const rows: Record<string, SessionRow> = {
    a: { id: 'a', title: 'Session A', updatedAt: 1 },
};
const snapshot = { ids: ['a'], byId: rows, phase: 'ready' as const };

const sessions: SessionsFace = {
    list: { getSnapshot: () => snapshot, subscribe: () => () => {} },
    retain: () => ({ release: () => {} }),
    binding: (id) => ({ id }),
    retainInfo: () => ({ getSnapshot: () => 0, subscribe: () => () => {} }),
};

const rect = (left: number, top: number, width: number, height: number): DOMRect =>
    ({
        left,
        top,
        width,
        height,
        right: left + width,
        bottom: top + height,
        x: left,
        y: top,
        toJSON: () => ({}),
    }) as DOMRect;

function installGeometry(): void {
    HTMLElement.prototype.getBoundingClientRect = function getBoundingClientRect() {
        if (this.classList.contains('wb-area')) return rect(0, 0, 1200, 800);
        const slot = this.closest('.wb-slot');
        if (slot === null || slot.hasAttribute('data-hidden')) return rect(0, 0, 0, 0);
        const style = (slot as HTMLElement).style;
        return rect(
            Number.parseFloat(style.left) || 0,
            Number.parseFloat(style.top) || 0,
            Number.parseFloat(style.width) || 0,
            Number.parseFloat(style.height) || 0
        );
    };
}

function fakeCtx(hasMenus: boolean) {
    const registered: unknown[] = [];
    const slotRegistrations: Array<{
        options: { name: string; children?: Record<string, unknown> };
        component: (props: HostProps) => React.ReactNode;
    }> = [];
    const menu = {
        register: (contribution: unknown) => {
            registered.push(contribution);
            return () => {};
        },
        open: () => {},
    };
    let Entry: ((props: HostProps) => React.ReactNode) | null = null;
    const slots = {
        inject: (_name: string, callback: () => () => void) => {
            callback();
            return () => {};
        },
        register: (
            options: { name: string; children?: Record<string, unknown> },
            component: (props: HostProps) => React.ReactNode
        ) => {
            slotRegistrations.push({ options, component });
            if (options.name === 'main') Entry = component;
            return () => {};
        },
        entries: () => [],
        subscribe: () => () => {},
    };
    const ctx = {
        slots,
        sessions,
        locale: undefined,
        get: (name: string) => (name === 'contextMenus' && hasMenus ? menu : undefined),
        effect: (callback: () => () => void) => {
            callback();
        },
    };
    return {
        ctx,
        registered,
        slotRegistrations,
        menu,
        entry: () => {
            if (Entry === null) throw new Error('entry not registered');
            return Entry;
        },
    };
}

const hostProps: HostProps = {
    t: (key) => key,
    SessionProvider: ({ children }) => <>{children}</>,
    renderFactorySlot: () => <div>conversation</div>,
};

describe('installWorkspace', () => {
    beforeEach(() => {
        localStorage.clear();
        localStorage.setItem(
            'dsh-workbench:layout:v1',
            JSON.stringify({
                version: 1,
                state: {
                    root: { type: 'group', id: 'g1', tabs: ['s:a'], shown: 's:a' },
                    recent: ['s:a'],
                    locked: [],
                    maximized: null,
                    views: {},
                },
            })
        );
        installGeometry();
    });
    afterEach(() => cleanup());

    it('falls back to toggling the lock when the menu service is absent', async () => {
        const fake = fakeCtx(false);
        const dispose = installWorkspace(fake.ctx as never);
        const Entry = fake.entry();
        render(<Entry {...hostProps} />);
        await screen.findByText('Session A');
        const tab = screen.getByText('Session A').closest('[role="tab"]') as HTMLElement;

        fireEvent.contextMenu(tab);
        await waitFor(() => expect(tab.querySelector('.wb-tab-lock')).not.toBeNull());
        dispose();
    });

    it('registers open/lock contributions when the menu service is present', async () => {
        const fake = fakeCtx(true);
        const dispose = installWorkspace(fake.ctx as never);
        const Entry = fake.entry();
        render(<Entry {...hostProps} />);
        await screen.findByText('Session A');

        const main = fake.slotRegistrations.find((item) => item.options.name === 'main');
        expect(main?.options.children).toMatchObject({
            'dsh-workbench.pane': { kind: 'single', scope: 'session-maybe' },
            'dsh-workbench.view.utilities': { kind: 'list', scope: 'root' },
        });
        expect(
            fake.slotRegistrations.some((item) => item.options.name === 'dsh-workbench.pane')
        ).toBe(true);
        expect(fake.registered).toHaveLength(1);
        const contribution = fake.registered[0] as {
            resolve: (target: { sessionId: string }) => Array<{ label: string; run?: () => void }>;
        };
        const actions = contribution.resolve({ sessionId: 'a' });
        expect(actions.map((action) => action.label)).toEqual([
            'Open in Workbench pane',
            'Lock tab',
        ]);
        dispose();
    });
});
