import { Component, memo, type ReactNode, useEffect, useState } from 'react';

import { useRetentionRevision } from './hooks';
import type { HostProps, Translate } from './host';
import { acquireSession } from './layout/retain';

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

/** One pane's conversation, retained for as long as the pane shows it. */
export const PaneContent = memo(function PaneContent({
    sessionId,
    host,
    t,
    onUnavailable,
    catalogReady,
}: {
    sessionId: string;
    host: HostProps;
    t: Translate;
    onUnavailable: (sessionId: string) => void;
    catalogReady: boolean;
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
            {renderFactorySlot('conversation.content', {
                variant: 'embedded',
                phase: 'active',
                hero: false,
            })}
        </SessionProvider>
    );
});
