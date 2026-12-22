---
name: dsh-workbench
description: Work on the dsh-workbench pane workspace plugin (DSH main-area takeover, session tabs, splits, drag, lock, locale, layout persistence). Use when changing the UI, host contract, layout engine or verification flow in this repository.
---

# dsh-workbench

## Entry points

- Stage B design review only: `node prototype/build.mjs`, then
  `python -m http.server 63610 --bind 127.0.0.1 --directory tmp/preview`.
  Use a separate origin from DSH (same layout key). `prototype/preview.jsx` supplies eight
  static sessions, attention lists and 20-step layout undo; `prototype/preview.css` compares
  toolbar/menu/rail. The build substitutes state and badges in memory in workspace/pane.
  Check 2×2 → 3×2 → undo and reveal a waiting tab. No live status or transport in preview.

- `src/client/index.ts` — `apply(ctx)`: locale dictionaries, optional `main` slot takeover.
- `src/client/install.tsx` — slot registration, host services, optional context-menu bridge.
  While another main panel is active, DSH unmounts Workspace. Keep the cancelable
  `dsh-workbench:open-session` listener at install scope. For `{sessionId,reveal:true}`
  veto a new tab at capacity; otherwise match the pending id against native selection
  on remount and clear after commit. `layout/presets.ts:useLayoutHistory` applies
  `openSessionTab` to the restored layout before first render. Ordinary menu events
  stay mount-scoped. Verify split-pane focus, no duplicate, tab limit, native startup.
- `src/client/workspace.tsx` — layout composition, narrow/maximize. Standalone; no Workflow import.
  Owns pane-local workspace picks: `selectWorkspace` (0.3 `onWorkspaceSelected` via
  `connectWorkspace` + draft adoption + `replaceShownSession`) and the 0.2.2
  selection fallback armed by the native hero workspace chip. `interceptWorkspaceMenuPick`
  blocks a pick whose workspace blank is already visible in another pane before the
  host can adopt the draft into it.
- `src/client/conversation.tsx` — `resolvePaneShell`, internal session-scoped
  `SessionPaneContent` registered into declared child `dsh-workbench.pane` (reads
  `useSession`/`useConversation`/`useSessions` per pane and renders embedded
  `conversation.content` with computed `phase`/`hero` and `onWorkspaceSelected`),
  `ViewBar`, `.wb-view-row` utilities slot rendering.
  `VIEW_UTILITIES_SLOT = 'dsh-workbench.view.utilities'` is a declared root list child;
  render it with `{ paneId: shownId, row: rows[shownId] }` only when
  `useSlotOccupied` sees consumers (or ViewBar has tabs); no space without consumers.
- `src/client/toolbar.tsx` — horizontal A without a visible heading; keep localized names and
  tooltips. Read `useSessionStatus` from root props, waiting before running before unread.
  Attention lists cover open tabs only. `src/client/layout/presets.ts` owns equal grids and
  20 in-memory undo steps; membership changes clear history, focus and locks do not add steps.
  The preset button uses the focus guard across panes because multiple editors mount at once.
  Verify 2×2 → 3×2 → Ctrl+Z outside the composer, reload, live running label and Escape.
- `src/client/pane.tsx` — tab strip, portal menus and collapsed strip; `src/client/conversation.tsx`
  owns the memoized conversation, view row, retention and error boundary.
- `src/client/drag.ts` — tab/sidebar gestures; `src/client/divider.tsx` — divider and resize lifecycle.
- `src/client/lifecycle.ts` — persist and prune against the shared catalogue snapshot. Compare only
  the last authoritative ids (initially restored keys); never seed a blank layout or prune on errors.
- `src/client/navigation.ts` — one selection subscription, gesture matching, focus correction and dock.
  rc.5 `openSession` retains even when reselecting: compare the id first. Never refocus with timers;
  correct same-pane editor autofocus after keyboard navigation until a new user gesture takes over.
  `useHostSelection` matches explicit host session gestures: `[data-row-key]` rows, the sidebar
  brand button (contains `[data-slot="sidebar.brand.mark|sidebar.brand.name"]`), the sidebar
  New-session action (`[data-slot="sidebar.session.action"]`), `[data-slot="shell.leading"]`
  New session (excluding `[data-sidebar-opener]`), and buttons inside a host `[role="dialog"]`
  (Add-workspace directory flow). Exclude `.wb-root`, `.wb-menu` portals, copy-version and
  sidebar-toggle controls. Match no generated classes/localized text and use no timers;
  keyboard intent survives async selection (no keyup reset). No gesture means ignored
  startup echo; the selected session opens via `openSessionTab` in the active pane only.
  Message Edit 1.8.1 also requests native selection inside `.wb-pane`: watch
  `.mtx-row` submit/retry, Ctrl/Meta+Enter, `.mtx-ring` and non-dragged graph
  cards (pointer capture on graph). Keep copy/cancel inert. Exercise a real
  edited turn, both arrows and graph navigation; sidebar selection alone is
  insufficient. See `tests/workspace-drag.test.tsx`.
- `src/client/layout/` — `tree.ts` (split tree, rects, lock helpers), `geometry.ts` (fit/move),
  `dropTargets.ts` (`edgeAt`/`bodyTarget`), `limits.ts`, `retain.ts`, `store.ts`.
- `src/client/styles.ts` — the single injected stylesheet (DSH tokens only).
- `src/client/locales.ts` — ru/en/zh dictionaries (keys must stay in parity; test enforces it).
- `src/client/host.ts` — typed minimal host faces; `src/client/hooks.ts` — host stores via
  `useSyncExternalStore`; `src/client/layout/actions.ts` — pure tab/drop/close transitions.
- Docs: `docs/ARCHITECTURE.md`, `TODO.md`, `README.md`.

## Commands

GitHub artwork: `assets/icon.svg` is the source for `assets/icon-180.png`.
Capture `assets/split.png` and `assets/four.png` in DSH Web using demo conversations
only. Verify README paths and the icon URL in `docs/RELEASE.md`. Keep images out of npm files.

Release: `npm ci` uses project `.npmrc`; `npm pack` rebuilds both entries.
Keep `@alamion/dsh-workbench` in package, Cordis name and tsup loader id in sync.
The layout key and browser events remain unscoped. CI verifies the tarball and
uploads it without publishing. See `docs/RELEASE.md` for catalog review.

```bash
npm run verify   # eslint + tsc + vitest + tsup + knip
npm run lint:fix
npm run format
```

## Host contract (verified 0.2.2-rc.5)

- `main` is a keyed root slot; register `key: 'conversation'`, `priority: -1`, plus a
  `session-maybe` child to receive `SessionProvider` / `renderFactorySlot`.
- Entry props do **not** include `sessions`; pass `ctx.sessions` explicitly. Read optional
  services only via `ctx.get('name')` — `ctx.inject` on an absent service leaves the entry in
  `loading` forever. `inject` list: slots, sessions, layout, locale, workspaces.
- `sessions.retain(id, { source, facets: { conversation: true } })` is required for non-focused
  pane transcripts; release with a 500 ms grace window (`layout/retain.ts`) so moving tabs keeps
  history.
- List rows: use `sessions.list.getSnapshot().ids`; `byId` also holds retained fallback rows.
  Do not call `retain` before `phase === 'ready'` or reconcile tabs away while the catalog loads.
- Pane content: `<SessionProvider session={{sessionId, binding}}>{renderSlot('dsh-workbench.pane', owner)}</SessionProvider>`.
  The registered session-scoped `SessionPaneContent` computes `phase` (`settling` |
  `hero` | `active`) and `hero` from that pane's own session hooks using the host
  formula, then calls `renderFactorySlot('conversation.content', {variant:'embedded',
phase, hero, onWorkspaceSelected})`. Never hardcode `hero:false` or use global
  session state for a pane; native hero already includes workspace row/input/dock.
- Host `conversation.content` factory props: 0.3.0-rc.4 accepts caller
  `onWorkspaceSelected(workspaceId, adopt)`; 0.2.2-rc.5 ignores it and uses injected
  `selectWorkspace` (global `openWorkspace`). Passing an injected prop name such as
  `selectWorkspace` trips `assertNoPropOverlap`; only pass factory inputs. Do not add
  a second workspace selector row.
- Verified hosts: 0.2.2-rc.5 and 0.3.0-rc.4. Both expose `connectWorkspace`,
  `entries`/`subscribe` on slots, and session standard hooks. 0.3.0 marks embedded
  content with `data-conversation-variant="embedded"`.
- Optional slot `dsh-workbench.view.utilities` is declared in the main entry
  `children` as `{kind:'list', scope:'root'}`; consumers register with
  `ctx.slots.inject('dsh-workbench.view.utilities', () => ctx.slots.register(...))`.
  Hidden/absent without entries; `Pane` uses `slots.entries/subscribe` occupancy and
  passes `paneId: shownId` (session id, never group id), `row: rows[shownId]`.
- Context menu is optional: contribute on `target: 'session'` via `ctx.get('contextMenus')`;
  talk to the mounted workspace through `window` events (`dsh-workbench:open-session`,
  `dsh-workbench:toggle-lock`).

## Invariants

- Layout is drawn from `rectsOf`; resize/collapse/maximize/narrow all share that geometry.
- Narrow mode follows `focusId` (pane pointer/tab/chip), not a stale first pane; the right dock
  shrinking the area must keep the focused pane visible.
- Narrow tabs never drag: they shrink/ellipsize and the strip scrolls (`touch-action:pan-x`). On
  phones the bar reserves space for the host sidebar toggle and drops the pane-count hint; keep that
  in mind before adding new bar items.
- Divider drag past a pane minimum by 80 px folds that pane to the 28 px strip (groups only; nested
  splits clamp); Enter on a focused divider folds the primary side.
- Hidden panes (maximize/narrow) stay mounted with `display:none` to keep their references.
- Pane hero/active is per-session, never global; `settling` hides the composer while a
  possibly non-blank session loads (summary-blank exempt). Workspace picks are pane-local;
  never call global `openWorkspace` from our own handler and never adopt a draft into a
  session already open in another pane. View utilities take no row space without consumers;
  their `paneId` prop is the shown session id.
- Limits 6 panes / 12 open tabs; split/add disabled at the limit.
  `canApplyDrop` checks new sidebar keys even on edge splits; moving an existing tab at the cap
  remains legal within the pane limit. `tests/actions.test.ts` checks the resulting layout against
  `decodeLayoutState`: a 13th tab would invalidate the entire saved layout on reload.
- Locked tabs show 🔒 instead of ×, refuse close and pointer drag; lock lives in `LayoutState`.
- Locale labels re-render through the locale snapshot subscription; all three dictionaries must
  have the same keys.
- Host state is never copied into `useState` from effects; use `useSyncExternalStore` and pure
  actions. ESLint enforces the hooks rules.
- `renderSlot` cannot render another entry's slots ("not declared by this entry's children") and
  existing slots cannot be re-declared ("already declared"). The factory-local `views` override gets
  no view roster/store. The view row therefore uses `src/client/viewAdapter.ts`: slot entries for the
  roster plus the registry's private `_stores` axis for the per-session conversation store. Every
  access is guarded; adapter null/empty hides the row. This is the only private surface: replace that
  module on a host upgrade and verify 0.2.3 before enabling; never spread the private access into
  other files.
- The host right dock is reachable through the public `ctx.sidebarRight` service (`isExpanded`,
  `toggleExpanded`, `mounted`); sync the host selection with `uiWorkspace.openSession` on pane focus
  so its per-session dock follows the pane. Do not reach into sidebar-right private stores.
  `mounted` reports session changes, not expansion; read `isExpanded` on render and after toggles.
- Use `--dsw-alias-bg-module-platform` with `--dsw-alias-label-primary` for menus and drop previews:
  the old raised-surface token is absent on rc.5 and its dark fallback hid light-theme text.
- Extracted service methods lose `this`: call `retain.call(sessions, ...)` (regression test).

## Verification

- `dsh plugin --profile web add "$PWD/alamion-dsh-workbench-0.5.2.tgz"` into a clean
  profile; verify on **a fresh port each build** — the host concatenates client bundles per origin
  and the browser caches them, so a restart on the same port may run stale code.
- Verify explicit host entry gestures on 0.3.0-rc.4 standalone: brand button, sidebar New
  Session button, and Add-workspace directory dialog confirmation create/select a blank and
  open it in the active pane while other panes stay unchanged; reload/startup selection echo
  opens no stray tab; treeitem row click still works.
- Verify hero/active per pane: blank pane shows centered hero with one native workspace row
  and dock; send moves composer to bottom; reload restores draft; repeated same-workspace
  pick is a no-op; picking a workspace whose blank is shown in another pane leaves both
  panes/drafts unchanged; utilities slot appears only with a consumer and receives the shown
  session id/row. Check both 0.2.2-rc.5 and 0.3.0-rc.4 in isolated `DSH_HOME` profiles.
- Browser-relay `eval` may be an isolated JS world: temporary diagnostics written as
  `window.__x` by the app are invisible there. Use DOM dataset attributes instead.
- Use isolated `DSH_HOME` profiles under a scratch directory (never user profiles); a clean
  profile contains base + web-app + workbench only.
- Check with the browser relay: 3 panes with real transcripts, divider drag, collapse/maximize,
  720 px narrow chips, drag overlay center/edge, lock persistence after reload, host menu entries.
- Review light/dark screenshots directly, including portal hover, Escape focus return, drag labels,
  dock and narrow chips. Keep isolated browser evidence in a scratch directory outside the repo.
