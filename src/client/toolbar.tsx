import { createContext, useContext, useEffect, useRef, useState } from 'react';

import type { StatusMap, Translate } from './host';
import { modes } from './layout/presets';

export const noStatuses: StatusMap = new Map();
export const Activity = createContext(noStatuses);
function statusOf(statuses: StatusMap, id: string) {
    const item = statuses.get(id);
    if (item?.pendingInteraction) return 'waiting';
    if (item?.running) return 'running';
    return item?.completionUnread ? 'done' : null;
}

export function Mark({ id, t }: { id: string; t: Translate }) {
    const status = statusOf(useContext(Activity), id);
    return status ? (
        <span
            className="wb-mark"
            data-status={status}
            role="img"
            aria-label={t(status)}
            title={t(status)}
        >
            {status === 'waiting' ? '?' : status === 'done' ? '✓' : null}
        </span>
    ) : null;
}

export function LayoutButtons({
    current,
    count,
    choose,
    undo,
    canUndo,
    t,
}: {
    current: number | null;
    count: number;
    choose: (n: (typeof modes)[number], button: HTMLButtonElement) => void;
    undo: () => void;
    canUndo: boolean;
    t: Translate;
}) {
    return (
        <div className="wb-tools wb-presets">
            {modes.map((n) => (
                <button
                    type="button"
                    className="wb-tool"
                    key={n}
                    aria-label={t(`layout${n}`)}
                    title={t(`layout${n}`)}
                    aria-pressed={current === n}
                    disabled={count < n}
                    onClick={(event) => choose(n, event.currentTarget)}
                >
                    <svg
                        width="18"
                        height="18"
                        viewBox="0 0 20 20"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        aria-hidden="true"
                    >
                        <rect x="2" y="3" width="16" height="14" rx="2" />
                        {n === 6 ? (
                            <path d="M7.3 3v14M12.7 3v14" />
                        ) : n > 1 ? (
                            <path d="M10 3v14" />
                        ) : null}
                        {n >= 4 && <path d="M2 10h16" />}
                    </svg>
                </button>
            ))}
            <button
                type="button"
                className="wb-tool"
                aria-label={t('undoLayout')}
                title={t('undoLayout') + ' · Ctrl+Z'}
                disabled={!canUndo}
                onClick={undo}
            >
                <svg
                    width="18"
                    height="18"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                >
                    <path d="M7 4 2 9l5 5M3 9h9a5 5 0 0 1 5 5v2" />
                </svg>
            </button>
        </div>
    );
}

export function Attention({
    ids,
    title,
    select,
    t,
}: {
    ids: string[];
    title: (id: string) => string;
    select: (id: string) => void;
    t: Translate;
}) {
    const statuses = useContext(Activity);
    return (
        <div className="wb-tools">
            {(['running', 'waiting'] as const).map((kind) => {
                const matches = ids.filter((id) => statusOf(statuses, id) === kind);
                return matches.length ? (
                    <StatusList
                        key={kind}
                        kind={kind}
                        ids={matches}
                        title={title}
                        select={select}
                        t={t}
                    />
                ) : null;
            })}
        </div>
    );
}

function StatusList({
    kind,
    ids,
    title,
    select,
    t,
}: {
    kind: string;
    ids: string[];
    title: (id: string) => string;
    select: (id: string) => void;
    t: Translate;
}) {
    const [expanded, setExpanded] = useState(false);
    const anchor = useRef<HTMLSpanElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        if (!expanded) return;
        const outside = (e: Event) => {
            if (!anchor.current?.contains(e.target as Node)) setExpanded(false);
        };
        const escape = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setExpanded(false);
                trigger.current?.focus();
            }
        };
        document.addEventListener('keydown', escape);
        document.addEventListener('pointerdown', outside);
        document.addEventListener('focusin', outside);
        return () => {
            document.removeEventListener('keydown', escape);
            document.removeEventListener('pointerdown', outside);
            document.removeEventListener('focusin', outside);
        };
    }, [expanded]);
    return (
        <span ref={anchor} className="wb-count">
            <button
                ref={trigger}
                type="button"
                className="wb-tool"
                aria-expanded={expanded}
                data-status={kind}
                title={t(kind)}
                aria-label={`${t(kind)}: ${ids.length}`}
                onClick={() => setExpanded(!expanded)}
            >
                <Mark id={ids[0]!} t={t} />
                <span className="wb-count-label">{t(kind)}</span>
                {ids.length}
            </button>
            {expanded && (
                <span className="wb-menu wb-attention">
                    {ids.map((id) => (
                        <button
                            type="button"
                            className="wb-menu-item"
                            key={id}
                            title={title(id)}
                            onClick={() => {
                                setExpanded(false);
                                select(id);
                            }}
                        >
                            <Mark id={id} t={t} />
                            <span className="wb-menu-label">{title(id)}</span>
                        </button>
                    ))}
                </span>
            )}
        </span>
    );
}
