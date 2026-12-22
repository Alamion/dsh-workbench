/**
 * Pane workspace: panes hold session tabs and split vertically or horizontally.
 *
 * Host contract used here (verified against 0.2.2-rc.5):
 * - the `main` entry is a keyed slot; a lower priority row with key `conversation` replaces the
 *   native conversation panel;
 * - the entry props carry `renderFactorySlot` and `SessionProvider`; the sessions service is
 *   handed to the entry explicitly (registered props do not include it);
 * - a pane renders a real conversation with
 *   `renderFactorySlot('conversation.content', { variant: 'embedded', phase, hero })` inside the
 *   session scope.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { Divider, useDivider } from './divider';
import { type DropSide, useWorkspaceDrag } from './drag';
import { useLocaleActive, useSessionRows, useWorkspaceItems } from './hooks';
import type { HostProps, Translate } from './host';
import {
    activateTab,
    addSessionTab,
    canApplyDrop,
    canApplyStripDrop,
    closeTabInLayout,
    holderGroupId,
    openSessionTab,
    replaceShownSession,
    splitShownTab,
    toggleCollapse as toggleCollapseState,
    toggleMaximize as toggleMaximizeState,
} from './layout/actions';
import { SIDE_BY_SIDE_WIDTH, weightsOf } from './layout/geometry';
import { sessionIdOf, sessionKey, type TabKey } from './layout/keys';
import { MAX_GROUPS, MAX_OPEN_TABS } from './layout/limits';
import { arrange, preset, useLayoutHistory } from './layout/presets';
import { acquireSession, forgetSession } from './layout/retain';
import {
    COLLAPSED_SIZE,
    findGroup,
    focusedGroup,
    groupOf,
    groupsInOrder,
    isLocked,
    openKeys,
    pruneLayout,
    rectsOf,
    setLocked,
    type SplitSide,
} from './layout/tree';
import { useLayoutLifecycle } from './lifecycle';
import { fallbackTranslate } from './locales';
import { selectSession, useDock, useHostSelection, useTabFocus } from './navigation';
import { CollapsedStrip, Pane, sessionTitle } from './pane';
import { Activity, Attention, LayoutButtons, noStatuses } from './toolbar';

export const OPEN_SESSION_EVENT = 'dsh-workbench:open-session';
const TOGGLE_LOCK_EVENT = 'dsh-workbench:toggle-lock';
/** Last lock set rendered in a pane; the host menu resolves labels outside React. */
let lockedSnapshot: ReadonlySet<TabKey> = new Set();
const isLockedTabSnapshot = (key: TabKey) => lockedSnapshot.has(key);

/** Ask the installed workspace (there may be none mounted) to open a session. */
export function requestOpenSession(sessionId: string): void {
    window.dispatchEvent(new CustomEvent(OPEN_SESSION_EVENT, { detail: { sessionId } }));
}

/** Ask the installed workspace to lock or unlock a session's tab. */
export function requestToggleLock(sessionId: string): void {
    window.dispatchEvent(new CustomEvent(TOGGLE_LOCK_EVENT, { detail: { sessionId } }));
}

/** Whether the session is currently locked in a mounted workspace (for menu labels). */
export function sessionIsLocked(sessionId: string): boolean {
    return lockedSnapshot.has(sessionKey(sessionId));
}

/** The translucent landing zone for a hovered drop side. */
function dropZoneRect(
    rect: { left: number; top: number; width: number; height: number },
    side: DropSide
): { left: number; top: number; width: number; height: number } {
    const share = 0.25;
    switch (side) {
        case 'left':
            return {
                left: rect.left,
                top: rect.top,
                width: rect.width * share,
                height: rect.height,
            };
        case 'right':
            return {
                left: rect.left + rect.width * (1 - share),
                top: rect.top,
                width: rect.width * share,
                height: rect.height,
            };
        case 'top':
            return {
                left: rect.left,
                top: rect.top,
                width: rect.width,
                height: rect.height * share,
            };
        case 'bottom':
            return {
                left: rect.left,
                top: rect.top + rect.height * (1 - share),
                width: rect.width,
                height: rect.height * share,
            };
        default:
            return rect;
    }
}

export function Workspace(host: HostProps) {
    const { rows, ids, ready: catalogReady } = useSessionRows(host.sessions);
    const t: Translate = host.t ?? fallbackTranslate;
    useLocaleActive(host.locale);

    const [state, setState, undo, canUndo] = useLayoutHistory(host.initialSessionId);
    const stateRef = useRef(state);
    useLayoutEffect(() => {
        stateRef.current = state;
    }, [state]);
    const workspacePickRef = useRef<{
        groupId: string;
        sessionId: string;
        selectionAtArm: string | undefined;
        focusSyncSeen: boolean;
    } | null>(null);
    const workspacePickTokens = useRef(new Map<string, number>());
    const useStatuses = host.useSessionStatus ?? (() => noStatuses);
    const statuses = useStatuses((snapshot) => snapshot);
    const areaRef = useRef<HTMLDivElement | null>(null);
    const [area, setArea] = useState({ width: 0, height: 0 });
    const [narrowId, setNarrowId] = useState<string | null>(null);
    const workspaceItems = useWorkspaceItems(host.workspaces);
    const createPendingRef = useRef(false);
    const { hover, tabDrag, suppressClick, onTabPointerDown } = useWorkspaceDrag({
        state,
        setState,
        areaRef,
        setNarrowId,
        isLockedTab: isLockedTabSnapshot,
    });

    useEffect(() => {
        lockedSnapshot = new Set(state.locked);
        return () => {
            lockedSnapshot = new Set();
        };
    }, [state.locked]);

    useLayoutEffect(() => {
        const element = areaRef.current;
        if (element === null) return;
        const read = () => {
            const rect = element.getBoundingClientRect();
            setArea((previous) =>
                Math.abs(previous.width - rect.width) < 0.5 &&
                Math.abs(previous.height - rect.height) < 0.5
                    ? previous
                    : { width: rect.width, height: rect.height }
            );
        };
        read();
        if (typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(read);
        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    const { drag, startDrag, nudgeDivider, collapseAtDivider, equalize } = useDivider(setState);
    const { dockOpen, toggleDock } = useDock(host.sidebarRight);
    const { focusTab, focusControl } = useTabFocus();
    useLayoutLifecycle({ ids, ready: catalogReady, state, setState });
    const focused = focusedGroup(state);
    // Host 0.2.2 embedded workspace picker navigates the host selection instead of
    // accepting a callback. Apply that selection only to the pane whose native
    // workspace chip was activated, and ignore repeated/foreign session ids.
    const applyWorkspacePickSelection = useCallback(
        (id: string) => {
            const pending = workspacePickRef.current;
            if (pending === null) return;
            if (id === pending.sessionId) {
                // Focusing the owning pane may synchronize the host selection to
                // its shown blank before the picker resolves. Keep the armed
                // intent for that one focus echo; a repeated workspace pick has
                // nothing to switch.
                if (pending.selectionAtArm !== pending.sessionId && !pending.focusSyncSeen) {
                    pending.focusSyncSeen = true;
                    return;
                }
                workspacePickRef.current = null;
                return;
            }
            workspacePickRef.current = null;
            const current = stateRef.current;
            const group = findGroup(current.root, pending.groupId);
            if (group === undefined || group.shown !== sessionKey(pending.sessionId)) return;
            const holder = groupOf(current.root, sessionKey(id));
            if (holder !== undefined && holder.id !== pending.groupId) return;
            setState((previous) =>
                replaceShownSession(previous, pending.groupId, pending.sessionId, id)
            );
        },
        [setState]
    );
    useHostSelection(
        host.uiWorkspace,
        catalogReady,
        focused?.shown,
        setState,
        applyWorkspacePickSelection
    );

    const clearWorkspacePick = useCallback(() => {
        workspacePickRef.current = null;
    }, []);
    // On hosts whose embedded picker delegates to global workspace navigation,
    // block a pick whose blank session is already visible in another pane before
    // the host moves the draft into that foreign chat.
    const interceptWorkspaceMenuPick = useCallback(
        (groupId: string, sessionId: string, workspaceId: string): boolean => {
            const pending = workspacePickRef.current;
            if (
                pending === null ||
                pending.groupId !== groupId ||
                pending.sessionId !== sessionId
            ) {
                return false;
            }
            const workspace = workspaceItems.find((item) => item.workspaceId === workspaceId);
            if (workspace === undefined || !Array.isArray(workspace.sessionIds)) return false;
            const current = stateRef.current;
            const conflict = workspace.sessionIds.some((id) => {
                if (rows[id]?.blank !== true) return false;
                const holder = groupOf(current.root, sessionKey(id));
                return holder !== undefined && holder.id !== groupId;
            });
            if (!conflict) return false;
            clearWorkspacePick();
            return true;
        },
        [clearWorkspacePick, rows, workspaceItems]
    );
    const armWorkspacePick = useCallback(
        (groupId: string, sessionId: string) => {
            workspacePickRef.current = {
                groupId,
                sessionId,
                selectionAtArm: host.uiWorkspace?.selection?.getSnapshot().sessionId,
                focusSyncSeen: false,
            };
        },
        [host.uiWorkspace]
    );

    // Pane-local workspace switch: resolve the workspace blank, adopt the draft
    // into it, then replace only the pane that owns the picker. Never navigate the
    // host's global main selection or another pane.
    const selectWorkspace = useCallback(
        async (
            groupId: string,
            startedSessionId: string,
            workspaceId: string,
            adopt: (sessionId: string) => void
        ): Promise<void> => {
            clearWorkspacePick();
            const workspace = host.uiWorkspace;
            if (typeof workspace?.connectWorkspace !== 'function') {
                throw new Error('workspace service unavailable');
            }
            const tokens = workspacePickTokens.current;
            const token = (tokens.get(groupId) ?? 0) + 1;
            tokens.set(groupId, token);
            const next = await workspace.connectWorkspace(workspaceId);
            if (tokens.get(groupId) !== token) throw new Error('stale workspace pick');
            const current = stateRef.current;
            const group = findGroup(current.root, groupId);
            if (group === undefined || group.shown !== sessionKey(startedSessionId)) {
                throw new Error('pane changed');
            }
            if (next === startedSessionId) return;
            const holder = groupOf(current.root, sessionKey(next));
            if (holder !== undefined && holder.id !== groupId) {
                throw new Error('workspace session is shown in another pane');
            }
            let releaseTemporary: (() => void) | undefined;
            try {
                if (host.sessions !== undefined) {
                    releaseTemporary = acquireSession(host.sessions, next);
                }
            } catch {
                releaseTemporary = undefined;
            }
            try {
                adopt(next);
            } catch (error) {
                releaseTemporary?.();
                throw error;
            }
            setState((previous) => replaceShownSession(previous, groupId, startedSessionId, next));
            releaseTemporary?.();
        },
        [clearWorkspacePick, host.sessions, host.uiWorkspace, setState]
    );

    useEffect(() => {
        const isOverlay = (target: Element) =>
            target.closest(
                '[role="menu"], [role="listbox"], [role="dialog"], [role="presentation"], .wb-menu'
            ) !== null;
        const onPointer = (event: PointerEvent) => {
            if (workspacePickRef.current === null) return;
            const target = event.target;
            if (!(target instanceof Element)) {
                workspacePickRef.current = null;
                return;
            }
            if (target.closest('.wb-pane') !== null) {
                // The document capture phase runs before the pane's own capture
                // handler, so activating the chip arms a fresh intent right after.
                workspacePickRef.current = null;
                return;
            }
            if (!isOverlay(target)) workspacePickRef.current = null;
        };
        const onKey = (event: KeyboardEvent) => {
            if (workspacePickRef.current === null) return;
            if (event.key === 'Escape') {
                workspacePickRef.current = null;
                return;
            }
            const target = event.target;
            if (!(target instanceof Element) || !isOverlay(target)) {
                workspacePickRef.current = null;
            }
        };
        document.addEventListener('pointerdown', onPointer, true);
        document.addEventListener('keydown', onKey, true);
        return () => {
            document.removeEventListener('pointerdown', onPointer, true);
            document.removeEventListener('keydown', onKey, true);
        };
    }, []);

    const activate = useCallback(
        (groupId: string, key: TabKey) => {
            if (focused?.shown === key && catalogReady)
                selectSession(host.uiWorkspace, sessionIdOf(key));
            setNarrowId(groupId);
            setState((previous) => activateTab(previous, groupId, key));
        },
        [focused?.shown, catalogReady, host.uiWorkspace, setState]
    );

    const focusGroup = useCallback(
        (groupId: string) => {
            const group = findGroup(state.root, groupId);
            if (group === undefined) return;
            activate(groupId, group.shown);
        },
        [state.root, activate]
    );

    const closeTab = useCallback(
        (key: TabKey) => {
            setState((previous) => closeTabInLayout(previous, key));
        },
        [setState]
    );

    const addTab = useCallback(
        (groupId: string, sessionId: string) => {
            const holder = holderGroupId(state, sessionId);
            if (holder !== undefined) setNarrowId(holder);
            setState((previous) => addSessionTab(previous, groupId, sessionId));
        },
        [state, setState]
    );

    const dropSession = useCallback(
        (sessionId: string) => {
            if (host.sessions !== undefined) forgetSession(host.sessions, sessionId);
            setState((previous) => pruneLayout(previous, new Set([sessionId])));
        },
        [host.sessions, setState]
    );

    const openSessionInPane = useCallback(
        (sessionId: string) => {
            const holder = holderGroupId(state, sessionId);
            if (holder !== undefined) setNarrowId(holder);
            setState((previous) => openSessionTab(previous, sessionId));
        },
        [state, setState]
    );

    const toggleLock = useCallback(
        (key: TabKey) => {
            setState((previous) => setLocked(previous, key, !isLocked(previous, key)));
        },
        [setState]
    );

    const toggleLockBySession = useCallback(
        (sessionId: string) => {
            toggleLock(sessionKey(sessionId));
        },
        [toggleLock]
    );

    const createSession = useCallback(
        async (groupId: string) => {
            const sessions = host.sessions;
            if (sessions === undefined || typeof sessions.create !== 'function') return;
            const group = findGroup(state.root, groupId);
            const shownId = group === undefined ? null : sessionIdOf(group.shown);
            const owner =
                shownId === null
                    ? undefined
                    : workspaceItems.find(
                          (workspace) =>
                              Array.isArray(workspace.sessionIds) &&
                              workspace.sessionIds.includes(shownId)
                      );
            const workspaceId = owner?.workspaceId as string | undefined;
            // Reuse the provisional blank session of the same workspace when the host
            // lists one; the host itself decides whether it is still reusable.
            const blank = Object.values(rows).find((row) => {
                if (row?.blank !== true) return false;
                if (workspaceId === undefined) return true;
                return Array.isArray(owner?.sessionIds) && owner.sessionIds.includes(row.id);
            });
            const blankOpen =
                blank !== undefined && groupOf(state.root, sessionKey(blank.id)) !== undefined;
            // Creating a session that cannot be shown would leave an orphan blank; when
            // the limit is reached and the reusable blank is not already open, stop.
            if (!blankOpen && openKeys(state).length >= MAX_OPEN_TABS) return;
            if (createPendingRef.current) return;
            createPendingRef.current = true;
            try {
                const sessionId = await sessions.create({
                    ...(workspaceId === undefined ? {} : { workspaceId }),
                    ...(blank === undefined ? {} : { sessionId: blank.id }),
                });
                setState((previous) =>
                    findGroup(previous.root, groupId) === undefined
                        ? openSessionTab(previous, sessionId)
                        : addSessionTab(previous, groupId, sessionId)
                );
            } catch (error) {
                console.warn('[dsh-workbench] create session failed', error);
            } finally {
                createPendingRef.current = false;
            }
        },
        [state, workspaceItems, rows, host.sessions, setState]
    );

    // Host context-menu "open in pane" and "lock tab" entries talk to us by event.
    useEffect(() => {
        const onOpen = (event: Event) => {
            const detail = (event as CustomEvent<{ sessionId?: unknown }>).detail;
            if (typeof detail?.sessionId === 'string') openSessionInPane(detail.sessionId);
        };
        const onToggle = (event: Event) => {
            const detail = (event as CustomEvent<{ sessionId?: unknown }>).detail;
            if (typeof detail?.sessionId === 'string') toggleLockBySession(detail.sessionId);
        };
        window.addEventListener(OPEN_SESSION_EVENT, onOpen);
        window.addEventListener(TOGGLE_LOCK_EVENT, onToggle);
        return () => {
            window.removeEventListener(OPEN_SESSION_EVENT, onOpen);
            window.removeEventListener(TOGGLE_LOCK_EVENT, onToggle);
        };
    }, [openSessionInPane, toggleLockBySession]);

    const onTabMenu = useCallback(
        (sessionId: string, title: string, x: number, y: number) => {
            const open = host.openSessionMenu;
            if (typeof open === 'function') {
                open(sessionId, title, x, y);
                return;
            }
            toggleLockBySession(sessionId);
        },
        [host.openSessionMenu, toggleLockBySession]
    );

    const split = useCallback(
        (groupId: string, side: SplitSide) => {
            setState((previous) => splitShownTab(previous, groupId, side));
        },
        [setState]
    );

    const toggleMaximize = useCallback(
        (groupId: string) => {
            setNarrowId(groupId);
            setState((previous) => toggleMaximizeState(previous, groupId));
        },
        [setState]
    );

    const toggleCollapse = useCallback(
        (groupId: string) => {
            setState((previous) => toggleCollapseState(previous, groupId));
        },
        [setState]
    );

    const groups = useMemo(() => groupsInOrder(state.root), [state.root]);
    const focusId = focused?.id;
    const open = useMemo(() => new Set(openKeys(state)), [state]);
    const lockedKeys = useMemo(() => new Set(state.locked), [state.locked]);
    const draggingKey = tabDrag !== null && tabDrag.active ? tabDrag.key : null;
    const atPaneLimit = groups.length >= MAX_GROUPS;
    const atTabLimit = open.size >= MAX_OPEN_TABS;

    const maximizedId =
        state.maximized !== null && groups.some((group) => group.id === state.maximized)
            ? state.maximized
            : null;
    const selectPane = (groupId: string) => {
        focusGroup(groupId);
        setNarrowId(groupId);
        setState((previous) =>
            previous.maximized === null ? previous : { ...previous, maximized: null }
        );
    };
    const narrow = area.width > 0 && area.width < SIDE_BY_SIDE_WIDTH;
    const narrowActive =
        groups.find((group) => group.id === focusId) ??
        groups.find((group) => group.id === narrowId) ??
        groups[0];
    const visibleId = maximizedId ?? (narrow ? (narrowActive?.id ?? null) : null);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (
                canUndo &&
                !event.defaultPrevented &&
                (event.ctrlKey || event.metaKey) &&
                !event.shiftKey &&
                !event.altKey &&
                event.key.toLowerCase() === 'z' &&
                event.target instanceof Element &&
                event.target.closest('.wb-root') &&
                !event.target.closest(
                    '.wb-body,input,textarea,[contenteditable=true],[role=textbox]'
                )
            ) {
                event.preventDefault();
                undo();
                return;
            }
            if (!event.altKey || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) {
                return;
            }
            const target = event.target as HTMLElement | null;
            const editable = target?.closest?.(
                'input, textarea, [contenteditable="true"], [role="textbox"]'
            );
            if (editable !== null && editable !== undefined) return;
            const group = focusedGroup(state);
            if (group === undefined || group.tabs.length < 2) return;
            const index = group.tabs.indexOf(group.shown);
            const step = event.key === 'ArrowLeft' ? -1 : 1;
            const next = group.tabs[(index + step + group.tabs.length) % group.tabs.length];
            if (next === undefined) return;
            event.preventDefault();
            activate(group.id, next);
            focusTab(group.id, next);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [state, activate, focusTab, canUndo, undo]);

    const hoverAdmissible =
        hover !== null &&
        (hover.kind === 'strip'
            ? canApplyStripDrop(state, hover.key, hover.groupId)
            : canApplyDrop(state, hover.key, hover));
    const preview =
        drag === null ? undefined : { path: drag.path, weights: weightsOf(drag.current) };
    const placement = rectsOf(state.root, area, preview);

    const hidden = (id: string) => visibleId !== null && id !== visibleId;

    return (
        <Activity.Provider value={statuses}>
            <div className="wb-root" data-workbench="" data-narrow={narrow ? '' : undefined}>
                <div className="wb-bar" role="group" aria-label={t('title')}>
                    <LayoutButtons
                        t={t}
                        current={maximizedId ? null : preset(state.root)}
                        count={open.size}
                        choose={(n, button) => {
                            focusControl(button);
                            setState((prev) => arrange(prev, n));
                        }}
                        undo={undo}
                        canUndo={canUndo}
                    />
                    {narrow && groups.length > 1 ? (
                        <span className="wb-pane-chips">
                            {groups.map((group, index) => {
                                const title = sessionTitle(rows, sessionIdOf(group.shown) ?? '');
                                return (
                                    <button
                                        key={group.id}
                                        type="button"
                                        className="wb-chip"
                                        data-active={visibleId === group.id ? '' : undefined}
                                        title={t('pickPane', { index: index + 1, title })}
                                        onClick={() => selectPane(group.id)}
                                    >
                                        {index + 1}
                                    </button>
                                );
                            })}
                        </span>
                    ) : null}
                    {state.maximized !== null ? (
                        <span className="wb-bar-badge">{t('maximized')}</span>
                    ) : null}
                    <span className="wb-bar-spacer" />
                    <Attention
                        t={t}
                        ids={Array.from(open, (key) => sessionIdOf(key) ?? '')}
                        title={(id) => sessionTitle(rows, id)}
                        select={openSessionInPane}
                    />
                </div>
                <div className="wb-area" ref={areaRef}>
                    {state.root === null ? (
                        <div className="wb-placeholder">{t('noSessions')}</div>
                    ) : (
                        <div className="wb-canvas">
                            {placement.groups.map((place) => {
                                const group = findGroup(state.root, place.id);
                                if (group === null || group === undefined) return null;
                                const rect =
                                    visibleId !== null && group.id === visibleId
                                        ? {
                                              left: 0,
                                              top: 0,
                                              width: area.width,
                                              height: area.height,
                                          }
                                        : place.rect;
                                const vertical = rect.width <= COLLAPSED_SIZE * 2;
                                return (
                                    <div
                                        key={group.id}
                                        className="wb-slot"
                                        data-hidden={hidden(group.id) ? '' : undefined}
                                        style={{
                                            left: rect.left,
                                            top: rect.top,
                                            width: rect.width,
                                            height: rect.height,
                                        }}
                                    >
                                        {group.collapsed === true ? (
                                            <CollapsedStrip
                                                group={group}
                                                rows={rows}
                                                vertical={vertical}
                                                t={t}
                                                onExpand={() => toggleCollapse(group.id)}
                                            />
                                        ) : (
                                            <Pane
                                                group={group}
                                                rows={rows}
                                                locked={lockedKeys}
                                                draggingKey={draggingKey}
                                                host={host}
                                                t={t}
                                                focused={focusId === group.id}
                                                maximized={maximizedId === group.id}
                                                canSplit={group.tabs.length > 1}
                                                atPaneLimit={atPaneLimit}
                                                atTabLimit={atTabLimit}
                                                onFocus={focusGroup}
                                                onActivate={activate}
                                                onCloseTab={closeTab}
                                                onAddTab={addTab}
                                                onCreate={createSession}
                                                onToggleLock={toggleLock}
                                                onTabMenu={onTabMenu}
                                                onTabPointerDown={onTabPointerDown}
                                                focusTab={focusTab}
                                                allowTabDrag={!narrow}
                                                viewAdapter={host.viewAdapter}
                                                slots={host.slots}
                                                workspaceItems={workspaceItems}
                                                onWorkspaceSelect={selectWorkspace}
                                                onWorkspacePickIntent={armWorkspacePick}
                                                onWorkspaceMenuPick={interceptWorkspaceMenuPick}
                                                showDock={
                                                    host.sidebarRight?.toggleExpanded !== undefined
                                                }
                                                dockOpen={dockOpen}
                                                onToggleDock={toggleDock}
                                                suppressClick={suppressClick}
                                                onSplit={split}
                                                onToggleMaximize={toggleMaximize}
                                                onToggleCollapse={toggleCollapse}
                                                onUnavailable={dropSession}
                                                catalogReady={catalogReady}
                                            />
                                        )}
                                    </div>
                                );
                            })}
                            {hoverAdmissible && hover !== null ? (
                                hover.kind === 'strip' ? (
                                    <div
                                        className="wb-drop-line"
                                        style={{
                                            left: hover.left - 1,
                                            top: hover.top,
                                            height: hover.height,
                                        }}
                                    />
                                ) : (
                                    (() => {
                                        const place = placement.groups.find(
                                            (item) => item.id === hover.groupId
                                        );
                                        if (place === undefined) return null;
                                        const base =
                                            visibleId === hover.groupId
                                                ? {
                                                      left: 0,
                                                      top: 0,
                                                      width: area.width,
                                                      height: area.height,
                                                  }
                                                : place.rect;
                                        const zone = dropZoneRect(base, hover.side);
                                        return (
                                            <div
                                                className="wb-drop"
                                                data-side={hover.side}
                                                style={{
                                                    left: zone.left,
                                                    top: zone.top,
                                                    width: zone.width,
                                                    height: zone.height,
                                                }}
                                            >
                                                <span className="wb-drop-label">
                                                    {hover.side === 'middle'
                                                        ? t('dropCenter')
                                                        : t('dropSplit')}
                                                </span>
                                            </div>
                                        );
                                    })()
                                )
                            ) : null}
                            {visibleId === null
                                ? placement.dividers.map((divider) => {
                                      if (
                                          divider.sizes[divider.index] === COLLAPSED_SIZE ||
                                          divider.sizes[divider.index + 1] === COLLAPSED_SIZE
                                      ) {
                                          return null;
                                      }
                                      return (
                                          <Divider
                                              key={`${divider.path.join('.')}#${divider.index}`}
                                              divider={divider}
                                              disabled={
                                                  divider.sizes[divider.index] === COLLAPSED_SIZE ||
                                                  divider.sizes[divider.index + 1] ===
                                                      COLLAPSED_SIZE
                                              }
                                              label={t('resize')}
                                              onStart={startDrag}
                                              onEqualize={equalize}
                                              onNudge={nudgeDivider}
                                              onCollapse={collapseAtDivider}
                                          />
                                      );
                                  })
                                : null}
                        </div>
                    )}
                </div>
            </div>
        </Activity.Provider>
    );
}
