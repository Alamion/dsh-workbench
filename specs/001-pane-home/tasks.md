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
