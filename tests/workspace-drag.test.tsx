// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createContext, useContext } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type {
    HostProps,
    SessionRow,
    SessionsFace,
    SidebarRightFace,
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

const slotRect = (element: Element): DOMRect | null => {
    const slot = element.closest('.wb-slot');
    if (slot === null) return null;
    if (slot.hasAttribute('data-hidden')) return null;
    const style = (slot as HTMLElement).style;
    return rect(
        Number.parseFloat(style.left) || 0,
        Number.parseFloat(style.top) || 0,
        Number.parseFloat(style.width) || 0,
        Number.parseFloat(style.height) || 0
    );
};

let areaWidth = 1200;

function installGeometry(): void {
    HTMLElement.prototype.getBoundingClientRect = function getBoundingClientRect() {
        if (this.classList.contains('wb-area')) return rect(0, 0, areaWidth, 800);
        return slotRect(this) ?? rect(0, 0, 0, 0);
    };
    document.elementFromPoint = (x: number, y: number) => {
        for (const slot of Array.from(document.querySelectorAll('.wb-slot'))) {
            if (slot.hasAttribute('data-hidden')) continue;
            const box = slotRect(slot);
            if (
                box !== null &&
                x >= box.left &&
                x <= box.right &&
                y >= box.top &&
                y <= box.bottom
            ) {
                return slot.querySelector('.wb-pane');
            }
        }
        return null;
    };
}

const rows: Record<string, SessionRow> = {
    a: { id: 'a', title: 'Session A', updatedAt: 3 },
    b: { id: 'b', title: 'Session B', updatedAt: 2 },
    c: { id: 'c', title: 'Session C', updatedAt: 1 },
    d: { id: 'd', title: 'Session D', updatedAt: 0 },
};

const snapshot = { ids: ['a', 'b', 'c', 'd'], byId: rows, phase: 'ready' as const };

function fakeSessions(): SessionsFace {
    return {
        list: {
            getSnapshot: () => snapshot,
            subscribe: () => () => {},
        },
        retain: () => ({ release: () => {} }),
        binding: (id) => ({ id }),
        retainInfo: () => ({ getSnapshot: () => 0, subscribe: () => () => {} }),
    };
}

const host: HostProps = {
    sessions: fakeSessions(),
    t: (key) => key,
    SessionProvider: ({ children }) => <>{children}</>,
    renderFactorySlot: () => <div className="fake-conversation" />,
};

const pointer = (type: string, target: EventTarget, x: number, y: number, pointerId = 1): void => {
    const event = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        button: 0,
        clientX: x,
        clientY: y,
    });
    Object.defineProperty(event, 'pointerId', { value: pointerId });
    target.dispatchEvent(event);
};

const tabByTitle = (title: string): HTMLElement => {
    const label = screen.getByText(title);
    const tab = label.closest('[role="tab"]');
    if (tab === null) throw new Error(`no tab for ${title}`);
    return tab as HTMLElement;
};

function mutableSessions() {
    let current: { ids: string[]; byId: Record<string, SessionRow>; phase: 'pending' | 'ready' } = {
        ids: ['a', 'b', 'c', 'd'],
        byId: rows,
        phase: 'ready',
    };
    const listeners = new Set<() => void>();
    const sessions: SessionsFace = {
        list: {
            getSnapshot: () => current,
            subscribe: (listener) => {
                listeners.add(listener);
                return () => listeners.delete(listener);
            },
        },
        retain: () => ({ release: () => {} }),
        binding: (id) => ({ id }),
        retainInfo: () => ({ getSnapshot: () => 0, subscribe: () => () => {} }),
        create: async () => 'new',
    };
    return {
        sessions,
        setIds(ids: string[]) {
            current = { ...current, ids };
            for (const listener of listeners) listener();
        },
        setSnapshot(next: typeof current) {
            current = next;
            for (const listener of listeners) listener();
        },
    };
}

const defaultLayout = (tabs: string[] = ['s:a', 's:b', 's:c'], shown = tabs[0]!) => ({
    version: 1,
    state: {
        root: { type: 'group', id: 'g1', tabs, shown },
        recent: tabs,
        locked: [],
        maximized: null,
        views: {},
    },
});

const openActions = () => fireEvent.click(screen.getByLabelText('paneActions'));
const splitRight = () => {
    openActions();
    fireEvent.click(screen.getByRole('menuitem', { name: 'splitRight' }));
};

const mount = (sessions: SessionsFace = fakeSessions(), seed = true) => {
    if (seed) localStorage.setItem('dsh-workbench:layout:v1', JSON.stringify(defaultLayout()));
    return render(<Workspace {...host} sessions={sessions} openSessionMenu={undefined} />);
};

describe('dragging a tab between panes', () => {
    beforeEach(() => {
        localStorage.clear();
        areaWidth = 1200;
        installGeometry();
    });
    afterEach(() => {
        cleanup();
        for (const row of Array.from(document.querySelectorAll('[data-row-key]'))) row.remove();
    });

    it('reveals a waiting tab and undoes geometry without restoring removed tabs', () => {
        localStorage.setItem('dsh-workbench:layout:v1', JSON.stringify(defaultLayout()));
        render(
            <Workspace
                {...host}
                useSessionStatus={(select) =>
                    select(
                        new Map([
                            ['c', { running: true, pendingInteraction: { kind: 'question' } }],
                        ])
                    )
                }
            />
        );
        expect(screen.queryByText('title')).toBeNull();
        fireEvent.click(screen.getByLabelText('layout2'));
        expect(document.querySelectorAll('.wb-pane')).toHaveLength(2);
        expect(screen.queryByLabelText('running: 1')).toBeNull();
        fireEvent.click(screen.getByLabelText('waiting: 1'));
        fireEvent.click(document.querySelector('.wb-attention button[title="Session C"]')!);
        expect(tabByTitle('Session C').hasAttribute('data-active')).toBe(true);
        fireEvent.click(screen.getByLabelText('undoLayout'));
        expect(document.querySelectorAll('.wb-pane')).toHaveLength(1);
        fireEvent.click(screen.getByLabelText('layout2'));
        fireEvent.click(document.querySelector('.wb-tab-close')!);
        expect((screen.getByLabelText('undoLayout') as HTMLButtonElement).disabled).toBe(true);
    });

    it('moves the tab into the pane under the pointer', async () => {
        mount();
        await screen.findByText('Session A');

        // One group holding three tabs; split the shown one to the right.
        splitRight();
        await waitFor(() => expect(document.querySelectorAll('.wb-pane')).toHaveLength(2));

        const panes = Array.from(document.querySelectorAll('.wb-pane'));
        const target = panes[1]!;
        const targetTab = target.querySelector('[role="tab"]') as HTMLElement;
        const box = targetTab.getBoundingClientRect();
        const source = tabByTitle('Session B');
        const from = source.getBoundingClientRect();
        expect(panes[1]!.textContent).not.toContain('Session B');
        // The geometry mock has no layout; point the hit-test at the target tab.
        document.elementFromPoint = () => targetTab;

        pointer('pointerdown', source, from.left + 5, from.top + 5);
        pointer('pointermove', window, from.left + 30, from.top + 30);
        pointer('pointermove', window, box.right - 4, box.top + box.height / 2);
        pointer('pointerup', window, box.right - 4, box.top + box.height / 2);

        await waitFor(() => {
            const right = document.querySelectorAll('.wb-pane')[1];
            expect(right?.textContent).toContain('Session B');
        });
    });

    it('splits a pane when a tab is dropped on its edge', async () => {
        mount();
        await screen.findByText('Session A');
        splitRight();
        await waitFor(() => expect(document.querySelectorAll('.wb-pane')).toHaveLength(2));
        const target = document.querySelectorAll('.wb-pane')[1]!;
        const box = target.getBoundingClientRect();
        const source = tabByTitle('Session B');
        const from = source.getBoundingClientRect();
        // Body hit-test (not a tab strip) at the right edge.
        document.elementFromPoint = () => target;

        pointer('pointerdown', source, from.left + 5, from.top + 5);
        pointer('pointermove', window, from.left + 30, from.top + 30);
        pointer('pointermove', window, box.right - 4, box.top + box.height / 2);
        await waitFor(() =>
            expect(document.querySelector('.wb-drop')?.getAttribute('data-side')).toBe('right')
        );
        pointer('pointerup', window, box.right - 4, box.top + box.height / 2);

        await waitFor(() => expect(document.querySelectorAll('.wb-pane')).toHaveLength(3));
        expect(document.querySelectorAll('.wb-pane')[2]?.textContent).toContain('Session B');
    });

    it('does not move a tab dropped on another pane body', async () => {
        mount();
        await screen.findByText('Session A');
        splitRight();
        await waitFor(() => expect(document.querySelectorAll('.wb-pane')).toHaveLength(2));
        const target = document.querySelectorAll('.wb-pane')[1]!;
        const box = target.getBoundingClientRect();
        const source = tabByTitle('Session B');
        const from = source.getBoundingClientRect();

        pointer('pointerdown', source, from.left + 5, from.top + 5);
        pointer('pointermove', window, from.left + 30, from.top + 30);
        pointer('pointermove', window, box.left + box.width / 2, box.top + box.height / 2);
        expect(document.querySelector('.wb-drop')).toBeNull();
        pointer('pointerup', window, box.left + box.width / 2, box.top + box.height / 2);

        await new Promise((resolve) => setTimeout(resolve, 30));
        expect(document.querySelectorAll('.wb-pane')[0]?.textContent).toContain('Session B');
        expect(document.querySelectorAll('.wb-pane')[1]?.textContent).not.toContain('Session B');
        expect(document.querySelectorAll('.wb-pane')).toHaveLength(2);
    });

    it('accepts a session row dragged in from the sidebar', async () => {
        mount();
        await screen.findByText('Session A');
        const row = document.createElement('div');
        row.setAttribute('data-row-key', 'session:d');
        row.textContent = 'Session D';
        document.body.appendChild(row);
        const pane = document.querySelector('.wb-pane')!;
        const box = pane.getBoundingClientRect();

        // jsdom has no DragEvent; the handlers only read coordinates and targets.
        row.dispatchEvent(new MouseEvent('dragstart', { bubbles: true }));
        const dragPoint = {
            bubbles: true,
            cancelable: true,
            clientX: box.left + box.width / 2,
            clientY: box.top + box.height / 2,
        };
        window.dispatchEvent(new MouseEvent('dragover', dragPoint));
        window.dispatchEvent(new MouseEvent('drop', dragPoint));

        await screen.findByText('Session D');
        expect(document.querySelector('.wb-pane')?.textContent).toContain('Session D');
    });

    it('does not commit a tab drop on pointercancel or another pointer id', async () => {
        mount();
        await screen.findByText('Session A');
        splitRight();
        await waitFor(() => expect(document.querySelectorAll('.wb-pane')).toHaveLength(2));
        const target = document.querySelectorAll('.wb-pane')[1]!;
        const targetTab = target.querySelector('[role="tab"]') as HTMLElement;
        const box = targetTab.getBoundingClientRect();
        const source = tabByTitle('Session B');
        const from = source.getBoundingClientRect();
        document.elementFromPoint = () => targetTab;

        pointer('pointerdown', source, from.left + 5, from.top + 5);
        pointer('pointermove', window, from.left + 30, from.top + 30);
        pointer('pointermove', window, box.right - 4, box.top + box.height / 2);
        window.dispatchEvent(
            Object.assign(
                new MouseEvent('pointerup', {
                    bubbles: true,
                    clientX: box.right - 4,
                    clientY: box.top + box.height / 2,
                }),
                { pointerId: 2 }
            )
        );
        expect(document.querySelectorAll('.wb-pane')[0]?.textContent).toContain('Session B');

        window.dispatchEvent(
            Object.assign(
                new MouseEvent('pointercancel', {
                    bubbles: true,
                    clientX: box.right - 4,
                    clientY: box.top + box.height / 2,
                }),
                { pointerId: 1 }
            )
        );
        await waitFor(() =>
            expect(document.querySelectorAll('.wb-pane')[0]?.textContent).toContain('Session B')
        );
        expect(document.querySelectorAll('.wb-pane')[1]?.textContent).not.toContain('Session B');
    });

    it('leaves a sidebar drop outside the workspace to the host', async () => {
        mount();
        await screen.findByText('Session A');
        const row = document.createElement('div');
        row.setAttribute('data-row-key', 'session:d');
        document.body.appendChild(row);
        row.dispatchEvent(new MouseEvent('dragstart', { bubbles: true }));

        const pane = document.querySelector('.wb-pane')!;
        const box = pane.getBoundingClientRect();
        window.dispatchEvent(
            new MouseEvent('dragover', {
                bubbles: true,
                cancelable: true,
                clientX: box.left + 10,
                clientY: box.top + 10,
            })
        );
        await waitFor(() => expect(document.querySelector('.wb-drop')).not.toBeNull());
        window.dispatchEvent(
            new MouseEvent('dragover', {
                bubbles: true,
                cancelable: true,
                clientX: 4000,
                clientY: 4000,
            })
        );
        await waitFor(() => expect(document.querySelector('.wb-drop')).toBeNull());

        let defaultPrevented: boolean | null = null;
        const listener = (event: Event) => {
            defaultPrevented = event.defaultPrevented;
        };
        window.addEventListener('drop', listener);
        window.dispatchEvent(
            new MouseEvent('drop', {
                bubbles: true,
                cancelable: true,
                clientX: 4000,
                clientY: 4000,
            })
        );
        window.removeEventListener('drop', listener);
        expect(defaultPrevented).toBe(false);
        expect(screen.queryByText('Session D')).toBeNull();
    });

    it('collapses a pane when the divider is dragged far past its minimum', async () => {
        mount();
        await screen.findByText('Session A');
        splitRight();
        await waitFor(() => expect(document.querySelectorAll('.wb-pane')).toHaveLength(2));
        const divider = document.querySelector('.wb-divider') as HTMLElement;
        const left = Number.parseFloat(divider.style.left) || 0;
        const top = Number.parseFloat(divider.style.top) || 0;
        pointer('pointerdown', divider, left + 2, top + 40, 31);
        await new Promise((resolve) => setTimeout(resolve, 30));
        window.dispatchEvent(
            Object.assign(
                new MouseEvent('pointermove', {
                    bubbles: true,
                    clientX: 5,
                    clientY: top + 40,
                }),
                { pointerId: 31 }
            )
        );
        await new Promise((resolve) => setTimeout(resolve, 80));
        window.dispatchEvent(
            Object.assign(
                new MouseEvent('pointerup', {
                    bubbles: true,
                    clientX: 5,
                    clientY: top + 40,
                }),
                { pointerId: 31 }
            )
        );

        await waitFor(() => expect(document.querySelector('.wb-collapsed')).not.toBeNull());
        expect(document.querySelectorAll('.wb-pane')).toHaveLength(1);
        expect(document.querySelectorAll('.wb-divider')).toHaveLength(0);
    });

    it('collapses the primary pane with Enter on a focused divider', async () => {
        mount();
        await screen.findByText('Session A');
        splitRight();
        await waitFor(() => expect(document.querySelectorAll('.wb-pane')).toHaveLength(2));
        const divider = document.querySelector('.wb-divider') as HTMLElement;
        divider.focus();
        fireEvent.keyDown(divider, { key: 'Enter' });
        await waitFor(() => expect(document.querySelector('.wb-collapsed')).not.toBeNull());
        expect(document.querySelectorAll('.wb-pane')).toHaveLength(1);
    });

    it('navigates tabs with arrow keys and resizes a divider from the keyboard', async () => {
        mount();
        await screen.findByText('Session A');
        const tabA = tabByTitle('Session A');
        tabA.focus();
        fireEvent.keyDown(tabA, { key: 'ArrowRight' });
        await waitFor(() =>
            expect(tabByTitle('Session B').getAttribute('aria-selected')).toBe('true')
        );

        splitRight();
        await waitFor(() => expect(document.querySelectorAll('.wb-pane')).toHaveLength(2));
        const widths = () =>
            Array.from(document.querySelectorAll('.wb-slot'))
                .filter((slot) => !slot.hasAttribute('data-hidden'))
                .map((slot) => Math.round(slot.getBoundingClientRect().width));
        const before = widths();
        const divider = document.querySelector('.wb-divider') as HTMLElement;
        divider.focus();
        fireEvent.keyDown(divider, { key: 'ArrowRight' });
        await waitFor(() => expect(widths()).not.toEqual(before));
        expect(widths()[0]!).toBeGreaterThan(before[0]!);
    });

    it('switches one tab per Alt+Arrow press even while a tab has focus', async () => {
        mount();
        await screen.findByText('Session A');
        fireEvent.keyDown(window, { key: 'ArrowRight', altKey: true });
        await waitFor(() =>
            expect(tabByTitle('Session B').getAttribute('aria-selected')).toBe('true')
        );

        // The focused tab also receives the next Alt+Arrow; it must not add a move.
        // One event reaches both the focused tab and the global listener; it must move once.
        fireEvent.keyDown(tabByTitle('Session B'), { key: 'ArrowRight', altKey: true });
        await waitFor(() =>
            expect(tabByTitle('Session C').getAttribute('aria-selected')).toBe('true')
        );

        fireEvent.keyDown(window, { key: 'ArrowLeft', altKey: true });
        await waitFor(() =>
            expect(tabByTitle('Session B').getAttribute('aria-selected')).toBe('true')
        );
    });

    it('corrects composer autofocus after a shortcut but yields to a real input click', async () => {
        mount();
        await screen.findByText('Session A');
        fireEvent.keyDown(window, { key: 'ArrowRight', altKey: true });
        await waitFor(() =>
            expect(tabByTitle('Session B').getAttribute('aria-selected')).toBe('true')
        );
        const editor = document.createElement('textarea');
        document.querySelector('.wb-body')!.appendChild(editor);
        editor.focus();
        await waitFor(() => expect(document.activeElement).toBe(tabByTitle('Session B')));
        fireEvent.pointerDown(editor);
        editor.focus();
        await Promise.resolve();
        expect(document.activeElement).toBe(editor);
    });

    it('synchronizes focus once, skips repeated clicks and follows close and keyboard changes', () => {
        let selected = 'a';
        const openSession = vi.fn((id: string) => {
            selected = id;
        });
        const uiWorkspace = {
            selection: { getSnapshot: () => ({ sessionId: selected }) },
            openSession,
        };
        localStorage.setItem('dsh-workbench:layout:v1', JSON.stringify(defaultLayout()));
        render(<Workspace {...host} uiWorkspace={uiWorkspace} />);
        const pane = document.querySelector('.wb-body')!;
        fireEvent.pointerDown(pane);
        fireEvent.pointerDown(pane);
        expect(openSession).not.toHaveBeenCalled();
        fireEvent.keyDown(window, { key: 'ArrowRight', altKey: true });
        fireEvent.pointerDown(pane);
        fireEvent.click(tabByTitle('Session B').querySelector('.wb-tab-close')!);
        expect(openSession.mock.calls).toEqual([['b'], ['c']]);
        const saved = JSON.parse(localStorage.getItem('dsh-workbench:layout:v1')!);
        expect(saved.state.recent).not.toContain('s:b');
    });

    it('subscribes once per source and discards cancelled and unrelated sidebar gestures', () => {
        const catalogue = new Set<() => void>();
        const selection = new Set<() => void>();
        const subscribe = (listeners: Set<() => void>) => (listener: () => void) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        };
        const sessions = fakeSessions();
        sessions.list!.subscribe = subscribe(catalogue);
        let id = 'd';
        const uiWorkspace = {
            selection: { getSnapshot: () => ({ sessionId: id }), subscribe: subscribe(selection) },
        };
        const { unmount } = render(
            <Workspace {...host} sessions={sessions} uiWorkspace={uiWorkspace} />
        );
        expect([catalogue.size, selection.size]).toEqual([1, 1]);
        const row = document.createElement('div');
        row.dataset.rowKey = 'session:a';
        document.body.appendChild(row);
        fireEvent.pointerDown(row);
        selection.forEach((notify) => notify());
        id = 'a';
        fireEvent.pointerDown(row);
        fireEvent.pointerCancel(row);
        selection.forEach((notify) => notify());
        expect(document.querySelector('.wb-tab')).toBeNull();
        row.remove();
        unmount();
        expect([catalogue.size, selection.size]).toEqual([0, 0]);
    });

    it('does not activate the tab from Enter on its close button', async () => {
        mount();
        await screen.findByText('Session A');
        const tabA = tabByTitle('Session A');
        const close = tabA.querySelector('.wb-tab-close')!;
        fireEvent.click(tabByTitle('Session B'));
        await waitFor(() =>
            expect(tabByTitle('Session B').getAttribute('data-active')).not.toBeNull()
        );
        fireEvent.keyDown(close, { key: 'Enter' });
        expect(tabByTitle('Session B').getAttribute('data-active')).not.toBeNull();
        expect(screen.queryByText('Session A')).not.toBeNull();
    });

    it('toggles the lock from a tab context menu and refuses a locked close', async () => {
        mount();
        await screen.findByText('Session A');
        const tab = tabByTitle('Session A');

        fireEvent.contextMenu(tab);
        await waitFor(() => expect(tab.querySelector('.wb-tab-lock')).not.toBeNull());
        expect(tab.querySelector('.wb-tab-close')).toBeNull();
        await waitFor(() => {
            const stored = JSON.parse(localStorage.getItem('dsh-workbench:layout:v1')!);
            expect(stored.state.locked).toEqual(['s:a']);
        });

        fireEvent.click(tab.querySelector('.wb-tab-lock')!);
        await waitFor(() => expect(tab.querySelector('.wb-tab-close')).not.toBeNull());
    });

    it('opens the session picker in a body portal and closes it on Escape', async () => {
        mount();
        await screen.findByText('Session A');
        const plus = screen.getByLabelText('addSession');
        fireEvent.click(plus);
        const menu = await waitFor(() => {
            const found = document.querySelector('.wb-menu');
            expect(found).not.toBeNull();
            return found as HTMLElement;
        });
        expect(menu.parentElement?.parentElement).toBe(document.body);
        expect(document.activeElement?.getAttribute('role')).toBe('menuitem');

        fireEvent.keyDown(document, { key: 'Escape' });
        await waitFor(() => expect(document.querySelector('.wb-menu')).toBeNull());
        expect(document.activeElement).toBe(plus);
    });

    it('closes a tab with its close button', async () => {
        mount();
        await screen.findByText('Session A');
        fireEvent.click(tabByTitle('Session A').querySelector('.wb-tab-close')!);
        await waitFor(() => expect(screen.queryByText('Session A')).toBeNull());
    });

    it('resets a pane error boundary when another session is selected', async () => {
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        const SessionId = createContext('');
        const Probe = () => {
            const id = useContext(SessionId);
            if (id === 'a') throw new Error('boom');
            return <div>render {id}</div>;
        };
        const hostWithThrower: HostProps = {
            ...host,
            SessionProvider: ({ session, children }) => (
                <SessionId.Provider value={session.sessionId}>{children}</SessionId.Provider>
            ),
            renderFactorySlot: () => <Probe />,
        };
        localStorage.setItem('dsh-workbench:layout:v1', JSON.stringify(defaultLayout()));
        render(<Workspace {...hostWithThrower} />);
        await waitFor(() => expect(document.body.textContent).toContain('boom'));
        fireEvent.click(tabByTitle('Session B'));
        await waitFor(() => expect(document.body.textContent).toContain('render b'));
        errorSpy.mockRestore();
    });

    it('never prunes a restored layout from an empty ready snapshot', async () => {
        localStorage.setItem(
            'dsh-workbench:layout:v1',
            JSON.stringify({
                version: 1,
                state: {
                    root: {
                        type: 'group',
                        id: 'g1',
                        tabs: ['s:a', 's:b'],
                        shown: 's:a',
                    },
                    recent: ['s:a', 's:b'],
                    locked: [],
                    maximized: null,
                    views: {},
                },
            })
        );
        const mutable = mutableSessions();
        mutable.setSnapshot({ ids: [], byId: rows, phase: 'ready' });
        mount(mutable.sessions, false);
        await waitFor(() => expect(document.querySelectorAll('.wb-tab').length).toBeGreaterThan(0));

        mutable.setIds(['a', 'b', 'c', 'd']);
        await new Promise((resolve) => setTimeout(resolve, 60));
        expect(document.querySelectorAll('.wb-tab').length).toBeGreaterThan(0);
    });

    it('shows the focused pane in narrow mode, not a stale narrow selection', async () => {
        areaWidth = 700;
        mount();
        await screen.findByText('Session A');
        splitRight();
        await waitFor(() => expect(document.querySelectorAll('.wb-pane')).toHaveLength(2));

        // Narrow selection was last made on the left pane.
        fireEvent.click(tabByTitle('Session B'));
        await waitFor(() =>
            expect(tabByTitle('Session B').getAttribute('aria-selected')).toBe('true')
        );

        // Clicking the right pane moves focus there; narrow mode must follow it.
        const rightPane = document.querySelectorAll('.wb-pane')[1] as HTMLElement;
        fireEvent.pointerDown(rightPane, { button: 0, clientX: 10, clientY: 10 });
        await waitFor(() => {
            const visible = Array.from(document.querySelectorAll('.wb-slot')).filter(
                (slot) => !slot.hasAttribute('data-hidden')
            );
            expect(visible).toHaveLength(1);
            expect(visible[0]?.textContent).toContain('Session A');
        });
    });

    it('does not start a tab drag while narrow so the strip stays scrollable', async () => {
        areaWidth = 700;
        mount();
        await screen.findByText('Session A');
        splitRight();
        await waitFor(() => expect(document.querySelectorAll('.wb-pane')).toHaveLength(2));

        const tab = document.querySelector('.wb-tab') as HTMLElement;
        fireEvent.pointerDown(tab, { button: 0, clientX: 10, clientY: 10, pointerId: 7 });
        fireEvent.pointerMove(document, { clientX: 120, clientY: 10, pointerId: 7 });
        expect(tab.hasAttribute('data-dragging')).toBe(false);
        fireEvent.pointerUp(document, { clientX: 120, clientY: 10, pointerId: 7 });
    });

    it('opens the session selected in the host sidebar as a new tab', async () => {
        let selected: string | undefined;
        const listeners = new Set<() => void>();
        const uiWorkspace: UiWorkspaceFace = {
            selection: {
                getSnapshot: () => ({ sessionId: selected }),
                subscribe: (listener) => {
                    listeners.add(listener);
                    return () => listeners.delete(listener);
                },
            },
        };
        const select = (id: string) => {
            const row = document.createElement('div');
            row.setAttribute('data-row-key', `session:${id}`);
            document.body.appendChild(row);
            fireEvent.pointerDown(row);
            row.remove();
            selected = id;
            for (const listener of listeners) listener();
        };

        render(<Workspace {...host} sessions={fakeSessions()} uiWorkspace={uiWorkspace} />);
        await waitFor(() => expect(document.querySelector('.wb-root')).not.toBeNull());
        expect(document.querySelectorAll('.wb-tab')).toHaveLength(0);

        select('d');
        await screen.findByText('Session D');
        await waitFor(() =>
            expect(tabByTitle('Session D').getAttribute('aria-selected')).toBe('true')
        );
        expect(document.querySelectorAll('.wb-tab')).toHaveLength(1);

        select('a');
        await screen.findByText('Session A');
        await waitFor(() =>
            expect(tabByTitle('Session A').getAttribute('aria-selected')).toBe('true')
        );
        expect(document.querySelectorAll('.wb-tab')).toHaveLength(2);
    });

    it('switches views through the private adapter and hides the row without it', async () => {
        const select = vi.fn(() => true);
        const adapter = {
            tabs: () => [
                { id: 'chat', label: 'Chat' },
                { id: 'trajectory', label: 'Trajectory' },
            ],
            active: () => 'chat',
            select,
        };
        localStorage.setItem('dsh-workbench:layout:v1', JSON.stringify(defaultLayout()));
        const first = render(
            <Workspace {...host} sessions={fakeSessions()} viewAdapter={adapter} />
        );
        await screen.findByText('Session A');
        const trajectory = await screen.findByText('Trajectory');
        fireEvent.click(trajectory);
        expect(select).toHaveBeenCalledWith(expect.any(String), 'trajectory');
        first.unmount();

        localStorage.setItem('dsh-workbench:layout:v1', JSON.stringify(defaultLayout()));
        render(<Workspace {...host} sessions={fakeSessions()} viewAdapter={null} />);
        await screen.findByText('Session A');
        expect(document.querySelector('.wb-views')).toBeNull();
    });

    it('toggles the host right dock with the tab-row button', async () => {
        let expanded = false;
        const sidebarRight: SidebarRightFace = {
            isExpanded: () => expanded,
            toggleExpanded: () => {
                expanded = !expanded;
            },
        };
        localStorage.setItem('dsh-workbench:layout:v1', JSON.stringify(defaultLayout()));
        render(<Workspace {...host} sessions={fakeSessions()} sidebarRight={sidebarRight} />);
        await screen.findByText('Session A');
        const dock = screen.getByLabelText('dock');
        expect(dock.getAttribute('aria-pressed')).toBe('false');
        fireEvent.click(dock);
        expect(expanded).toBe(true);
        await waitFor(() => expect(dock.getAttribute('aria-pressed')).toBe('true'));
    });

    it('keeps an empty workspace empty even when the catalogue is ready', async () => {
        const mutable = mutableSessions();
        mutable.setSnapshot({ ids: ['a'], byId: rows, phase: 'pending' });
        mount(mutable.sessions, false);
        await new Promise((resolve) => setTimeout(resolve, 60));
        expect(document.querySelectorAll('.wb-tab')).toHaveLength(0);

        mutable.setSnapshot({ ids: ['a', 'b', 'c'], byId: rows, phase: 'ready' });
        await new Promise((resolve) => setTimeout(resolve, 80));
        expect(document.querySelectorAll('.wb-tab')).toHaveLength(0);
    });

    it('opens a session sent by the host menu and drops sessions the host removed', async () => {
        const mutable = mutableSessions();
        mount(mutable.sessions);
        await screen.findByText('Session C');

        window.dispatchEvent(
            new CustomEvent('dsh-workbench:open-session', { detail: { sessionId: 'd' } })
        );
        await screen.findByText('Session D');

        mutable.setIds(['a', 'b', 'd']);
        await waitFor(() => expect(screen.queryByText('Session C')).toBeNull());
        expect(screen.queryByText('Session D')).not.toBeNull();
    });

    describe('host entry gestures', () => {
        const selectionHost = (initialId?: string) => {
            let selected = initialId;
            const listeners = new Set<() => void>();
            const uiWorkspace: UiWorkspaceFace = {
                selection: {
                    getSnapshot: () => ({ sessionId: selected }),
                    subscribe: (listener) => {
                        listeners.add(listener);
                        return () => listeners.delete(listener);
                    },
                },
            };
            return {
                uiWorkspace,
                select(id: string) {
                    selected = id;
                    for (const listener of listeners) listener();
                },
            };
        };

        const twoPaneLayout = {
            version: 1,
            state: {
                root: {
                    type: 'split',
                    direction: 'row',
                    children: [
                        { type: 'group', id: 'g1', tabs: ['s:a'], shown: 's:a' },
                        { type: 'group', id: 'g2', tabs: ['s:c'], shown: 's:c' },
                    ],
                    weights: [1, 1],
                },
                recent: ['s:a', 's:c'],
                locked: [],
                maximized: null,
                views: {},
            },
        };

        const append = (html: string): HTMLElement => {
            const holder = document.createElement('div');
            holder.innerHTML = html;
            document.body.appendChild(holder);
            return holder;
        };

        it('ignores a startup echo without a gesture, then opens the brand shortcut blank', async () => {
            const hostSelection = selectionHost('a');
            render(<Workspace {...host} uiWorkspace={hostSelection.uiWorkspace} />);
            await waitFor(() => expect(document.querySelector('.wb-root')).not.toBeNull());
            hostSelection.select('d');
            await new Promise((resolve) => setTimeout(resolve, 20));
            expect(document.querySelectorAll('.wb-tab')).toHaveLength(0);

            const holder = append(
                '<button type="button"><span data-slot="sidebar.brand.mark"></span></button>'
            );
            fireEvent.click(holder.querySelector('[data-slot="sidebar.brand.mark"]')!);
            hostSelection.select('d');
            await screen.findByText('Session D');
            expect(tabByTitle('Session D').getAttribute('aria-selected')).toBe('true');
            holder.remove();
        });

        it('follows explicit Message Edit versions but not copy or a dragged card', async () => {
            localStorage.setItem('dsh-workbench:layout:v1', JSON.stringify(twoPaneLayout));
            const selection = selectionHost('a');
            render(<Workspace {...host} uiWorkspace={selection.uiWorkspace} />);
            await waitFor(() => expect(document.querySelectorAll('.wb-pane')).toHaveLength(2));
            const holder = append(
                '<div class="wb-pane"><div class="mtx-row"><button data-act="copy"></button><button class="mtx-btn" data-primary></button></div><div class="mtx-graph"><div class="mtx-card" data-dragging></div></div></div>'
            );
            fireEvent.click(holder.querySelector('[data-act]')!);
            selection.select('b');
            fireEvent.pointerDown(holder.querySelector('.mtx-card')!);
            fireEvent.pointerUp(holder.querySelector('.mtx-graph')!);
            selection.select('d');
            expect(document.querySelectorAll('.wb-tab')).toHaveLength(2);
            fireEvent.click(holder.querySelector('[data-primary]')!);
            selection.select('b');
            await waitFor(() =>
                expect(tabByTitle('Session B').hasAttribute('data-active')).toBe(true)
            );
            expect(tabByTitle('Session C').hasAttribute('data-active')).toBe(true);
            holder.remove();
        });

        it('opens the top sidebar New Session blank in the focused pane only', async () => {
            localStorage.setItem('dsh-workbench:layout:v1', JSON.stringify(twoPaneLayout));
            const hostSelection = selectionHost('a');
            render(<Workspace {...host} uiWorkspace={hostSelection.uiWorkspace} />);
            await waitFor(() => expect(document.querySelectorAll('.wb-pane')).toHaveLength(2));
            const holder = append(
                '<div data-slot="sidebar.session.action"><button type="button"><span></span></button></div>'
            );
            fireEvent.click(holder.querySelector('button span')!);
            hostSelection.select('d');
            await waitFor(() =>
                expect(document.querySelectorAll('.wb-pane')[0]?.textContent).toContain('Session D')
            );
            expect(document.querySelectorAll('.wb-pane')[1]?.textContent).toContain('Session C');
            expect(document.querySelectorAll('.wb-pane')[1]?.textContent).not.toContain(
                'Session D'
            );
            holder.remove();
        });

        it('opens a new workspace blank confirmed in a host dialog', async () => {
            localStorage.setItem('dsh-workbench:layout:v1', JSON.stringify(twoPaneLayout));
            const hostSelection = selectionHost('a');
            render(<Workspace {...host} uiWorkspace={hostSelection.uiWorkspace} />);
            await waitFor(() => expect(document.querySelectorAll('.wb-pane')).toHaveLength(2));
            const holder = append(
                '<div role="dialog"><button type="button"><span>Open</span></button></div>'
            );
            fireEvent.click(holder.querySelector('button span')!);
            hostSelection.select('d');
            await waitFor(() =>
                expect(document.querySelectorAll('.wb-pane')[0]?.textContent).toContain('Session D')
            );
            expect(document.querySelectorAll('.wb-pane')[1]?.textContent).toContain('Session C');
            holder.remove();
        });

        it('keeps keyboard activation of a host shortcut through async selection', async () => {
            const hostSelection = selectionHost('a');
            render(<Workspace {...host} uiWorkspace={hostSelection.uiWorkspace} />);
            await waitFor(() => expect(document.querySelector('.wb-root')).not.toBeNull());
            const holder = append(
                '<button type="button"><span data-slot="sidebar.brand.name"></span></button>'
            );
            fireEvent.keyDown(holder.querySelector('[data-slot="sidebar.brand.name"]')!, {
                key: 'Enter',
            });
            hostSelection.select('d');
            await screen.findByText('Session D');
            holder.remove();
        });

        it('ignores unrelated buttons and cancelled pointer gestures', async () => {
            const hostSelection = selectionHost('a');
            render(<Workspace {...host} uiWorkspace={hostSelection.uiWorkspace} />);
            await waitFor(() => expect(document.querySelector('.wb-root')).not.toBeNull());
            const unrelated = append('<button type="button"><span>Other</span></button>');
            fireEvent.click(unrelated.querySelector('span')!);
            hostSelection.select('d');
            await new Promise((resolve) => setTimeout(resolve, 20));
            expect(document.querySelectorAll('.wb-tab')).toHaveLength(0);
            unrelated.remove();

            const brand = append(
                '<button type="button"><span data-slot="sidebar.brand.mark"></span></button>'
            );
            const target = brand.querySelector('[data-slot="sidebar.brand.mark"]')!;
            fireEvent.pointerDown(target);
            fireEvent.pointerUp(target);
            hostSelection.select('c');
            await new Promise((resolve) => setTimeout(resolve, 20));
            expect(document.querySelectorAll('.wb-tab')).toHaveLength(0);
            brand.remove();
        });
    });
});
