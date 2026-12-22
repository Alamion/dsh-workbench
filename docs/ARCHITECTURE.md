# Architecture notes

## Layout model

`group` leaves and `split` nodes:

```ts
type LayoutNode =
    | { type: 'group'; id: string; tabs: TabKey[]; shown: TabKey; collapsed?: boolean }
    | { type: 'split'; direction: 'row' | 'column'; children: LayoutNode[]; weights: number[] };
```

- `row` = children side by side, `column` = one above another → both split axes come from one type.
- `weights` are relative sizes; resize updates the two neighbours through `fitSizes`.
- Tab keys are `s:<sessionId>` (see `src/client/layout/keys.ts`); a pane-level view
  (`chat` / `trajectory` / …) is a property of the tab, decision pending (stage 2).
- Limits: 6 groups, 12 open sessions (`src/client/layout/limits.ts`).

## Port boundaries from ttgamer

Port as-is (domain-agnostic, with tests):

- `layoutTree.ts`, `layout.ts`, `types.ts` (split tree, rects, fitSizes, normalization)
- `paneStore.ts` (operations + persistence), reduced to a store adapter over DSH storage
- `dropTargets.ts`, `useTabDrag.ts` (four-side drops)
- `PaneGroup/PaneTabs/TabMenu` interaction logic (className and i18n replaced)

Replace:

- `tabKeys` — documents → sessions
- tab content — documents → DSH slot factories `conversation.content` and
  `conversation.session.header` (per pane, inside `SessionProvider`)
- persistence key — `ttgamer:panes:v2` → `dsh-workbench:layout:v1` (browser)
- styling — Tailwind utilities → DSH theme tokens (`var(--dsh-*)`), CSS Modules or scoped Tailwind
  with preflight off
- i18n — ttgamer dictionaries → DSH locale service (`ru`, `en`, `zh`)

## Rendering per pane

Each pane renders, inside the session scope:

1. `conversation.session.header` factory (optional at MVP) — title, mode chips, view tabs;
2. `conversation.content` factory — messages, composer, tool cards.

This is the same mechanism official panels use; no host class-name hacks.

## Persistence

Versioned JSON `dsh-workbench:layout:v1` in browser `localStorage`. The decoder validates the whole
tree before use: node discriminants, non-empty unique group ids and tab keys, `shown` membership,
finite positive weights, nesting depth, and the 6-pane/12-tab limits. Auxiliary fields are filtered
to open tabs, `locked` defaults to `[]` for old blobs, and an invalid blob is ignored (the workspace
starts empty). Writes are best-effort; quota failures are swallowed. A host storage unit is still
the planned replacement, so layouts do not yet follow the browser/profile.

## Shipped client

```
src/client/
  index.ts          apply(ctx) → installWorkspace(ctx)
  workspace.tsx     main-slot composition, geometry, layout operations
  pane.tsx          tabs, menus and collapsed strip
  conversation.tsx  session scope, view adapter consumer, boundary and retention
  divider.tsx       resize preview, commit, cancel and keyboard support
  hooks.ts          host snapshots; one catalogue subscription shared with lifecycle
  lifecycle.ts      persistence and authoritative catalogue deltas
  navigation.ts     focus ownership, sidebar gestures, host selection and right dock
  styles.ts         one injected <style> on DSH tokens
  layout/           tree, geometry, dropTargets, keys, store, retain
```

- Entry props do not include the sessions service; `installWorkspace` passes `ctx.sessions` down.
- Declaring a session-scoped child (`kind: 'single', scope: 'session-maybe'`) is what injects
  `SessionProvider` / `renderFactorySlot` into the entry; the child itself is never rendered.
- A pane keeps a reference through `layout/retain.ts` and renders
  `renderFactorySlot('conversation.content', { variant: 'embedded', phase: 'active', hero: false })`
  inside `<SessionProvider session={{ sessionId, binding }}>`.

## Verified host pitfalls (0.2.2-rc.5)

- `sessions.retain` accepts an undocumented `facets: { conversation: true }`; without it only the
  focused pane gets a transcript. Retry without it if a future host rejects the field.
- Release has a 500 ms grace window: moving a tab between panes otherwise drops the scope and the
  new pane opens without history.
- `sessions.list` rows come from `snapshot.ids`; `byId` also holds retained fallback rows that are
  not host-listed.
- A persisted layout must not call `retain` before the catalogue is ready, and missing ids must not
  be reconciled away while it is loading, or reloads erase the layout.

## Stage 2 additions

- The canvas is absolutely positioned from `rectsOf(root, area, preview)`. A divider drag previews
  weights with `moveDivider`/`weightsOf` and commits with `setWeightsAt`; a double-click splits the
  pair evenly.
- Collapse uses `setCollapsed` (28 px strip); maximize stores a group id in `LayoutState.maximized`.
  Single-pane views (maximize and narrow) give the visible group the full measured area while other
  panes stay mounted with `display:none`, so their retained conversations are not torn down.
- Below `SIDE_BY_SIDE_WIDTH` (768 px) the bar shows numbered pane chips; the active group fills the
  area. Chips and pane interactions clear maximize.
- Limits: `layout/limits.ts` (6 groups, 12 open tabs) gate the split and add controls.
- Locale: `src/client/locales.ts` registers ru/en/zh at apply time; `Workspace` subscribes to the
  locale snapshot and re-renders labels on a live switch.

## Stage 3 additions

- **Tab drag**: pointer events on the tab (`data-dragging` while active) with a 6 px threshold;
  `elementFromPoint` finds a **tab strip**, `gapAt` picks the insertion gap, and a line previews it.
  Dropping on a pane body does nothing for a tab drag; `applyStripDrop` moves it. Sidebar session
  drags may still use the body (`edgeAt`/`bodyTarget`: middle add, edge split). A `suppressClick` ref stops the click that
  follows a drag from re-activating the tab. A `.wb-drop` overlay previews the landing zone.
- **Sidebar drag**: global capture listeners record `data-row-key="session:<id>"` on `dragstart`
  and handle `dragover`/`drop` only while the pointer is over the workspace area. The same drop
  logic adds the tab or splits the target pane.
- **New session**: the picker's first item calls `sessions.create` with the workspace that owns the
  pane's shown session and the workspace's reusable blank session, then opens the result.
- **Tab lock**: `LayoutState.locked` (persisted; old blobs read as `[]`). A locked tab shows 🔒
  instead of ×, `closeTab` refuses it, and the pointer drag ignores it.
- **Host menu**: when `ctx.get('contextMenus')` is available, a `session` contribution adds
  "Open in Workbench pane" and "Lock/Unlock tab". Actions dispatch `dsh-workbench:open-session` /
  `dsh-workbench:toggle-lock`; the mounted workspace listens. Tab right-click opens the same host
  menu; without the service it toggles the lock directly. Never use `ctx.inject` for optional
  services here: an unavailable service leaves the plugin entry in `loading`.
- **New session workspace detection** uses the `workspaces` service (`snapshot.items[].sessionIds`)
  and is optional; without it the host picks the workspace.

## Quality pass (0.3.1)

- Linters: `npm run lint` (ESLint flat config copied from ttgamer: typescript-eslint
  recommended, react-hooks, jsx-a11y, simple-import-sort, Prettier last), `npm run format:check`,
  `npm run deadcode` (Knip). `npm run verify` runs lint, typecheck, tests, build and Knip.
- Host boundary: `src/client/host.ts` declares the minimal typed faces. Host state is consumed
  through `useSyncExternalStore` in `src/client/hooks.ts`; pure layout transitions live in
  `src/client/layout/actions.ts`, so drag/drop/open/close are unit-testable without React.
- `tests/workspace-drag.test.tsx` mounts the real workspace in jsdom with a fake host, mocked
  geometry and `elementFromPoint`; it covers center/edge tab drags, sidebar drag, lock persistence,
  close and stale-session pruning.
- Pitfall: a method extracted from the sessions service (`const retain = sessions.retain`) loses
  `this`; call it with `retain.call(sessions, ...)`. Covered by `tests/retain.test.ts`.
- Pitfall: browser-relay `eval` may run in an isolated world. Do not diagnose the plugin with
  `window.__…` globals written by the app; expose temporary evidence as DOM dataset attributes.

## External review fixes (0.3.2)

- Session picker renders through a `react-dom` portal with viewport placement, initial focus,
  Escape/outside dismissal and focus return; the tab strip no longer clips it.
- Drop admission is net-aware: moving an open tab never counts as a new tab, while external
  sessions/tabs respect the 6-pane/12-tab limits; previews use the same admission check.
- Readiness is explicit (`phase === 'ready'`); seeding and pruning wait for it, deferred work is
  cancellable. The layout blob is decoded recursively (shape/keys/weights/depth/limits) before use.
- Revealing a session expands its collapsed pane, clears an incompatible maximize and selects the
  holder in narrow mode, even when the tab was already shown.
- Tab gestures track pointer identity, separate commit from cancel/blur; sidebar drops recompute
  the target, clear hover on departure and leave unrelated drops to the host.
- Tab keys only handle Enter/Space on the tab itself; close/lock buttons keep native keyboard
  behaviour. Tabs support arrows/Home/End; dividers are focusable separators resized with arrows.
- Pane error boundaries are remounted per shown session; panes are memoized; divider previews are
  animation-frame coalesced and tab drags no longer rerender per pointer move.
- Retention is keyed per service identity and swallows `handle.ready` rejections.

## Feedback iteration (0.3.3)

- Host sidebar opens arrive through `ctx.uiWorkspace.selection` (service is injected, so its provider
  is active before apply). The workspace follows the selected id: reveal an open tab (expand/select)
  or add it to the active pane, waiting for a seeded layout.
- Restore/maximize use inline SVG glyphs (inward/outward diagonal arrows), not text arrows.
- Tabs and dividers expose `aria-keyshortcuts`; Alt+Left/Right switches tabs when focus is not in a
  text field.

### 0.3.4 readiness correction

`snapshotReady` now requires a non-empty `ids` even when `phase === 'ready'`: a transient empty
ready snapshot at startup is indistinguishable from a genuinely empty profile, and treating it as
authoritative pruned every restored tab. Pruning also skips empty id sets, and seeding is retried
whenever `root === null` with a ready non-empty catalogue (no permanent "already seeded" latch).

### 0.3.5 second feedback

- No auto-seed: an empty layout stays empty. Host selection opens only after a sidebar pointer/key
  gesture (initial/startup selection is ignored); the selection revision makes re-clicks work.
- The whole `.wb-tabs` bar is a strip target, so dropping right of the last tab always appends.
  Body hits use `edgeAt`: an edge splits, the centre is a no-op for tab drags (sidebar drags still
  add at the centre).
- Picker portal wrapper uses a maximal `z-index`; open markers were removed as unclear.
- Clicking a tab/divider focuses it before pointer handling, so arrow keys work; Alt+Left/Right
  switches tabs globally unless a text field is focused.

### 0.3.6 keyboard focus (historical; superseded by stage A)

Switching tabs via keyboard previously let the host composer steal focus. `focusTabSoon` re-focuses
the target tab after microtask/60/180 ms, which survives the host's autofocus. The bar no longer
carries keyboard/split hints; only the title and pane count remain.

### 0.3.7 keyboard pass

- Plain arrows wrap around the tab strip; Home/End jump to the first/last tab.
- Enter/Space activation was removed: arrow navigation already activates (ARIA automatic activation), so
  those keys had no observable effect and only caused confusion.
- Alt+Arrow events that bubble from a focused tab are ignored by the tab handler (modifier guard), so
  exactly one tab moves per press. See the stage A focus contract below.

### Stage B — horizontal layout controls

The toolbar arranges already open tabs into 1, 2, 4 or 6 panes in reading order,
round-robin. It keeps the focused session visible and disables unavailable sizes.
The last 20 geometry changes can be undone from the toolbar or with Ctrl/Cmd+Z
when workspace controls have focus. Editors retain native undo. History clears when
membership changes or on reload. Only the resulting layout uses the existing v1 key.
Root `useSessionStatus` provides waiting, running and unread completion indications.
Without that hook, controls still work and the activity lists are absent.

### Stage A — focus and lifecycle

The host's `openSession` retains even the current id. Read its selection before navigating.
Committed focus changes (including close, drop and shortcuts) synchronize with the host;
mounting a restored layout does not navigate. A sidebar gesture consumes one selection
notification; session rows must match its id. Keyboard navigation corrects composer autofocus
only in that pane, cancelling on another key, pointer, unrelated focus, blur or unmount.
The right dock reads `isExpanded()` on render, session changes and explicit toggles;
`mounted` does not report every external change to the same session's dock.

The first authoritative membership list reconciles restored keys. Later lists are compared
only with the previous authoritative list. Empty, pending and error snapshots cannot prune.
The 500 ms retention grace still bridges group moves. Hidden panes stay mounted.

- The bar shows only the title and pane count (split and keyboard hints removed).

### 0.3.8 divider collapse

A divider drag stores the unclamped start-child size (`DragState.raw`). On release,
`collapseByDrag` folds the group when the drag ends more than `COLLAPSE_AFTER` (80 px) past its
minimum; otherwise weights are committed. Only group children fold — a nested split stays clamped.
Folded groups render the 28 px strip and the adjacent divider disappears. `Enter` on a focused
divider folds the smaller group side via `collapsePrimary`; pointer cancel discards the preview
without committing.

### 0.3.9 toolbar + view-row blocker

Split/collapse/lock were folded into the tab-row `⋯` menu; maximize stays direct.

The approved "augment the host session header" plan hit a hard host boundary: `renderSlot` only
renders slots declared by **this entry's children**, and `conversation.session.header` /
`.corner` are already declared by the host's `conversation.header` entry
(`slot "conversation.session.header" is already declared ...`). The factory-local `views` override
does not receive the view roster or the view store (`renderFactorySlot` props: no
`useConversationViews`/`useStore`/`selectView`), so it cannot switch host views. A custom per-pane
view bar would therefore require replacing the global header or reaching private conversation
stores — both rejected as brittle across 0.2.2 → 0.2.3 (which also moves entry paths and adds
required factory props). The right dock is **not** blocked: it is the host's own right sidebar, and the tab-row toggle uses
the public `ctx.sidebarRight` service (`toggleExpanded`/`isExpanded`). Pane focus and tab activation
sync `uiWorkspace.openSession`, so the dock's per-session surface follows the focused pane. The
0.2.3-alpha.4 sidebar-right contract has the same methods, so this adapter is one small,
version-stable surface; no private store or DOM hacks.

The per-pane view row (`Chat / Trajectory / Context / …`) uses an **isolated private adapter** in
`src/client/viewAdapter.ts` because the host exposes the roster only inside its session-header slot:

- roster: `slots.entries('conversation.view').options.{id,label}`;
- active view and selection: the per-session conversation store in the slot registry's private
  `_stores` axis, keyed by session id (`getSnapshot().view`, `actions.setView`).

Every access is guarded; if the registry shape, store shape, labels or actions are not recognised
the adapter returns null / empty tabs and the view row simply does not render. The store materializes
after the content mounts, so the bar defaults to Chat and syncs a persisted view after 250 ms;
failed selections are ignored. This is the only private host surface in the plugin: replace this
module (and the `viewAdapter` prop) when upgrading; the rest of the plugin does not depend on it.
0.2.3 cannot be assumed for this axis — verify before enabling it on a newer host.

### 0.4.1 narrow focus

`focusGroup` (pane pointerdown) now records the narrow target and syncs the host selection; narrow
mode resolves `focusId` before the last explicit narrow id. Chips call the same focus path. This
prevents the "open the right dock → everything folds to the left pane → dock closes" jump: the pane
that had focus is the one kept visible.

### 0.4.2 narrow / phone tabs

In narrow mode tab drag is disabled (`allowTabDrag={!narrow}`), tabs use `flex:1 1 auto` with a
80 px content minimum and ellipsized labels, and the strip accepts wheel scrolling. That keeps two
long session titles visible on a 320 px phone and prevents a drag gesture from stealing the pan.
Under 600 px the bar reserves 54 px for the host sidebar toggle and hides the pane-count hint; the
dock button stays in the tab row and the host right sidebar opens as its own full-screen overlay.

### 0.5.1 host session-creation gestures

`navigation.ts:useHostSelection` recognizes explicit host session-selection gestures in addition
to `[data-row-key]` rows: the sidebar brand shortcut (a button containing its documented
`sidebar.brand.mark` / `sidebar.brand.name` slot anchors), the sidebar New-session action button
(inside the documented `sidebar.session.action` slot anchor), the desktop shell-leading New
session control, and confirmations inside a host `role="dialog"` (the Add-workspace directory flow).
Workbench-controlled buttons, portaled `.wb-menu` menus, the sidebar toggle and copy-version
buttons are excluded. A gesture opens the selected session with `openSessionTab` in the active
pane only; a selection notification without a gesture (startup echo) is ignored. No generated CSS
classes, localized strings or timers are used, and keyboard activation keeps its intent through
the asynchronous host selection.

### 0.5.0 pane home and view utilities

- `conversation.tsx:SessionPaneContent` is registered into the main entry's declared
  `session-maybe` child `dsh-workbench.pane`. Rendered inside each pane's `SessionProvider`, it
  reads that session's own `useSession` / `useConversation` / `useSessions` standard hooks and
  computes `phase` / `hero` with the host formula (`settling` while a possibly non-blank session
  loads, `hero` for a blank summary, `active` after activity). It then renders
  `conversation.content` with `variant: 'embedded'`, the computed phase/hero and
  `onWorkspaceSelected`, so the native centered hero, workspace row, input dock and composer dock
  are shared by all inspected hosts (`0.2.2-rc.5`, `0.3.0-rc.4`). Missing hooks fall back to the
  docked active composer.
- Pane-local workspace picks: on 0.3 hosts `onWorkspaceSelected` resolves the blank with
  `uiWorkspace.connectWorkspace`, adopts the draft and replaces the picking pane's shown session
  (`replaceShownSession`), never the global `openWorkspace`. On 0.2.2 the native picker still calls
  global `openWorkspace`; the pane arms an intent when the native hero workspace chip is
  activated, ignores the focus-sync selection echo, and applies the resulting blank session only
  to that pane. A pick whose blank session is already shown in another pane is blocked before the
  host can move the draft into it (menu row order maps to `workspaces.list` when unfiltered).
  Repeated picks of the same workspace are no-ops; other panes keep tabs, shown session and draft.
- View row: main entry declares root list child `dsh-workbench.view.utilities`. Each pane's
  `.wb-view-row` contains the optional private-adapter `ViewBar` and, when consumers exist
  (`slots.entries(name).length > 0` via `useSlotOccupied`), the slot rendered with
  `{ paneId: shownSessionId, row: rows[shownSessionId] }`. Without ViewBar tabs or consumers the
  row is not rendered, and utilities render even when the private adapter is unavailable.
