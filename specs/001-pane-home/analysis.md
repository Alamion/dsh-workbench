# Analysis: Pane Home and View Utilities

## Consistency checks

- Spec FR-1..FR-8 map to plan sections and tasks T003..T011.
- Existing owners reused: `conversation.tsx`, `pane.tsx`, `workspace.tsx`,
  `navigation.ts`, `layout/actions.ts`, `styles.ts`, `install.tsx`.
- No host package modifications, no new runtime dependency, no committed `lib/`.
- Both host versions provide session `useSession`/`useConversation`/`useSessions`
  standard hooks and `connectWorkspace`; version differences isolated to
  `onWorkspaceSelected` vs native `selectWorkspace` selection fallback.
- `dsh-workbench.view.utilities` is a root list child of `main`; renderSlot owner
  props use shown session id, never group id; row hidden without ViewBar/consumers.
- Risks:
    - `0.2.2-rc.5` native workspace pick calls global `openWorkspace`; fallback
      bridges selection to armed pane. Live verification required.
    - Hidden tabs/duplicate session edge: avoid adopting/mutating another pane's
      session; if target blank already shown elsewhere, leave other pane unchanged.
    - Host renderer `assertNoPropOverlap`: do not pass injected prop names such as
      `selectWorkspace`; only factory input props (`variant`, `phase`, `hero`,
      `onWorkspaceSelected`).
    - `sidebarRight`/narrow/dock regressions: keep PaneContent wrapper layout-neutral
      (display:contents or single wrapper with min-height) and verify geometry tests.

## Post-implementation results

- `npm run verify` passed (eslint, prettier, tsc, 124 vitest tests, tsup build, knip).
- `tmp/alamion-dsh-workbench-0.5.0.tgz` contains only LICENSE, README.md,
  cordis.patch.yml, package.json, lib/index.js and lib/client.js.
- Isolated real-browser runs on DSH 0.2.2-rc.5 and 0.3.0-rc.4 with fresh ports:
  two-pane hero centered, one native workspace row per pane, view row preserved
  (29 px incl. border, no utilities node without consumer), drafts independent,
  workspace pick switches only the picking pane and keeps drafts, repeat pick is
  a no-op, picking a workspace whose blank is shown in another pane is blocked
  with both panes and drafts unchanged, send makes the picking pane active with
  bottom composer while the other stays hero, reload restores active/bottom and
  hero/draft with no hero phase for the active pane. A temporary external consumer
  plugin rendered its utility beside ViewBar with `paneId`/`row` equal to the shown
  session on both hosts; no console/page errors.
- Evidence: `tmp/evidence-0.5.0/rc5/` and `tmp/evidence-0.5.0/dsh030/` (screenshots + JSON).
- Limitation: pixel review through the available vision bridge was blocked by its
  provider region error; real-browser DOM, computed geometry and screenshots were
  retained, and automated checks inspected the rendered states.

## 0.5.1 host entry gestures analysis

- Root cause: `useHostSelection` armed intent only for `[data-row-key]` session/workspace
  rows. The brand shortcut, sidebar New Session button, and Add-workspace dialog confirmation
  call `uiWorkspace.startSession`/`openWorkspace` and change `uiWorkspace.selection` without
  touching a `[data-row-key]` row, so the selection was treated as unhandled/startup echo.
- Fix: classify explicit host controls using stable slot anchors (`sidebar.brand.mark`,
  `sidebar.brand.name`, `sidebar.session.action`, `shell.leading`) and host `role="dialog"`
  buttons outside `.wb-root`/`.wb-menu`; keep row matching; exclude copy-version/sidebar-toggle;
  treat selected sessions as open in the active pane via existing `openSessionTab` (pane
  independence unchanged). Keyboard activation must not be cancelled by `keyup` before async
  host navigation lands.
- Risks checked: no gesture means no intent (startup echo ignored); Workbench menu portals are
  outside root DOM and must be excluded; unrelated buttons/cancelled pointer gestures do not
  open sessions; Add-workspace dialog uses a body portal with `role="dialog"`.
- Verification (0.5.1): `npm run verify` passed (129 tests). Isolated DSH 0.3.0-rc.4
  standalone real-browser checks passed for brand from empty Workbench, top sidebar New
  Session from empty Workbench, treeitem row click, two-pane brand isolation (second pane
  unchanged), Add-workspace dialog confirmation creating/opening the new workspace blank,
  and reload/startup echo with exactly one restored tab. DSH 0.2.2-rc.5 smoke for brand
  and top New Session passed. Evidence `tmp/evidence-0.5.1/`; package
  `tmp/alamion-dsh-workbench-0.5.1.tgz` has the same six expected files. No console/page
  errors; pixel review limitation above remains.
