import { useEffect } from 'react';

import { PANE_SLOT, SessionPaneContent, VIEW_UTILITIES_SLOT } from './conversation';
import type {
    ContextMenusFace,
    HostProps,
    InstallContext,
    SessionsFace,
    SidebarRightFace,
    Translate,
    UiWorkspaceFace,
    WorkspacesFace,
} from './host';
import { sessionKey } from './layout/keys';
import { MAX_OPEN_TABS } from './layout/limits';
import { loadLayout } from './layout/store';
import { openKeys } from './layout/tree';
import { fallbackTranslate } from './locales';
import { installStyles, removeStyles } from './styles';
import { createViewAdapter } from './viewAdapter';
import {
    OPEN_SESSION_EVENT,
    requestOpenSession,
    requestToggleLock,
    sessionIsLocked,
    Workspace,
} from './workspace';

/** Registers the workspace over the native `main` conversation panel. */
export function installWorkspace(ctx: InstallContext): () => void {
    const slots = ctx.slots;
    if (slots === undefined || slots === null) return () => {};
    installStyles();
    // `locale` is optional: without it the workspace speaks English from its own table.
    let t: Translate;
    try {
        t = ctx.locale?.bind ? ctx.locale.bind('dsh-workbench') : fallbackTranslate;
    } catch {
        t = fallbackTranslate;
    }
    const sessions = ctx.sessions ?? (ctx.get?.('sessions') as SessionsFace | undefined);
    const viewAdapter = createViewAdapter(ctx.slots);
    const workspaces = ctx.get?.('workspaces') as WorkspacesFace | undefined;
    const uiWorkspace = ctx.get?.('uiWorkspace') as UiWorkspaceFace | undefined;
    const sidebarRight = ctx.get?.('sidebarRight') as SidebarRightFace | undefined;

    // Host context menu: one contribution adds "open in pane" and "lock tab" to the
    // same session menu the sidebar and our tabs open. The service is optional in a
    // profile; `ctx.get` reads it without pinning the plugin to a loading fiber.
    let menus: ContextMenusFace | null = null;
    const menuDisposers: (() => void)[] = [];
    try {
        const service = ctx.get?.('contextMenus') as ContextMenusFace | undefined;
        if (service !== undefined && service !== null && typeof service.register === 'function') {
            menus = service;
            menuDisposers.push(
                service.register({
                    id: 'session.workbench',
                    target: 'session',
                    order: 800,
                    resolve: (target) => {
                        const sessionId = target?.sessionId;
                        if (typeof sessionId !== 'string') return [];
                        const locked = sessionIsLocked(sessionId);
                        return [
                            {
                                id: 'workbench-open',
                                label: t('openInPane'),
                                separatorBefore: true,
                                run: () => requestOpenSession(sessionId),
                            },
                            {
                                id: 'workbench-lock',
                                label: locked ? t('unlockTab') : t('lockTab'),
                                run: () => requestToggleLock(sessionId),
                            },
                        ];
                    },
                })
            );
        }
    } catch (error) {
        console.warn('[dsh-workbench] context menu registration failed', error);
    }
    const openSessionMenu = (sessionId: string, displayTitle: string, x: number, y: number) => {
        if (menus === null || typeof menus.open !== 'function') return;
        try {
            menus.open({ kind: 'session', value: { sessionId, displayTitle } }, { x, y });
        } catch {
            // Fall back to toggling the lock in the tab handler.
        }
    };

    // The entry props carry the standard root hooks but not the sessions service,
    // so hand it down explicitly instead of widening the public slot contract. When
    // the optional menu service is absent the prop stays undefined so the tab
    // handler can fall back to toggling the lock itself.
    const menuBridge = menus === null ? undefined : openSessionMenu;
    // The conversation slot is unmounted while another main panel owns the screen.
    // Only explicit reveal requests cross that boundary, never ordinary menu clicks.
    let pending: string | undefined;
    const clearReveal = () => {
        pending = undefined;
    };
    const onReveal = (event: Event) => {
        const detail = (event as CustomEvent).detail;
        if (!event.cancelable || detail?.reveal !== true || typeof detail.sessionId !== 'string')
            return;
        pending = undefined;
        const layout = loadLayout();
        const keys = layout ? openKeys(layout) : [];
        if (keys.length >= MAX_OPEN_TABS && !keys.includes(sessionKey(detail.sessionId))) {
            event.preventDefault();
            return;
        }
        pending = detail.sessionId;
    };
    const Entry = (props: HostProps) => {
        useEffect(clearReveal, []);
        return (
            <Workspace
                {...props}
                sessions={sessions}
                workspaces={workspaces}
                uiWorkspace={uiWorkspace}
                initialSessionId={
                    pending && uiWorkspace?.selection?.getSnapshot().sessionId === pending
                        ? pending
                        : undefined
                }
                sidebarRight={sidebarRight}
                viewAdapter={viewAdapter}
                slots={slots}
                openSessionMenu={menuBridge}
                t={t}
                locale={ctx.locale}
            />
        );
    };
    let dispose: (() => void) | undefined;
    let disposePane: (() => void) | undefined;
    try {
        dispose = slots.inject('main', () =>
            slots.register(
                {
                    name: 'main',
                    key: 'conversation',
                    priority: -1,
                    // Session-scoped child injects the SessionProvider seat into this entry;
                    // the root list slot is optional and only consumed when another entry
                    // registers a utility beside the pane view switcher.
                    children: {
                        [PANE_SLOT]: { kind: 'single', scope: 'session-maybe' },
                        [VIEW_UTILITIES_SLOT]: { kind: 'list', scope: 'root' },
                    },
                },
                Entry
            )
        );
        disposePane = slots.inject(PANE_SLOT, () =>
            slots.register({ name: PANE_SLOT }, SessionPaneContent)
        );
    } catch (error) {
        console.error('[dsh-workbench] main registration failed', error);
        try {
            disposePane?.();
        } catch {
            // Already withdrawn.
        }
        try {
            dispose?.();
        } catch {
            // Already withdrawn.
        }
        for (const disposeMenu of menuDisposers) {
            try {
                disposeMenu();
            } catch {
                // Already withdrawn.
            }
        }
        removeStyles();
        throw error;
    }
    window.addEventListener(OPEN_SESSION_EVENT, onReveal);
    return () => {
        window.removeEventListener(OPEN_SESSION_EVENT, onReveal);
        try {
            disposePane?.();
        } catch {
            // Already released.
        }
        try {
            dispose?.();
        } catch {
            // Already released.
        }
        for (const disposeMenu of menuDisposers) {
            try {
                disposeMenu();
            } catch {
                // Already withdrawn.
            }
        }
        removeStyles();
    };
}
