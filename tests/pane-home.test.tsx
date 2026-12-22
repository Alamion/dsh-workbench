// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    PANE_SLOT,
    resolvePaneShell,
    SessionPaneContent,
    VIEW_UTILITIES_SLOT,
} from '../src/client/conversation';
import type {
    HostProps,
    SessionRow,
    SessionsFace,
    SlotEntriesFace,
    UiWorkspaceFace,
} from '../src/client/host';
import { Workspace } from '../src/client/workspace';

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

const rows: Record<string, SessionRow> = {
    a: { id: 'a', title: 'Session A', blank: true, updatedAt: 3 },
    b: { id: 'b', title: 'Session B', blank: true, updatedAt: 2 },
    c: { id: 'c', title: 'Session C', blank: true, updatedAt: 1 },
};

const snapshot = { ids: ['a', 'b', 'c'], byId: rows, phase: 'ready' as const };
const workspacesSnapshot = {
    items: [
        { workspaceId: 'w1', title: 'W1', sessionIds: ['a'] },
        { workspaceId: 'w2', title: 'W2', sessionIds: ['c'] },
    ],
};

function fakeSessions(): SessionsFace {
    return {
        list: { getSnapshot: () => snapshot, subscribe: () => () => {} },
        retain: () => ({ release: () => {} }),
        binding: (id) => ({ id }),
        retainInfo: () => ({ getSnapshot: () => 0, subscribe: () => () => {} }),
    };
}

const twoPaneLayout = (first = 'a', second = 'b') => ({
    version: 1,
    state: {
        root: {
            type: 'split',
            direction: 'row',
            children: [
                { type: 'group', id: 'g1', tabs: [`s:${first}`], shown: `s:${first}` },
                { type: 'group', id: 'g2', tabs: [`s:${second}`], shown: `s:${second}` },
            ],
            weights: [1, 1],
        },
        recent: [`s:${first}`, `s:${second}`],
        locked: [],
        maximized: null,
        views: {},
    },
});

const onePaneLayout = (id = 'a') => ({
    version: 1,
    state: {
        root: { type: 'group', id: 'g1', tabs: [`s:${id}`], shown: `s:${id}` },
        recent: [`s:${id}`],
        locked: [],
        maximized: null,
        views: {},
    },
});

describe('pane home phase', () => {
    const blank = {
        blank: true,
        awaitingFirstTurn: true,
        running: false,
        promptAttempted: false,
        openState: 'open' as const,
    };
    const empty = { activeTargets: new Set<string>() };

    it('shows the hero for a blank session whose summary is known', () => {
        expect(resolvePaneShell(blank, empty, true)).toEqual({ phase: 'hero', hero: true });
    });

    it('keeps the composer hidden while a possibly non-blank session loads', () => {
        expect(resolvePaneShell({ ...blank, openState: 'loading' }, empty, undefined)).toEqual({
            phase: 'settling',
            hero: false,
        });
        expect(resolvePaneShell({ ...blank, openState: 'loading' }, empty, false)).toEqual({
            phase: 'settling',
            hero: false,
        });
    });

    it('exempts a summary-blank session from settling', () => {
        expect(resolvePaneShell({ ...blank, openState: 'loading' }, empty, true)).toEqual({
            phase: 'hero',
            hero: true,
        });
    });

    it('docks the composer once a session has activity', () => {
        expect(
            resolvePaneShell(
                { ...blank, blank: false, awaitingFirstTurn: false, openState: 'open' },
                empty,
                false
            )
        ).toEqual({ phase: 'active', hero: false });
        expect(resolvePaneShell({ ...blank, running: true }, empty, true)).toEqual({
            phase: 'active',
            hero: false,
        });
        expect(resolvePaneShell({ ...blank, promptAttempted: true }, empty, true)).toEqual({
            phase: 'active',
            hero: false,
        });
    });

    it('falls back to the docked composer without host session hooks', () => {
        expect(resolvePaneShell(undefined, empty, true)).toEqual({
            phase: 'active',
            hero: false,
        });
    });
});

describe('SessionPaneContent bridge', () => {
    it('renders the embedded conversation with its own phase and workspace handler', async () => {
        const renderFactorySlot = vi.fn(() => <div className="factory-probe" />);
        const onWorkspaceSelected = vi.fn(async () => {});
        const host = {
            sessions: fakeSessions(),
            renderFactorySlot,
            t: (key: string) => key,
        } as HostProps;
        const props = {
            host,
            translate: (key: string) => key,
            sessionId: 'a',
            useSession: <S,>(select: (value: unknown) => S) =>
                select({
                    blank: true,
                    awaitingFirstTurn: true,
                    running: false,
                    promptAttempted: false,
                    openState: 'open',
                }),
            useConversation: <S,>(select: (value: unknown) => S) =>
                select({ activeTargets: new Set<string>() }),
            useSessions: <S,>(select: (value: unknown) => S) => select({ byId: rows }),
            onWorkspaceSelected,
        } as unknown as Parameters<typeof SessionPaneContent>[0];
        const view = render(<SessionPaneContent {...props} />);
        expect(renderFactorySlot).toHaveBeenCalledWith(
            'conversation.content',
            expect.objectContaining({
                variant: 'embedded',
                phase: 'hero',
                hero: true,
                onWorkspaceSelected: expect.any(Function),
            })
        );
        const call = renderFactorySlot.mock.calls[0] as unknown as [
            string,
            { onWorkspaceSelected: (w: string, adopt: (id: string) => void) => Promise<void> },
        ];
        const adopt = vi.fn();
        await act(async () => {
            await call[1].onWorkspaceSelected('w2', adopt);
        });
        expect(onWorkspaceSelected).toHaveBeenCalledWith('w2', adopt);
        view.rerender(
            <SessionPaneContent
                {...props}
                useSession={(select) =>
                    select({
                        blank: true,
                        awaitingFirstTurn: true,
                        running: false,
                        promptAttempted: false,
                        openState: 'loading',
                    }) as never
                }
                useSessions={(select) =>
                    select({ byId: { a: { ...rows.a!, blank: false } } }) as never
                }
            />
        );
        expect(renderFactorySlot).toHaveBeenLastCalledWith(
            'conversation.content',
            expect.objectContaining({ phase: 'settling', hero: false })
        );
    });
});

describe('pane-local workspace selection', () => {
    beforeEach(() => {
        localStorage.clear();
        installGeometry();
    });
    afterEach(() => cleanup());

    function mountWorkspace(
        layout: unknown,
        options: {
            connectWorkspace?: UiWorkspaceFace['connectWorkspace'];
            sessions?: SessionsFace;
            slots?: SlotEntriesFace;
            viewAdapter?: HostProps['viewAdapter'];
            renderSlot?: HostProps['renderSlot'];
        } = {}
    ) {
        localStorage.setItem('dsh-workbench:layout:v1', JSON.stringify(layout));
        const adoptCalls: string[] = [];
        const renderSlot =
            options.renderSlot ??
            vi.fn((name: string, props: Record<string, unknown>) => {
                if (name !== PANE_SLOT) return null;
                const select = props.onWorkspaceSelected as
                    | ((workspaceId: string, adopt: (id: string) => void) => Promise<void>)
                    | undefined;
                return (
                    <button
                        type="button"
                        className="pick-ws"
                        onClick={() => {
                            void select?.('w2', (id) => adoptCalls.push(id)).catch(() => {});
                        }}
                    >
                        pick
                    </button>
                );
            });
        const host: HostProps = {
            sessions: options.sessions ?? fakeSessions(),
            t: (key) => key,
            SessionProvider: ({ children }) => <>{children}</>,
            renderFactorySlot: () => <div className="fake-conversation" />,
            renderSlot,
            slots: options.slots,
            uiWorkspace: {
                connectWorkspace: options.connectWorkspace ?? (async () => 'c'),
            },
            workspaces: {
                list: {
                    getSnapshot: () => workspacesSnapshot,
                    subscribe: () => () => {},
                },
            },
        };
        const view = render(<Workspace {...host} viewAdapter={options.viewAdapter} />);
        return { host, view, adoptCalls };
    }

    it('switches only the picking pane and adopts the draft into the workspace blank', async () => {
        const { adoptCalls, view } = mountWorkspace(twoPaneLayout('a', 'b'));
        await waitFor(() => expect(document.querySelectorAll('.wb-pane')).toHaveLength(2));
        const firstPick = document.querySelectorAll('.wb-pane')[0]?.querySelector('.pick-ws');
        fireEvent.click(firstPick!);
        await waitFor(() => expect(adoptCalls).toEqual(['c']));
        await waitFor(() =>
            expect(
                document
                    .querySelectorAll('.wb-pane')[0]
                    ?.querySelector('.wb-tab[data-active]')
                    ?.getAttribute('title')
            ).toBe('Session C')
        );
        expect(
            document
                .querySelectorAll('.wb-pane')[1]
                ?.querySelector('.wb-tab[data-active]')
                ?.getAttribute('title')
        ).toBe('Session B');
        // Picking the same workspace again changes nothing and does not adopt again.
        const secondPick = document.querySelectorAll('.wb-pane')[0]?.querySelector('.pick-ws');
        fireEvent.click(secondPick!);
        await new Promise((resolve) => setTimeout(resolve, 30));
        expect(adoptCalls).toEqual(['c']);
        view.unmount();
    });

    it('leaves both panes and drafts untouched when the workspace blank is already shown elsewhere', async () => {
        const { adoptCalls, view } = mountWorkspace(twoPaneLayout('a', 'c'));
        await waitFor(() => expect(document.querySelectorAll('.wb-pane')).toHaveLength(2));
        fireEvent.click(document.querySelectorAll('.wb-pane')[0]!.querySelector('.pick-ws')!);
        await new Promise((resolve) => setTimeout(resolve, 30));
        expect(adoptCalls).toEqual([]);
        expect(
            document
                .querySelectorAll('.wb-pane')[0]
                ?.querySelector('.wb-tab[data-active]')
                ?.getAttribute('title')
        ).toBe('Session A');
        expect(
            document
                .querySelectorAll('.wb-pane')[1]
                ?.querySelector('.wb-tab[data-active]')
                ?.getAttribute('title')
        ).toBe('Session C');
        view.unmount();
    });
});

describe('view utilities slot', () => {
    beforeEach(() => {
        localStorage.clear();
        installGeometry();
    });
    afterEach(() => cleanup());

    function mountUtilities(entries: unknown[]) {
        const listeners = new Set<() => void>();
        const slots: SlotEntriesFace = {
            entries: (name) => (name === VIEW_UTILITIES_SLOT ? entries : []),
            subscribe: (name, listener) => {
                if (name !== VIEW_UTILITIES_SLOT) return () => {};
                listeners.add(listener);
                return () => listeners.delete(listener);
            },
        };
        const renderSlot = vi.fn((name: string, props: Record<string, unknown>) => {
            if (name !== VIEW_UTILITIES_SLOT) return null;
            const row = props.row as SessionRow | undefined;
            return (
                <span
                    className="util-probe"
                    data-pane={String(props.paneId)}
                    data-row={row?.id ?? 'none'}
                />
            );
        });
        const host: HostProps = {
            sessions: fakeSessions(),
            t: (key) => key,
            SessionProvider: ({ children }) => <>{children}</>,
            renderFactorySlot: () => <div className="fake-conversation" />,
            renderSlot,
            slots,
        };
        localStorage.setItem('dsh-workbench:layout:v1', JSON.stringify(onePaneLayout('a')));
        const view = render(<Workspace {...host} />);
        return {
            view,
            renderSlot,
            addEntry: () => {
                entries.push({ entry: true });
                for (const listener of listeners) listener();
            },
        };
    }

    it('reserves no row space without ViewBar tabs or slot consumers', async () => {
        const { view } = mountUtilities([]);
        await screen.findByText('Session A');
        expect(document.querySelector('.wb-view-row')).toBeNull();
        expect(document.querySelector('.wb-view-utilities')).toBeNull();
        view.unmount();
    });

    it('renders consumers beside ViewBar with shown session id and row props', async () => {
        const adapter = {
            tabs: () => [
                { id: 'chat', label: 'Chat' },
                { id: 'trajectory', label: 'Trajectory' },
            ],
            active: () => 'chat',
            select: () => true,
        };
        const entries: unknown[] = [];
        const listeners = new Set<() => void>();
        const slots: SlotEntriesFace = {
            entries: (name) => (name === VIEW_UTILITIES_SLOT ? entries : []),
            subscribe: (name, listener) => {
                if (name !== VIEW_UTILITIES_SLOT) return () => {};
                listeners.add(listener);
                return () => listeners.delete(listener);
            },
        };
        const renderSlot = vi.fn((name: string, props: Record<string, unknown>) => {
            if (name !== VIEW_UTILITIES_SLOT) return null;
            const row = props.row as SessionRow | undefined;
            return (
                <span
                    className="util-probe"
                    data-pane={String(props.paneId)}
                    data-row={row?.id ?? 'none'}
                />
            );
        });
        localStorage.setItem('dsh-workbench:layout:v1', JSON.stringify(onePaneLayout('a')));
        render(
            <Workspace
                sessions={fakeSessions()}
                t={(key) => key}
                SessionProvider={({ children }) => <>{children}</>}
                renderFactorySlot={() => <div className="fake-conversation" />}
                renderSlot={renderSlot}
                slots={slots}
                viewAdapter={adapter}
            />
        );
        await screen.findByText('Session A');
        const row = document.querySelector('.wb-view-row');
        expect(row?.querySelector('.wb-views')).not.toBeNull();
        expect(row?.querySelector('.wb-view-utilities')).toBeNull();
        act(() => {
            entries.push({ entry: true });
            for (const listener of listeners) listener();
        });
        await waitFor(() =>
            expect(document.querySelector('.wb-view-utilities .util-probe')).not.toBeNull()
        );
        expect(document.querySelector('.util-probe')?.getAttribute('data-pane')).toBe('a');
        expect(document.querySelector('.util-probe')?.getAttribute('data-row')).toBe('a');
        expect(renderSlot).toHaveBeenCalledWith(VIEW_UTILITIES_SLOT, {
            paneId: 'a',
            row: rows.a!,
        });
        expect(document.querySelector('.wb-view-row')?.firstElementChild?.className).toBe(
            'wb-views'
        );
    });

    it('renders utilities without a view adapter', async () => {
        const entries: unknown[] = [];
        const listeners = new Set<() => void>();
        const slots: SlotEntriesFace = {
            entries: (name) => (name === VIEW_UTILITIES_SLOT ? entries : []),
            subscribe: (name, listener) => {
                if (name !== VIEW_UTILITIES_SLOT) return () => {};
                listeners.add(listener);
                return () => listeners.delete(listener);
            },
        };
        const renderSlot = vi.fn((name: string, props: Record<string, unknown>) =>
            name === VIEW_UTILITIES_SLOT ? (
                <span className="util-probe" data-pane={String(props.paneId)} />
            ) : null
        );
        localStorage.setItem('dsh-workbench:layout:v1', JSON.stringify(onePaneLayout('a')));
        render(
            <Workspace
                sessions={fakeSessions()}
                t={(key) => key}
                SessionProvider={({ children }) => <>{children}</>}
                renderFactorySlot={() => <div className="fake-conversation" />}
                renderSlot={renderSlot}
                slots={slots}
                viewAdapter={null}
            />
        );
        await screen.findByText('Session A');
        expect(document.querySelector('.wb-view-row')).toBeNull();
        act(() => {
            entries.push({ entry: true });
            for (const listener of listeners) listener();
        });
        await waitFor(() => expect(document.querySelector('.util-probe')).not.toBeNull());
        expect(document.querySelector('.wb-view-row .wb-views')).toBeNull();
        expect(document.querySelector('.util-probe')?.getAttribute('data-pane')).toBe('a');
    });
});
