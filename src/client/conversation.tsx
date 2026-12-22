import { Component, memo, type ReactNode, useCallback, useEffect, useState } from 'react';

import { useRetentionRevision } from './hooks';
import type { HostProps, PaneConversationSnapshot, PaneSessionSnapshot, Translate } from './host';
import { acquireSession } from './layout/retain';

/** Internal session-scoped child slot declared by the main entry and owned by Workbench. */
export const PANE_SLOT = 'dsh-workbench.pane';
/** Optional root list slot rendered beside the view switcher. */
export const VIEW_UTILITIES_SLOT = 'dsh-workbench.view.utilities';

/** Shell placement of an embedded pane resolved from its own session binding. */
export interface PaneShellState {
    phase: 'settling' | 'hero' | 'active';
    hero: boolean;
}

/**
 * Resolve the embedded conversation phase with the same rules as the host
 * conversation panel, but for the pane's explicitly bound session. Missing
 * host data (older or partial hosts) falls back to the docked active composer.
 */
export function resolvePaneShell(
    session: PaneSessionSnapshot | undefined,
    conversation: PaneConversationSnapshot | undefined,
    summaryBlank: boolean | undefined
): PaneShellState {
    if (session === undefined || conversation === undefined) {
        return { phase: 'active', hero: false };
    }
    const activeTargets = conversation.activeTargets;
    const activeCount =
        activeTargets !== undefined && 'size' in activeTargets ? (activeTargets.size ?? 0) : 0;
    const active =
        activeCount > 0 ||
        (session.blank === false && session.awaitingFirstTurn !== true) ||
        session.running === true;
    const shellPhase = active ? 'active' : session.promptAttempted === true ? 'engaging' : 'blank';
    const settling =
        shellPhase === 'blank' && session.openState === 'loading' && summaryBlank !== true;
    const hero = shellPhase === 'blank' && (session.openState === 'open' || summaryBlank === true);
    const phase = settling ? 'settling' : hero ? 'hero' : 'active';
    return { phase, hero };
}

/** Keeps a pane failure inside that pane. */
export class PaneBoundary extends Component<
    { children: ReactNode; label: string },
    { error: string | null }
> {
    state = { error: null as string | null };

    static getDerivedStateFromError(error: unknown) {
        return { error: error instanceof Error ? error.message : String(error) };
    }

    render() {
        if (this.state.error !== null) {
            return (
                <div className="wb-placeholder">
                    {this.props.label} {this.state.error}
                </div>
            );
        }
        return this.props.children;
    }
}

/** Private-adapter view switcher; renders nothing when the adapter is unavailable. */
export function ViewBar({
    sessionId,
    adapter,
}: {
    sessionId: string;
    adapter: NonNullable<HostProps['viewAdapter']>;
}) {
    const [active, setActive] = useState(() => adapter.active(sessionId) ?? 'chat');
    useEffect(() => {
        // The private store materializes after the content mounts; sync a persisted
        // non-chat view once it becomes readable. Failures keep the Chat fallback.
        const timer = window.setTimeout(() => {
            const current = adapter.active(sessionId);
            if (current !== null && current !== '') setActive(current);
        }, 250);
        return () => clearTimeout(timer);
    }, [adapter, sessionId]);
    const tabs = adapter.tabs();
    if (tabs.length < 2) return null;
    return (
        <div className="wb-views" role="tablist">
            {tabs.map((tab) => (
                <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    className="wb-view-tab"
                    aria-selected={active === tab.id}
                    data-active={active === tab.id ? '' : undefined}
                    title={tab.label}
                    onClick={() => {
                        if (adapter.select(sessionId, tab.id === 'chat' ? null : tab.id)) {
                            setActive(tab.id);
                        }
                    }}
                >
                    {tab.label}
                </button>
            ))}
        </div>
    );
}

/** Owner props the pane passes into its declared session-scoped slot. */
interface SessionPaneSlotProps extends HostProps {
    host?: HostProps;
    translate?: Translate;
    catalogReady?: boolean;
    onWorkspaceSelected?: (
        workspaceId: string,
        adopt: (sessionId: string) => void
    ) => Promise<void>;
}

/**
 * Session-scoped bridge: reads this pane's own session/conversation hooks and
 * renders the native embedded conversation with the right hero/active phase.
 */
export function SessionPaneContent(props: SessionPaneSlotProps) {
    const host = props.host ?? props;
    const translate = props.translate ?? ((key: string) => key);
    const session = props.useSession?.((value) => value);
    const conversation = props.useConversation?.((value) => value);
    const summaryBlank = props.useSessions?.((value) => value.byId?.[props.sessionId ?? '']?.blank);
    const shell = resolvePaneShell(session, conversation, summaryBlank);
    const onWorkspaceSelected = props.onWorkspaceSelected;
    const workspaceHandler = useCallback(
        async (workspaceId: string, adopt: (sessionId: string) => void) => {
            if (onWorkspaceSelected === undefined) {
                throw new Error('workspace selection is unavailable');
            }
            await onWorkspaceSelected(workspaceId, adopt);
        },
        [onWorkspaceSelected]
    );
    const renderFactorySlot = host.renderFactorySlot;
    if (typeof renderFactorySlot !== 'function') {
        return <div className="wb-placeholder">{translate('noSlots')}</div>;
    }
    return renderFactorySlot('conversation.content', {
        variant: 'embedded',
        phase: shell.phase,
        hero: shell.hero,
        onWorkspaceSelected: workspaceHandler,
    });
}

/** One pane's conversation, retained for as long as the pane shows it. */
export const PaneContent = memo(function PaneContent({
    sessionId,
    host,
    t,
    onUnavailable,
    catalogReady,
    onWorkspaceSelected,
}: {
    sessionId: string;
    host: HostProps;
    t: Translate;
    onUnavailable: (sessionId: string) => void;
    catalogReady: boolean;
    onWorkspaceSelected?: (
        workspaceId: string,
        adopt: (sessionId: string) => void
    ) => Promise<void>;
}) {
    const { sessions, SessionProvider, renderFactorySlot } = host;
    // Subscribing to the retention source re-renders when `retain` materializes the
    // binding; no local copy of host state and no setState inside the effect.
    useRetentionRevision(sessions, sessionId);

    useEffect(() => {
        if (!catalogReady || typeof sessions?.retain !== 'function') return;
        let release: (() => void) | undefined;
        try {
            release = acquireSession(sessions, sessionId);
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            // A layout saved against another catalog may name a dead session; the
            // owner replaces the pane instead of showing a permanent placeholder.
            if (/unknown session/i.test(message)) onUnavailable(sessionId);
            return;
        }
        return () => {
            release?.();
        };
    }, [sessions, sessionId, onUnavailable, catalogReady]);

    let binding: unknown;
    try {
        binding = typeof sessions?.binding === 'function' ? sessions.binding(sessionId) : undefined;
    } catch {
        binding = undefined;
    }

    if (!catalogReady) {
        return <div className="wb-placeholder">{t('loadingSessions')}</div>;
    }
    if (sessions === undefined || sessions === null) {
        return <div className="wb-placeholder">{t('noSessionsService')}</div>;
    }
    if (typeof SessionProvider !== 'function' || typeof renderFactorySlot !== 'function') {
        return <div className="wb-placeholder">{t('noSlots')}</div>;
    }
    if (binding === undefined || binding === null) {
        return <div className="wb-placeholder">{t('openingSession')}</div>;
    }
    return (
        <SessionProvider session={{ sessionId, binding }}>
            {typeof host.renderSlot === 'function'
                ? host.renderSlot(PANE_SLOT, {
                      host,
                      t,
                      catalogReady,
                      onWorkspaceSelected,
                  })
                : renderFactorySlot('conversation.content', {
                      variant: 'embedded',
                      phase: 'active',
                      hero: false,
                  })}
        </SessionProvider>
    );
});
