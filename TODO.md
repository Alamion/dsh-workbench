# TODO

## Host entry gestures (0.5.1 candidate)

- [x] `useHostSelection` follows explicit brand, sidebar New Session, shell-leading New
      session and host-dialog (Add workspace) gestures via stable slot/ARIA seams; startup echo
      without a gesture stays ignored; new blanks open in the active pane only
- [x] unit/jsdom coverage: startup echo, brand, top New Session in two panes, Add dialog,
      keyboard activation, unrelated buttons and cancelled pointer gestures

## Pane home and view utilities (0.5.0 candidate)

- [x] embedded panes render the native centered blank hero (workspace row, input, dock) per
      session phase and dock the composer at the bottom after sending without remount
- [x] restore uses the host settling rule; drafts survive reload and workspace adoption
- [x] workspace pick is pane-local; repeated picks are no-ops and another pane's chat/draft is
      never changed (including a blank already visible in another pane)
- [x] optional root list slot `dsh-workbench.view.utilities` inside `.wb-view-row` next to
      `ViewBar`, props `{ paneId: shownId, row: rows[shownId] }`, hidden without consumers
- [x] candidate verified against isolated DSH 0.2.2-rc.5 and 0.3.0-rc.4 profiles

## Release preparation

Keep the existing npm verify pipeline and tsup wrapper. Check the packed host,
client loader id and Cordis row together; the unscoped npm name belongs to another
project. Preserve existing layout keys and navigation events. Ship a prebuilt
GitHub Release asset so profile installation needs no build scripts.

Local candidate 0.4.2: clean npm ci, verify (111 tests), packed-entry checks,
isolated DSH 0.2.2-rc.5 with and without Workflow, two panes restored after reload.
Public preview: reuse the existing DSH preset toolbar and native conversations for
README screenshots. Keep the split-pane artwork in assets, outside the package.
First public build passed GitHub Actions, including the packed loader check.
Next: manual testing of the preview archive. Catalog submission deferred.

## C5 — optional navigation from other panels

DSH unmounts `Workspace` when another main panel is shown. Extend the existing
`dsh-workbench:open-session` intent at `install.tsx` lifetime, reuse `loadLayout`,
tab limits and `openSessionTab` during layout initialization. No Workflow import or startup selection echo.
Verified in isolated DSH: existing tab, two-pane focus, capacity veto and reopen at limit;
110 tests passed. Isolated browser evidence retained in scratch.

## Stage B — prototype review

Compare horizontal presets, compact menu and vertical rail on the same layout. Use the actual
`src/client/workspace.tsx`, `pane.tsx`, `divider.tsx`, `styles.ts`, locale dictionaries, actions
and geometry in an isolated browser preview. No presets, attention selector or undo owner exists
in the shipped UI. Prototype-only controls and a fixture host live in `prototype/`; inject the
toolbar and status markers in memory at preview build time, outside the shipping entry.
Review before changing production: 2×2 → 3×2 → undo, find a hidden waiting tab, compare focus.
Preview ready for selection. Chrome: eight tabs retained, hidden waiting chat revealed, reload,
Ctrl+Z and toolbar undo checked. 54 combinations (A/B/C × ru/en/zh × light/dark × 1440/420/320);
evidence in isolated scratch. Approved: horizontal A, omit the visible title.
Reuse `workspace.tsx` bar, `pane.tsx` tabs, DSH `useSessionStatus`, `openSessionTab` and
the existing geometry/store. Add preset transitions and bounded layout undo, preserving
membership and locks. Isolated rc.5 without Workflow: six sessions, grid undo, reload, running
list, Escape, completion, ru/en/zh × 1440/420/320 × light/dark. Evidence: isolated scratch
`tmp/stage-b/live.jpg`, `tmp/stage-b/active.jpg`. Waiting priority/reveal checked in jsdom;
live pending interaction remains to exercise. Integrated toolbar accepted by the maintainer.

## Stage A — stability baseline

Kept the `conversation` slot, `layout/actions.ts`, `layout/store.ts` and retention grace.
Extracted pane UI, conversation rendering, navigation and divider handling from
`src/client/workspace.tsx`. Pruning reuses the catalogue snapshot from `src/client/hooks.ts`.
`npm run verify`: 109 tests. Isolated rc.5 / Chrome: sidebar, arrows, input focus, edge split,
resize, maximize, reload, dock, narrow focus, portal and Escape in ru/en/zh × 1440/420 × light/dark.
Evidence retained in isolated scratch. Review point before phase B: same gestures,
fewer host calls; compare browser task time and post-GC heap, not total system RAM.

## Layout admission review

`src/client/layout/actions.ts` now guards sidebar edge splits for both `src/client/drag.ts`
and the final transition. `tests/actions.test.ts` covers rejection and a permitted move through
the storage decoder. Live rc.5: dragged a 13th session to an edge; all 12 original tabs and a lock
survived reload.

## Stage 0 — engine extraction ✅ 2026-12-10

- [x] copy `layoutTree/layout/dropTargets` from `ttgamer` (`src/client/layout/{tree,geometry,dropTargets}.ts`)
- [x] drop `@site/*` aliases, keep pure TS modules (`keys.ts`, `random.ts`, `window.ts` replace the domain imports)
- [x] port unit suites: `tests/{layout-tree,geometry,drop-targets}.test.ts` — 30 tests
- [x] `npm run typecheck` (tsc --noEmit) and `npm run test` (vitest) green

Not ported at stage 0: `paneStore`, `useTabDrag`, `Pane*` components and `types.ts` storage schema —
these depend on React and the documents domain; they come with the pane UI in stage 1.

## Stage 1 — MVP (PoC shipped 2026-12-10, commit `5fecadb`)

- [x] versioned `localStorage` schema (`dsh-workbench:layout:v1`, `src/client/layout/store.ts`)
- [x] `main` slot takeover (`key: conversation`, `priority: -1`, session-maybe child)
- [x] real conversations per pane (`retain` + `facets.conversation` + `SessionProvider` + `conversation.content`)
- [x] `s:<id>` tab keys, open/close/switch tabs, `+` session picker
- [x] splits via buttons: `right` / `bottom`; row + column render in one tree
- [x] persistence + restore; seed from titled host-listed sessions
- [ ] resize gutters, maximize/collapse
- [ ] drag tabs between panes, drag a session row from the sidebar
- [ ] host-side storage unit (browser `localStorage` for now)

## Stage 2 — DSH polish (done 2026-12-11)

- [x] resize gutters (drag, double-click equalize) on engine rects
- [x] maximize / collapse per pane, persisted
- [x] narrow widths: one pane + numbered switcher chips below 768px
- [x] focus dimming of non-focused panes
- [x] `ru` / `en` / `zh` through the host locale service (live switch verified)
- [x] limits: 6 groups / 12 sessions; split/add disabled at the limit
- [x] host panels interplay: settings dialog over the workspace, return keeps panes
- [ ] per-pane view switcher (chat/trajectory/context/…) — optional, host registry (stage 3)
- [ ] tab drag between panes / session drag from sidebar (stage 3)

## Stage 3 — micro-features from multipane (done 2026-12-11)

- [x] tab drag between panes: drop in the middle adds a tab, edges split (row/column)
- [x] drag a session row from the host sidebar into a pane (center add, edge split)
- [x] "+" → New session: reuses the blank session of the pane's workspace, else creates one
- [x] tab lock (host context-menu item + lock glyph, persisted across reload, close refused)
- [x] "Open in Workbench pane" in the host session context menu (sidebar and tabs)
- [ ] floating tabs (optional, deferred)

## Stage 4 — session board (workflow)

- [ ] board view: sessions by status, filters, "waiting for you"
- [ ] board as a workspace tab / pane

## Stage 5 — release

- [x] Playwright e2e on an isolated `DSH_HOME`
- [ ] compatibility matrix 0.2.2-rc.5 / 0.2.3-alpha
- [x] packaging, `dsh plugin add` smoke test, README with attribution

## Quality pass (2026-12-11)

- [x] ttgamer-style ESLint (recommended rules, hooks, a11y, import sort) + Prettier
- [x] `knip` dead-code audit: removed tool-key scaffolding, unused reconcile path and store helpers
- [x] typed host boundary (`src/client/host.ts`), store hooks on `useSyncExternalStore`
      (`src/client/hooks.ts`), pure layout actions (`src/client/layout/actions.ts`)
- [x] tests: 61 total; jsdom drag (center + edge), sidebar drag, lock persist/close, tab close,
      stale-session prune, host-menu open, pure add/open/drop/close actions
- [x] retained references keep the service receiver (`this`) — regression test
- [ ] host storage unit instead of localStorage (still open)
- [x] review fixes: portal picker, net-aware drops, readiness gate, decoded persistence, reveal semantics,
      pointer cancellation/ownership, keyboard button isolation, divider/retention isolation, docs correction
- [x] review fixes (2): pane-boundary key, tab arrow/Home/End + divider keyboard, tabpanel associations,
      drag/install/lifecycle extraction, memoized panes, ready-rejection handling, installer fallback test
- [ ] global keyboard shortcuts (split/close/resize commands) and gap-precise tab insertion (still open)

## User feedback fixes (2026-12-11, 0.3.3)

- [x] sidebar chat/project click opens the session as a new tab in the active pane and selects it
      (host `uiWorkspace.selection`, service added to inject)
- [x] tab drag only lands on tab strips with a gap insertion line; pane body/center is a no-op
- [x] distinct restore icon (two inward arrows); maximize has two outward arrows
- [x] discoverability: bar keyboard hint + `aria-keyshortcuts` + resize tooltip
- [ ] plugin settings UI (limits, narrow breakpoint) — not shipped yet; defaults documented

## Restored-layout hotfix (0.3.4)

- [x] an empty `phase: 'ready'` snapshot no longer counts as authoritative (it wiped restored tabs)
- [x] seeding re-runs whenever the layout is empty and a non-empty catalogue is ready (no stale
      `seeded` flag), so a previously wiped `root: null` recovers on reload
- [x] regression tests: empty-ready snapshot keeps restored tabs; empty layout seeds after wipe

## Second feedback round (0.3.5)

- [x] empty layout no longer auto-seeds; only a user click in the host sidebar opens a session
      (user-gesture armed selection; initial selection ignored)
- [x] tab drag: tab-strip drop anywhere right of the last tab appends; body edges create a split;
      body centre is a no-op
- [x] picker portal topmost over code-block banners (`z-index`), open bullets removed
- [x] bar keyboard hint removed; Alt+Left/Right switches tabs outside text fields; tab/divider focus
      fixed so arrows work after a click

## Third feedback round (0.3.6)

- [x] removed the bar split hint; the bar shows only the title and pane count
- [x] keyboard focus keeper: tab arrows and Alt+Left/Right keep focus on the tab (retries after the
      host conversation composer auto-focuses)
- [x] Home/End switch to the first/last tab in the pane; Enter/Space select the focused tab

## Keyboard polish (0.3.7)

- [x] wrap-around plain arrows; Home/End first/last; removed redundant Enter/Space activation
- [x] modifier guard on the tab handler stops Alt+Arrow moving two tabs; focus keeper keeps the tab
      focused instead of the chat input
- [x] bar shows only title and pane count

## Divider collapse (0.3.8)

- [x] dragging a divider more than 80 px past a pane minimum collapses that pane to its 28 px strip
      instead of clamping (`collapseByDrag`, ttgamer parity)
- [x] Enter on a focused divider collapses the smaller/group side (`collapsePrimary`)
- [x] dividers adjacent to a collapsed strip are hidden; click strip restores; cancelled drag does not commit
- [x] tests: start/end collapse, threshold clamp, split-child refusal, Enter primary, jsdom drag & Enter
- [ ] view/menu bar per pane + global right dock — design awaiting user review (see below)

## Pane actions toolbar (0.3.9)

- [x] split right/down, lock/unlock and collapse moved from visible tab-row buttons into `⋯`
- [x] maximize remains direct; disabled split items explain the reason in the tooltip
- [x] right dock toggle in the tab row through `ctx.sidebarRight` (public API; host content intact)
- [x] per-pane view row through an isolated private adapter (Chat/Trajectory/Context/…); hides itself
      when the host store shape is not recognised

## Narrow focus fix (0.4.1)

- [x] pane pointer/tab activation updates the narrow selection; narrow view follows the focused pane
      instead of a stale first/left pane
- [x] pane chips also move focus, so selecting a chip is the same operation
- [x] regression test: two panes at 700 px, focus right → only right pane is visible
- [x] live check: open a right dock / shrink to 700 px keeps the focused right pane visible

## Mobile polish (0.4.2)

- [x] phone header: leave room for the host sidebar toggle, hide the pane-count hint under 600 px
- [x] narrow tab strip: tabs shrink and ellipsize so two long titles both stay visible; horizontal
      wheel/pan scrolls the strip instead of drag-reordering tabs
- [x] regression test: no tab drag starts in narrow mode
- [x] live phone check over Tailscale (320/390 px): both tabs visible/selectable, dock overlay opens
