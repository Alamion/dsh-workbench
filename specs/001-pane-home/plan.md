# Implementation Plan: Pane Home and View Utilities

## Discovered host behavior

- Both tested hosts (`0.2.2-rc.5`, `0.3.0-rc.4`) render `conversation.content` with
  native hero chrome, workspace row, `conversation.input.dock` and composer when
  called with `phase: 'hero'`, `hero: true`, `variant: 'embedded'`.
- Host computes shell phase from the session-scoped `useSession`, `useConversation`,
  `useSessions` values:
  `active = conversation.activeTargets.size > 0 || (!session.blank && !session.awaitingFirstTurn) || session.running`;
  `shellPhase = active ? 'active' : session.promptAttempted ? 'engaging' : 'blank'`;
  `settling = shellPhase === 'blank' && session.openState === 'loading' && summaryBlank !== true`;
  `hero = shellPhase === 'blank' && (session.openState === 'open' || summaryBlank === true)`.
- `0.3.0-rc.4` `conversation.content` takes caller `onWorkspaceSelected(workspaceId, adopt)`
  (host passes injected `moveDraft` as `adopt`). `0.2.2-rc.5` uses injected
  `selectWorkspace`, which calls global `uiWorkspace.openWorkspace` + draft move.
- `uiWorkspace.connectWorkspace(workspaceId)` is public in both versions, resolves
  the workspace blank session without changing global selection.
- Slot registries in both versions expose `entries(name)` and `subscribe(name, fn)`;
  a main entry can declare child slots and receives `renderSlot` for them.

## Reuse decision

- Extend existing `src/client/conversation.tsx` (`PaneContent`, `ViewBar`) and
  `src/client/pane.tsx` (per-pane rendering) instead of adding a parallel pane
  renderer.
- Reuse existing `src/client/layout/actions.ts` / `tree.ts` for a pure
  replace-session-in-group transition, preserving limits and persistence.
- Extend `src/client/navigation.ts` for host selection handling used as the
  `0.2.2-rc.5` workspace-pick fallback.
- Reuse `src/client/styles.ts` token styles; add only `.wb-view-row` / utilities
  placement rules and remove `.wb-views` border/height ownership from the row when
  both present.
- Reuse `acquireSession` in `src/client/layout/retain.ts` for temporary retention
  before `adopt` on 0.3.0.
- Tests: extend existing `tests/workspace-drag.test.tsx`, `tests/navigation.test.ts`,
  `tests/actions.test.ts`, `tests/install.test.tsx`; add focused tests for pane
  phase computation and view utilities slot.

## Design

### Session-scoped pane content bridge

Declare `'dsh-workbench.pane': { kind: 'single', scope: 'session-maybe' }` (already
present) and register an internal component into that declared slot. `PaneContent`
renders it through `host.renderSlot('dsh-workbench.pane', ownerProps)` inside
`SessionProvider`. The component receives host-injected `useSession`,
`useConversation`, `useSessions` standard props for that explicit session binding,
computes `phase`/`hero` with the host formula, and calls
`host.renderFactorySlot('conversation.content', { variant: 'embedded', phase, hero,
onWorkspaceSelected })`.

If the standard hooks are absent (older/fake hosts), fall back to
`{ phase: 'active', hero: false }` so the composer still renders.

### Pane-local workspace pick

- 0.3.0 handler (`onWorkspaceSelected`):
    1. Capture `startedId` and the pane's group id; ignore if stale.
    2. `next = await uiWorkspace.connectWorkspace(workspaceId)`.
    3. If `next === startedId` → no-op (repeated same workspace).
    4. If `next` is open in another group (shown elsewhere): do not adopt, do not
       change that group. If the target group itself has `next` as a tab, switch
       within that group.
    5. Temporarily retain `next`, call `adopt(next)`, replace the pane's shown session
       in layout (`replaceShownSession`), release temporary retention after the new
       pane mounts.
- `0.2.2-rc.5` fallback:
    - Pane marks an armed workspace-pick intent (group id + started session id) when
      the native hero workspace chip (`button[aria-haspopup=menu]` sibling of
      `[data-slot="conversation.hero.workspace"]`) is activated.
    - When `uiWorkspace.selection` changes without the sidebar gesture intent, apply
      the new blank session id to the armed pane only if the pane still shows the
      started id and the id differs; ignore repeats and ids already visible in
      another pane. Clear the arm on unrelated interaction/Escape.
- Never render a custom workspace row.

### View row and `dsh-workbench.view.utilities`

- Main registration children add `'dsh-workbench.view.utilities': { kind: 'list',
scope: 'root' }`.
- `installWorkspace` passes a slot-occupancy observable/source (from
  `ctx.slots.entries/subscribe`) down to Workspace/Pane; or Pane receives `slots`
  via host prop. Row renders only when:
    - shown session exists and ViewBar has ≥2 tabs, OR
    - the utilities slot has ≥1 registered entry.
- DOM:
    ```tsx
    <div className="wb-view-row">
      <ViewBar ... />
      {utilitiesOccupied ? renderSlot('dsh-workbench.view.utilities',
         { paneId: shownId, row: rows[shownId] }) : null}
    </div>
    ```
    `paneId` is the shown session id; `row` is the session row object (or undefined
    if not listed). Without ViewBar and without utilities, render nothing.

## 0.5.1 follow-up: host entry gestures

- Reuse one `uiWorkspace.selection` subscription in `navigation.ts:useHostSelection`.
- Extend gesture arms after existing row matching: stable slot anchors
  (`sidebar.brand.mark` / `sidebar.brand.name` inside a button,
  `sidebar.session.action`, `shell.leading`) and buttons inside host `role="dialog"`;
  exclude `.wb-root`, `.wb-menu` portals, copy-version and sidebar-toggle.
- Keep no-gesture notifications ignored; keep `openSessionTab` so new blanks open in the
  active pane only. Remove keyup reset so keyboard-activated async selection survives.
- Tests: unit/jsdom host-entry gestures; isolated DSH 0.3.0-rc.4 standalone browser checks for
  brand, top New Session, treeitem row, two-pane isolation, Add-workspace dialog confirmation,
  and reload/startup echo.

## Verification plan

- `npm run verify`.
- `npm pack --pack-destination tmp` (or approved scratch) and inspect tan contents.
- Isolated DSH homes in a scratch directory outside the repository, fresh ports, both host versions:
  create two panes with blank/active sessions, hero centered with composer + dock,
  send message → composer bottom, reload restore without flashes, draft persistence,
  workspace pick isolation/repeat, optional view utilities consumer/no consumer.
- Do not touch user profiles or running services; stop only own isolated servers.
