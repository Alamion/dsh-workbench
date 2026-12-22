/**
 * Minimal typed faces of the host contracts this plugin touches.
 *
 * The Host packages are peers supplied at runtime, so the plugin keeps its own
 * narrow view of them instead of importing implementation-heavy type graphs.
 * Widening a face here is the explicit act of widening what the plugin may do.
 */
import type { ComponentType, ReactNode } from 'react';

import type { ViewAdapter } from './viewAdapter';

export type Translate = (key: string, params?: Record<string, unknown>) => string;

/** One Host-listed session row (only the fields the workbench reads). */
export interface SessionRow {
    id: string;
    title?: string;
    displayTitle?: string;
    blank?: boolean;
    origin?: 'subagent' | string;
    running?: boolean;
    updatedAt?: number;
    readonly [key: string]: unknown;
}

export type StatusMap = ReadonlyMap<
    string,
    {
        pendingInteraction?: { kind: string };
        running?: boolean;
        completionUnread?: boolean;
    }
>;

export interface SessionListSnapshot {
    /** Host-list membership order; `byId` also holds retained fallback rows. */
    ids?: readonly string[];
    byId?: Readonly<Record<string, SessionRow>>;
    phase?: 'pending' | 'ready' | string;
    readonly [key: string]: unknown;
}

/** Session lifecycle fields the pane home phase depends on. */
export interface PaneSessionSnapshot {
    blank?: boolean;
    awaitingFirstTurn?: boolean;
    running?: boolean;
    promptAttempted?: boolean;
    openState?: 'cold' | 'loading' | 'open' | 'error' | string;
}

/** Conversation activity fields the pane home phase depends on. */
export interface PaneConversationSnapshot {
    activeTargets?: { readonly size?: number } | ReadonlySet<string> | undefined;
}

/** Minimal selector-hook shape delivered by the host to session-scoped slots. */
export type PaneSelectorHook<T> = <S>(select: (value: T) => S) => S;

/** `ctx.slots` entry lookup/subscription used to reserve row space only for real consumers. */
export interface SlotEntriesFace {
    entries(name: string): readonly unknown[];
    subscribe(name: string, listener: () => void): () => void;
}

/** A Host observable exposed to features (getSnapshot/subscribe pair). */
export interface ObservableFace<T> {
    getSnapshot(): T;
    subscribe?(listener: () => void): () => void;
}

/** One owned retention of a session generation. */
export interface RetainHandle {
    ready?: Promise<unknown>;
    release?: () => void;
}

export interface RetainInfoFace {
    getSnapshot?(): unknown;
    subscribe?(listener: () => void): () => void;
}

export interface SessionCreateOptions {
    workspaceId?: string;
    cwd?: string;
    sessionId?: string;
    agentPreset?: string;
}

/** `ctx.sessions` as far as the workbench uses it. */
export interface SessionsFace {
    list?: ObservableFace<SessionListSnapshot>;
    retain?(
        id: string,
        options: { source: string; facets?: { conversation: boolean } }
    ): RetainHandle;
    binding?(id: string): unknown;
    retainInfo?(id: string): RetainInfoFace;
    create?(options?: SessionCreateOptions): Promise<string>;
}

/** One Workspace view row (session ownership is what the picker needs). */
export interface WorkspaceView {
    workspaceId: string;
    title?: string;
    sessionIds?: readonly string[];
    readonly [key: string]: unknown;
}

export interface WorkspaceListSnapshot {
    items?: readonly WorkspaceView[];
    readonly [key: string]: unknown;
}

/** `ctx.workspaces` as far as the workbench uses it. */
export interface WorkspacesFace {
    list?: ObservableFace<WorkspaceListSnapshot>;
}

export interface MainSelection {
    sessionId?: string;
    readonly [key: string]: unknown;
}

/** `ctx.sidebarRight`: the host right dock (files, console, context panels). */
export interface SidebarRightFace {
    mounted?: ObservableFace<string | undefined>;
    isExpanded?(): boolean;
    toggleExpanded?(): void;
}

/** `ctx.uiWorkspace`: the host's selection is the native "open this session" funnel. */
export interface UiWorkspaceFace {
    selection?: ObservableFace<MainSelection>;
    openSession?(target: string): void;
    /** Resolve/create the reusable blank session of a workspace without changing selection. */
    connectWorkspace?(workspaceId: string): Promise<string>;
    openWorkspace?(workspaceId: string, beforeOpen?: (sessionId: string) => void): Promise<void>;
}

export interface LocaleSnapshot {
    active?: string;
    readonly [key: string]: unknown;
}

/** `ctx.locale` as far as the workbench uses it. */
export interface LocaleFace extends ObservableFace<LocaleSnapshot> {
    bind?(namespace: string): Translate;
    register?(namespace: string, dictionaries: Record<string, Record<string, string>>): () => void;
}

/** Props the Host injects into a `main` slot entry, plus the services we add. */
export interface HostProps {
    initialSessionId?: string;
    sessions?: SessionsFace;
    /** Standard props available inside an explicitly bound session scope. */
    sessionId?: string;
    useSession?: PaneSelectorHook<PaneSessionSnapshot | undefined>;
    useConversation?: PaneSelectorHook<PaneConversationSnapshot | undefined>;
    useSessions?: PaneSelectorHook<{ byId?: Readonly<Record<string, SessionRow | undefined>> }>;
    /** Slot registry entry view used for optional consumer occupancy. */
    slots?: SlotEntriesFace;
    useSessionStatus?: (select: (snapshot: StatusMap) => StatusMap) => StatusMap;
    workspaces?: WorkspacesFace;
    uiWorkspace?: UiWorkspaceFace;
    sidebarRight?: SidebarRightFace;
    locale?: LocaleFace;
    t?: Translate;
    openSessionMenu?: (sessionId: string, displayTitle: string, x: number, y: number) => void;
    viewAdapter?: ViewAdapter | null;
    SessionProvider?: ComponentType<{
        session: { sessionId: string; binding: unknown };
        children?: ReactNode;
    }>;
    renderFactorySlot?: (
        name: string,
        props: Record<string, unknown>,
        options?: {
            slots?: Record<string, (props: Record<string, unknown>) => ReactNode>;
            fallback?: ReactNode;
        }
    ) => ReactNode;
    renderSlot?: (name: string, props: Record<string, unknown>) => ReactNode;
    readonly [key: string]: unknown;
}

/** One `slots.register` option set (only the fields this plugin sets). */
export interface SlotEntryOptions {
    name: string;
    key?: string;
    priority?: number;
    children?: Record<
        string,
        { kind: 'single' | 'list'; scope: 'session' | 'session-maybe' | 'root' }
    >;
    readonly [key: string]: unknown;
}

/** `ctx.slots` as far as the workbench uses it. */
export interface SlotsFace extends SlotEntriesFace {
    inject(name: string, callback: () => () => void): () => void;
    register(options: SlotEntryOptions, component: ComponentType<HostProps>): () => void;
}

/** One contribution action returned from a host context-menu resolver. */
export interface ContextMenuAction {
    id: string;
    label: string;
    separatorBefore?: boolean;
    run?: () => void | Promise<void>;
}

export interface ContextMenuSessionTarget {
    sessionId?: string;
    displayTitle?: string;
}

/** `ctx.contextMenus` as far as the workbench uses it. */
export interface ContextMenusFace {
    register(contribution: {
        id: string;
        target: 'session';
        order: number;
        resolve(target: ContextMenuSessionTarget): readonly ContextMenuAction[];
    }): () => void;
    open(
        target: { kind: 'session'; value: { sessionId: string; displayTitle: string } },
        point: { x: number; y: number }
    ): void;
}

/** The slice of the plugin `ctx` the workspace installer needs. */
export interface InstallContext {
    slots?: SlotsFace;
    sessions?: SessionsFace;
    locale?: LocaleFace;
    get?(name: string): unknown;
    effect?(callback: () => () => void): unknown;
}
