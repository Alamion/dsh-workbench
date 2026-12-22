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
