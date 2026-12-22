# Tasks: Pane Home and View Utilities

- [x] T001 Discover host `conversation.content`, hero phase formula, workspace
      selection, slot registry APIs in `0.2.2-rc.5` and `0.3.0-rc.4` (read-only
      host modules).
- [x] T002 Capture spec/plan/analyze artifacts in `specs/001-pane-home/`.
- [x] T003 Add pure pane phase helper and replace-shown-session layout action with
      tests.
- [x] T004 Add session-scoped pane content bridge computing hero/settling/active
      and rendering native embedded `conversation.content` with `hero` and
      `onWorkspaceSelected` and fallback.
- [x] T005 Implement pane-local workspace pick (0.3.0 handler + 0.2.2-rc.5
      selection fallback), repeated-pick no-op, draft adoption, no foreign pane changes.
- [x] T006 Declare `dsh-workbench.view.utilities` root list slot, occupancy hook,
      `.wb-view-row` rendering next to ViewBar with `{ paneId: shownId, row }`, no space
      without consumers.
- [x] T007 Bump package/lock/README/RELEASE to 0.5.0 candidate; ensure no private
      project mentions in new artifacts; update local skill at completion.
- [x] T008 Add/extend unit + jsdom tests (phase, workspace pick, slot props,
      occupancy, install children).
- [x] T009 Run `npm run verify` and fix findings (124 tests, lint, format, tsc,
      build, knip).
- [x] T010 `npm pack` into `tmp/` (`tmp/alamion-dsh-workbench-0.5.0.tgz`), verify
      six expected entries.
- [x] T011 Isolated real UI checks on both host versions (hero, send→bottom,
      restore flash, draft, workspace pick/repeat, collision block, view utilities
      consumer/no consumer) with fresh ports; evidence `tmp/evidence-0.5.0/`.
- [x] T012 (0.5.1) Extend `useHostSelection` gesture matching for brand, sidebar New
      Session, shell-leading New session and host dialog confirmations via stable slot/ARIA
      seams; exclude Workbench portals/controls; remove keyup intent cancellation.
- [x] T013 (0.5.1) Add jsdom tests for startup echo, brand, top New Session pane isolation,
      Add dialog confirmation, keyboard activation, unrelated/cancelled gestures.
- [x] T014 (0.5.1) Bump package/lock/docs/README/RELEASE and update local skill; run
      `npm run verify`.
- [x] T015 (0.5.1) Pack `tmp/alamion-dsh-workbench-0.5.1.tgz` and run isolated browser
      verification on DSH 0.3.0-rc.4 standalone (brand, top New Session, Add workspace,
      treeitem row, startup/reload, pane independence); evidence `tmp/evidence-0.5.1/`.
      Also smoke-checked brand/top New Session on DSH 0.2.2-rc.5 without errors.
- [x] T016 Message Edit 1.8.1 calls `uiWorkspace.openSession`
      after editing or selecting a version, but `src/client/navigation.ts` ignores
      pane buttons. Reuse `useHostSelection` → `openSessionTab` for these explicit
      gestures only. Test version changes without following startup echoes or copies.
      0.5.2: `npm run verify` 130 tests. Chromium on an isolated host
      with only the browser's Workbench module replaced: edit, both ring arrows
      and graph return passed, wide/light and narrow/dark inspected.
