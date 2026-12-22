import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { PaneBoundary, PaneContent, VIEW_UTILITIES_SLOT, ViewBar } from './conversation';
import { useSlotOccupied } from './hooks';
import type { HostProps, SessionRow, SlotEntriesFace, Translate, WorkspaceView } from './host';
import { sessionIdOf, type TabKey } from './layout/keys';
import { MAX_GROUPS, MAX_OPEN_TABS } from './layout/limits';
import type { GroupNode, SplitSide } from './layout/tree';
import { Mark } from './toolbar';
export const sessionTitle = (
    rows: Record<string, SessionRow> | undefined,
    sessionId: string
): string => {
    const row = rows?.[sessionId];
    for (const value of [row?.title, row?.displayTitle]) {
        if (typeof value === 'string' && value.trim() !== '' && value !== sessionId) return value;
    }
    return sessionId.slice(0, 18);
};

/** Overflow menu for pane actions (split, lock, collapse). */
function ActionsMenu({
    canSplit,
    atPaneLimit,
    locked,
    t,
    onSplit,
    onToggleCollapse,
    onToggleLock,
    onClose,
}: {
    canSplit: boolean;
    atPaneLimit: boolean;
    locked: boolean;
    t: Translate;
    onSplit: (side: SplitSide) => void;
    onToggleCollapse: () => void;
    onToggleLock: () => void;
    onClose: () => void;
}) {
    const splitDisabled = !canSplit || atPaneLimit;
    const splitTitle = !canSplit
        ? t('splitNeedsTwo')
        : atPaneLimit
          ? t('maxPanes', { max: MAX_GROUPS })
          : undefined;
    const item = (
        id: string,
        label: string,
        run: () => void,
        options: { disabled?: boolean; title?: string; separatorBefore?: boolean } = {}
    ) => (
        <button
            key={id}
            type="button"
            role="menuitem"
            className="wb-menu-item"
            disabled={options.disabled}
            title={options.title}
            data-separator={options.separatorBefore ? '' : undefined}
            onClick={() => {
                run();
                onClose();
            }}
        >
            {label}
        </button>
    );
    return (
        <div className="wb-menu" role="menu" aria-label={t('paneActions')}>
            {item('split-right', t('splitRight'), () => onSplit('right'), {
                disabled: splitDisabled,
                title: splitTitle,
            })}
            {item('split-down', t('splitDown'), () => onSplit('bottom'), {
                disabled: splitDisabled,
                title: splitTitle,
            })}
            {item('lock', locked ? t('unlockTab') : t('lockTab'), onToggleLock, {
                separatorBefore: true,
            })}
            {item('collapse', t('collapse'), onToggleCollapse)}
        </div>
    );
}

/** The session picker of a pane's "+" button. */
function SessionMenu({
    rows,
    t,
    onPick,
    onCreate,
    onClose,
}: {
    rows: Record<string, SessionRow>;
    t: Translate;
    onPick: (sessionId: string) => void;
    onCreate: () => void;
    onClose: () => void;
}) {
    const allIds = Object.keys(rows);
    // Blank provisional sessions and subagent rows are noise in a picker; a profile
    // without anything else still lists them so its single session is reachable.
    const documents = allIds.filter((id) => {
        const row = rows[id];
        return row?.origin !== 'subagent' && row?.blank !== true;
    });
    const ids = documents.length > 0 ? documents : allIds;
    const labels = ids.map((id) => sessionTitle(rows, id));
    const seen = new Map<string, number>();
    for (const label of labels) seen.set(label, (seen.get(label) ?? 0) + 1);
    return (
        <div className="wb-menu" role="menu" aria-label={t('pickSession')}>
            <button
                type="button"
                className="wb-menu-item wb-menu-new"
                role="menuitem"
                onClick={() => {
                    onCreate();
                    onClose();
                }}
            >
                <span className="wb-menu-label">+ {t('newSession')}</span>
            </button>
            {ids.length === 0 ? (
                <div className="wb-menu-empty">{t('noSessionsInList')}</div>
            ) : (
                ids.map((id, index) => {
                    const base = labels[index]!;
                    const duplicate = (seen.get(base) ?? 0) > 1;
                    return (
                        <button
                            key={id}
                            type="button"
                            className="wb-menu-item"
                            role="menuitem"
                            title={duplicate ? id : base}
                            onClick={() => {
                                onPick(id);
                                onClose();
                            }}
                        >
                            <span className="wb-menu-label">
                                {duplicate ? `${base} · ${id.slice(-6)}` : base}
                            </span>
                        </button>
                    );
                })
            )}
        </div>
    );
}

interface PaneProps {
    group: GroupNode;
    rows: Record<string, SessionRow>;
    host: HostProps;
    t: Translate;
    focused: boolean;
    maximized: boolean;
    canSplit: boolean;
    atPaneLimit: boolean;
    atTabLimit: boolean;
    onFocus: (groupId: string) => void;
    onActivate: (groupId: string, key: TabKey) => void;
    onCloseTab: (key: TabKey) => void;
    locked: ReadonlySet<TabKey>;
    draggingKey: TabKey | null;
    onAddTab: (groupId: string, sessionId: string) => void;
    onCreate: (groupId: string) => void;
    onToggleLock: (key: TabKey) => void;
    onTabMenu: (sessionId: string, title: string, x: number, y: number) => void;
    onTabPointerDown: (
        event: React.PointerEvent<HTMLElement>,
        key: TabKey,
        groupId: string
    ) => void;
    focusTab: (groupId: string, key: TabKey) => void;
    allowTabDrag: boolean;
    viewAdapter: HostProps['viewAdapter'];
    slots?: SlotEntriesFace;
    workspaceItems: readonly WorkspaceView[];
    onWorkspaceSelect: (
        groupId: string,
        startedSessionId: string,
        workspaceId: string,
        adopt: (sessionId: string) => void
    ) => Promise<void>;
    onWorkspacePickIntent: (groupId: string, startedSessionId: string) => void;
    onWorkspaceMenuPick: (
        groupId: string,
        startedSessionId: string,
        workspaceId: string
    ) => boolean;
    showDock: boolean;
    dockOpen: boolean;
    onToggleDock: () => void;
    suppressClick: () => boolean;
    onSplit: (groupId: string, side: SplitSide) => void;
    onToggleMaximize: (groupId: string) => void;
    onToggleCollapse: (groupId: string) => void;
    onUnavailable: (sessionId: string) => void;
    catalogReady: boolean;
}

function PaneView(props: PaneProps) {
    const {
        group,
        rows,
        locked,
        draggingKey,
        host,
        t,
        focused,
        maximized,
        canSplit,
        atPaneLimit,
        atTabLimit,
        onFocus,
        onActivate,
        onCloseTab,
        onAddTab,
        onCreate,
        onToggleLock,
        onTabMenu,
        onTabPointerDown,
        focusTab,
        allowTabDrag,
        viewAdapter,
        slots,
        workspaceItems,
        onWorkspaceSelect,
        onWorkspacePickIntent,
        onWorkspaceMenuPick,
        showDock,
        dockOpen,
        onToggleDock,
        suppressClick,
        onSplit,
        onToggleMaximize,
        onToggleCollapse,
        onUnavailable,
        catalogReady,
    } = props;
    const [menu, setMenu] = useState<'sessions' | 'actions' | null>(null);
    const [menuPos, setMenuPos] = useState<{
        left: number;
        top: number;
        width: number;
        maxHeight: number;
    } | null>(null);
    const menuAnchorRef = useRef<HTMLElement | null>(null);
    const menuRef = useRef<HTMLDivElement | null>(null);
    const shownId = sessionIdOf(group.shown);
    const addTitle = atTabLimit ? t('maxTabs', { max: MAX_OPEN_TABS }) : t('addSession');
    const utilitiesOccupied = useSlotOccupied(slots, VIEW_UTILITIES_SLOT);
    const selectWorkspace = useCallback(
        async (workspaceId: string, adopt: (sessionId: string) => void) => {
            if (shownId === null) throw new Error('no shown session');
            await onWorkspaceSelect(group.id, shownId, workspaceId, adopt);
        },
        [group.id, shownId, onWorkspaceSelect]
    );

    // Detect the native hero workspace chip. Its slot outlet is its parent's child,
    // so Workbench never needs a second workspace selector row.
    const armWorkspacePick = (event: React.SyntheticEvent) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const chip = target.closest('button[aria-haspopup="menu"]');
        if (chip === null || chip.parentElement === null) return;
        if (
            chip.parentElement.querySelector(
                ':scope > [data-slot="conversation.hero.workspace"]'
            ) === null
        ) {
            return;
        }
        if (shownId !== null) onWorkspacePickIntent(group.id, shownId);
    };

    const openMenu = (kind: 'sessions' | 'actions', anchor: HTMLElement) => {
        menuAnchorRef.current = anchor;
        const rect = anchor.getBoundingClientRect();
        const width = Math.min(300, Math.max(180, window.innerWidth - 16));
        const maxHeight = Math.min(320, Math.max(120, window.innerHeight - 16));
        const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
        const below = rect.bottom + 4;
        const top =
            below + maxHeight > window.innerHeight - 8
                ? Math.max(8, rect.top - maxHeight - 4)
                : below;
        setMenuPos({ left, top, width, maxHeight });
        setMenu(kind);
    };

    useEffect(() => {
        if (!menu) return;
        const first = menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]');
        first?.focus();
        const onPointer = (event: PointerEvent) => {
            const target = event.target as Node | null;
            if (target === null) return;
            if (menuRef.current?.contains(target) === true) return;
            if (menuAnchorRef.current?.contains(target) === true) return;
            setMenu(null);
        };
        const onKey = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            event.preventDefault();
            setMenu(null);
            menuAnchorRef.current?.focus();
        };
        document.addEventListener('pointerdown', onPointer, true);
        document.addEventListener('keydown', onKey, true);
        return () => {
            document.removeEventListener('pointerdown', onPointer, true);
            document.removeEventListener('keydown', onKey, true);
        };
    }, [menu]);

    return (
        <section
            className="wb-pane"
            data-group={group.id}
            data-focused={focused ? '' : '0'}
            onPointerDownCapture={(event) => {
                const target = event.target as Element;
                // Tab activation already selects the destination. Do not select its
                // previous conversation first (and potentially resize the dock).
                if (target.closest('.wb-tab')) return;
                // Portaled menus (including the native hero workspace picker) bubble
                // through the React tree; their interaction belongs to the menu.
                if (target.closest('[role="menu"], [role="listbox"], [role="dialog"]') !== null) {
                    return;
                }
                onFocus(group.id);
                armWorkspacePick(event);
            }}
            onKeyDownCapture={(event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                armWorkspacePick(event);
            }}
            onClickCapture={(event) => {
                const target = event.target;
                if (!(target instanceof Element) || shownId === null) return;
                const item = target.closest('[role="menuitem"]');
                const menu = item?.closest('[role="menu"]') ?? null;
                if (item === null || menu === null) return;
                // The 0.3 host filters menu rows by its search text; row order is
                // stable only for the unfiltered picker.
                if (menu.querySelector('input') !== null) return;
                const items = Array.from(menu.querySelectorAll('[role="menuitem"]'));
                const index = items.indexOf(item);
                const workspace = index >= 0 ? workspaceItems[index] : undefined;
                if (workspace === undefined) return;
                if (onWorkspaceMenuPick(group.id, shownId, workspace.workspaceId)) {
                    event.preventDefault();
                    event.stopPropagation();
                    item.dispatchEvent(
                        new KeyboardEvent('keydown', {
                            key: 'Escape',
                            bubbles: true,
                            cancelable: true,
                        })
                    );
                }
            }}
        >
            <div className="wb-tabs">
                <div
                    className="wb-tab-strip"
                    role="tablist"
                    onWheel={(event) => {
                        const strip = event.currentTarget;
                        if (strip.scrollWidth <= strip.clientWidth) return;
                        strip.scrollLeft += event.deltaY || event.deltaX;
                    }}
                >
                    {group.tabs.map((key) => {
                        const id = sessionIdOf(key) ?? '';
                        const title = sessionTitle(rows, id);
                        const isLocked = locked.has(key);
                        return (
                            <div
                                key={key}
                                role="tab"
                                id={`wb-tab-${group.id}-${key}`}
                                tabIndex={group.shown === key ? 0 : -1}
                                aria-selected={group.shown === key}
                                aria-controls={`wb-pane-body-${group.id}`}
                                aria-keyshortcuts="ArrowLeft ArrowRight Home End"
                                className="wb-tab"
                                data-active={group.shown === key ? '' : undefined}
                                data-locked={isLocked ? '' : undefined}
                                data-dragging={draggingKey === key ? '' : undefined}
                                title={title}
                                onPointerDown={(event) => {
                                    if (allowTabDrag) onTabPointerDown(event, key, group.id);
                                }}
                                onClick={() => {
                                    if (suppressClick()) return;
                                    onActivate(group.id, key);
                                }}
                                onKeyDown={(event) => {
                                    if (event.target !== event.currentTarget) return;
                                    // Alt/Ctrl/Meta combinations belong to the global shortcut;
                                    // handling them here too moved two tabs per press.
                                    if (event.altKey || event.ctrlKey || event.metaKey) return;
                                    const step =
                                        event.key === 'ArrowRight'
                                            ? 1
                                            : event.key === 'ArrowLeft'
                                              ? -1
                                              : 0;
                                    if (step === 0 && event.key !== 'Home' && event.key !== 'End') {
                                        return;
                                    }
                                    event.preventDefault();
                                    const tabs = Array.from(
                                        event.currentTarget.parentElement?.querySelectorAll<HTMLElement>(
                                            '[role="tab"]'
                                        ) ?? []
                                    );
                                    const index = tabs.indexOf(event.currentTarget);
                                    const nextIndex =
                                        event.key === 'Home'
                                            ? 0
                                            : event.key === 'End'
                                              ? tabs.length - 1
                                              : (index + step + tabs.length) % tabs.length;
                                    const next = tabs[nextIndex];
                                    if (next === undefined) return;
                                    const nextKey = group.tabs[nextIndex];
                                    if (nextKey !== undefined) {
                                        onActivate(group.id, nextKey);
                                        focusTab(group.id, nextKey);
                                    }
                                }}
                                onContextMenu={(event) => {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    onTabMenu(id, title, event.clientX, event.clientY);
                                }}
                            >
                                <Mark id={id} t={t} />
                                <span className="wb-tab-label">{title}</span>
                                {isLocked ? (
                                    <button
                                        type="button"
                                        className="wb-tab-lock"
                                        aria-label={t('unlockTab')}
                                        title={t('unlockTab')}
                                        onClick={(event) => {
                                            event.stopPropagation();
                                            onToggleLock(key);
                                        }}
                                    >
                                        🔒
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        className="wb-tab-close"
                                        aria-label={t('closeTab')}
                                        title={t('closeTab')}
                                        onClick={(event) => {
                                            event.stopPropagation();
                                            onCloseTab(key);
                                        }}
                                    >
                                        ×
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>
                <span className="wb-tabs-spacer" />
                <span className="wb-menu-anchor">
                    <button
                        type="button"
                        className="wb-icon-btn"
                        title={addTitle}
                        aria-label={addTitle}
                        aria-haspopup="menu"
                        aria-expanded={menu === 'sessions'}
                        disabled={atTabLimit}
                        onClick={(event) =>
                            menu === 'sessions'
                                ? setMenu(null)
                                : openMenu('sessions', event.currentTarget)
                        }
                    >
                        +
                    </button>
                </span>
                {showDock ? (
                    <button
                        type="button"
                        className="wb-icon-btn"
                        title={t('dock')}
                        aria-label={t('dock')}
                        aria-pressed={dockOpen}
                        data-pressed={dockOpen ? '' : undefined}
                        onClick={onToggleDock}
                    >
                        ◨
                    </button>
                ) : null}
                <button
                    type="button"
                    className="wb-icon-btn"
                    title={maximized ? t('restore') : t('maximize')}
                    aria-label={maximized ? t('restore') : t('maximize')}
                    onClick={() => onToggleMaximize(group.id)}
                >
                    {maximized ? <RestoreGlyph /> : <MaximizeGlyph />}
                </button>
                <button
                    type="button"
                    className="wb-icon-btn"
                    title={t('paneActions')}
                    aria-label={t('paneActions')}
                    aria-haspopup="menu"
                    aria-expanded={menu === 'actions'}
                    onClick={(event) =>
                        menu === 'actions'
                            ? setMenu(null)
                            : openMenu('actions', event.currentTarget)
                    }
                >
                    ⋯
                </button>
            </div>
            {menu !== null && menuPos !== null
                ? createPortal(
                      <div
                          ref={menuRef}
                          style={{
                              position: 'fixed',
                              zIndex: 2147483000,
                              left: menuPos.left,
                              top: menuPos.top,
                              width: menuPos.width,
                              maxHeight: menuPos.maxHeight,
                          }}
                      >
                          {menu === 'sessions' ? (
                              <SessionMenu
                                  rows={rows}
                                  t={t}
                                  onPick={(sessionId) => onAddTab(group.id, sessionId)}
                                  onCreate={() => onCreate(group.id)}
                                  onClose={() => setMenu(null)}
                              />
                          ) : (
                              <ActionsMenu
                                  canSplit={canSplit}
                                  atPaneLimit={atPaneLimit}
                                  locked={locked.has(group.shown)}
                                  t={t}
                                  onSplit={(side) => onSplit(group.id, side)}
                                  onToggleCollapse={() => onToggleCollapse(group.id)}
                                  onToggleLock={() => onToggleLock(group.shown)}
                                  onClose={() => setMenu(null)}
                              />
                          )}
                      </div>,
                      document.body
                  )
                : null}
            {(() => {
                const viewBarVisible =
                    shownId !== null &&
                    viewAdapter !== null &&
                    viewAdapter !== undefined &&
                    viewAdapter.tabs().length > 1;
                const utilitiesVisible =
                    shownId !== null && utilitiesOccupied && typeof host.renderSlot === 'function';
                if (!viewBarVisible && !utilitiesVisible) return null;
                return (
                    <div className="wb-view-row">
                        {viewBarVisible ? (
                            <ViewBar key={shownId} sessionId={shownId} adapter={viewAdapter!} />
                        ) : null}
                        {utilitiesVisible ? (
                            <span className="wb-view-utilities">
                                {host.renderSlot!(VIEW_UTILITIES_SLOT, {
                                    paneId: shownId,
                                    row: rows[shownId],
                                })}
                            </span>
                        ) : null}
                    </div>
                );
            })()}
            <div
                className="wb-body"
                id={`wb-pane-body-${group.id}`}
                role="tabpanel"
                aria-labelledby={
                    group.shown === '' ? undefined : `wb-tab-${group.id}-${group.shown}`
                }
            >
                {shownId === null ? (
                    <div className="wb-placeholder">{t('emptyPane')}</div>
                ) : (
                    <PaneBoundary key={shownId} label={t('paneError')}>
                        <PaneContent
                            sessionId={shownId}
                            host={host}
                            t={t}
                            onUnavailable={onUnavailable}
                            catalogReady={catalogReady}
                            onWorkspaceSelected={selectWorkspace}
                        />
                    </PaneBoundary>
                )}
            </div>
        </section>
    );
}

export const Pane = memo(PaneView);

/** Two outward arrows: the pane takes the whole area. */
function MaximizeGlyph() {
    return (
        <svg className="wb-icon-svg" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M6.5 6.5 L13 0 M13 0 H9.8 M13 0 V3.2" transform="translate(1.5 1.5)" />
            <path d="M6.5 6.5 L0 13 M0 13 H3.2 M0 13 V9.8" transform="translate(1.5 1.5)" />
        </svg>
    );
}

/** Two arrows from opposite corners toward the middle: the previous layout returns. */
function RestoreGlyph() {
    return (
        <svg className="wb-icon-svg" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M13.5 2.5 L9.2 6.8 M9.2 6.8 H12.4 M9.2 6.8 V3.6" />
            <path d="M2.5 13.5 L6.8 9.2 M6.8 9.2 H3.6 M6.8 9.2 V12.4" />
        </svg>
    );
}

/** A collapsed group drawn as a strip along its split edge. */
export function CollapsedStrip({
    group,
    rows,
    vertical,
    t,
    onExpand,
}: {
    group: GroupNode;
    rows: Record<string, SessionRow>;
    vertical: boolean;
    t: Translate;
    onExpand: () => void;
}) {
    const id = sessionIdOf(group.shown) ?? sessionIdOf(group.tabs[0] ?? '') ?? '';
    const label = sessionTitle(rows, id);
    return (
        <button
            type="button"
            className="wb-collapsed"
            data-direction={vertical ? 'vertical' : 'horizontal'}
            title={t('expand')}
            aria-label={t('expand')}
            onClick={onExpand}
        >
            <span className="wb-collapsed-glyph">▸</span>
            <span className="wb-collapsed-label">{label}</span>
        </button>
    );
}
