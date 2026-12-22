# Feature Specification: Pane Home and View Utilities (0.5.0 candidate)

**Feature directory**: `specs/001-pane-home/`
**Status**: Implemented candidate (isolated verification tracked in tasks.md)

## Problem

Workbench panes render the embedded DSH conversation with a fixed `phase: 'active'`
and `hero: false`. A blank session therefore never shows the native centered hero
with its composer and dock insertions. Picking a workspace in an embedded hero must
stay local to the pane that owns the picker, keep the draft, and must not modify
another pane's chat. Consumers also need a stable, optional place beside the view
switcher.

## User Scenarios

1. **Blank pane home** — A pane showing a blank session shows the native centered
   hero (headline, native workspace row, composer input and `conversation.input.dock`
   insertions). After the first message is sent, the composer moves to the bottom of
   the same mounted conversation without a reload and without losing layout state.
2. **Independent panes** — Two panes resolve hero/active/settling phase from their
   own session; one pane's blank hero does not affect another pane's transcript or
   composer.
3. **Restore without flashes** — Restoring a saved layout keeps the composer hidden
   while an active session is still loading (`settling`); a session whose summary is
   already known blank may show its hero immediately. No active/hero flash for a
   non-blank session.
4. **Drafts survive** — Opening/reloading a pane restores the session draft; picking
   another workspace in a pane moves that pane's draft to the chosen workspace's
   blank session. Picking the same workspace again changes nothing.
5. **Workspace pick isolation** — Selecting a workspace in pane A shows that
   workspace's blank session in pane A only. Other panes keep their tabs, shown
   session, and drafts. If the target blank session is already visible in another
   pane, that other pane's selection and draft are not changed.
6. **No duplicate workspace row** — Embedded hero relies on the host's native
   workspace row/picker; Workbench does not render a second workspace selector.
7. **View utilities slot** — Workbench declares optional root list slot
   `dsh-workbench.view.utilities`. Each pane renders it inside `.wb-view-row`
   next to `ViewBar` with owner props `{ paneId, row }`, where `paneId` is the shown
   session id (not the group id) and `row` is `rows[paneId]`. With no consumers, no
   row space is reserved. Works without the private view adapter too.
8. **Host compatibility** — Candidate works with DSH `0.2.2-rc.5` and `0.3.0-rc.4`,
   using public slots/services and the existing isolated view adapter only for the
   existing view switcher.

## Requirements

- FR-1: Pane conversation props must include `variant: 'embedded'`, computed
  `phase` (`settling` | `hero` | `active`) and `hero`, using per-session host state
  of the pane's shown session.
- FR-2: Keep the conversation factory occurrence mounted across hero → active so
  draft persistence and composer state are not remounted.
- FR-3: On DSH 0.3.0 pass `onWorkspaceSelected` that calls
  `uiWorkspace.connectWorkspace`, adopts the draft and replaces the pane's shown
  session; never call global `uiWorkspace.openWorkspace` for pane-local picks.
- FR-4: On DSH 0.2.2-rc.5 handle the host's selection change caused by the native
  embedded workspace pick by applying it to the pane that opened the picker, with
  guards for repeated picks and sessions already visible elsewhere.
- FR-5: Do not add a second workspace selection row.
- FR-6: Declare `dsh-workbench.view.utilities` as a `list` slot with `root` scope
  in the main entry children; pass owner props `{ paneId, row }`; render inside
  `.wb-view-row` next to `ViewBar`; hide the row entirely without ViewBar tabs or
  slot consumers.
- FR-7: Package version is `0.5.0` (package, lock, README/release notes); no
  private-project names in new artifacts; no host patches and no committed build
  output.
- FR-8: Existing layout limits, persistence key, drag/resize/collapse/narrow
  behavior and public navigation events remain unchanged.

## 0.5.1 follow-up: host session-creation gestures

- FR-9: In DSH 0.3.0-rc.4 standalone, explicit clicks/keyboard activation of the sidebar brand
  button, the sidebar top New Session button, and the confirmation of the Add-workspace
  directory dialog must open/reveal the created or selected blank in the active Workbench pane
  (including from the empty "no sessions" layout), even though they do not click a
  `[data-row-key]` treeitem row.
- FR-10: Gesture recognition uses stable slot/ARIA/DOM seams only — no generated CSS-module
  classes, no localized strings, no timers. It excludes Workbench controls/portals and
  non-session controls (sidebar toggle, copy-version).
- FR-11: Startup selection echoes without an explicit gesture stay ignored; explicit gestures
  open only in the active pane and preserve other panes, their drafts and layout.

## Non-goals

- Publishing, tagging, committing, or modifying host packages.
- Reworking the host's global sidebar/menu behavior.
- Replacing the view adapter or host workspace picker.
