<img src="assets/icon-180.png" width="72" height="72" align="right" alt="Workbench">

# Workbench for DeepSeek Harness

[![Verify](https://github.com/Alamion/dsh-workbench/actions/workflows/verify.yml/badge.svg)](https://github.com/Alamion/dsh-workbench/actions/workflows/verify.yml)

Keep a long-running conversation visible while working in another. Workbench turns the
main DSH web conversation area into a workspace with **up to six panes and twelve tabs**.
Each pane uses the native conversation, composer and tools. English, Russian and Chinese
follow the host locale.

![API design and keyboard navigation side by side in two Workbench panes](assets/split.png)

<details>
<summary>Four-pane layout · dark theme</summary>

![Four independent conversations about the Atlas demo app](assets/four.png)

</details>

## Install

Tested with **DSH 0.2.2-rc.5** and **DSH 0.3.0-rc.4**. Download
`alamion-dsh-workbench-0.5.1.tgz` from
[Releases](https://github.com/Alamion/dsh-workbench/releases) or build it below.
From the directory containing the archive:

```sh
dsh plugin --profile web add "$PWD/alamion-dsh-workbench-0.5.1.tgz"
```

Restart DSH Web with the same profile and reload the browser. Choose a conversation
in the sidebar to populate an empty pane. Avoid running two plugins that replace the main
conversation panel. If upgrading a local development link, remove that link first.
The unscoped npm package `dsh-workbench` is a different project.

To uninstall, run `dsh plugin --profile web remove @alamion/dsh-workbench` and restart.
Conversations belong to DSH. Workbench stores layout and session references in browser
local storage (`dsh-workbench:layout:v1`), separately for each origin.

## Work with panes

- Open at least one tab per desired pane to enable the 1, 2, 4 or 6 pane presets.
  You can also split right/down from the tab menu. Drag the divider
  to resize. Fold a pane by dragging past its minimum; click the strip to restore it.
- Drag a sidebar session into a pane, or use **Open in Workbench pane**. Drop a tab on a
  tab strip to reorder it or on a pane edge to split. Lock tabs from the menu.
- Press **Ctrl/Cmd+Z** outside an editor to undo a layout change (20 steps in memory).
  Use the arrow keys, Home and End on a focused tab, or Alt+Left/Right outside text fields.
- Jump to running sessions and sessions waiting for input from the toolbar. On narrow
  screens the focused pane stays visible and the tab strip scrolls.
- Each pane shows the native centered hero for a blank session: workspace row,
  composer input and input dock insertions. After the first message the composer docks at
  the bottom of the same pane. Drafts stay with their session, and a workspace pick in one
  pane only changes that pane.
- The optional [Workflow board](https://github.com/Alamion/dsh-workflow) can reveal
  a session in its existing pane. Close a tab first if all twelve slots are occupied.
- Plugins can contribute controls beside the per-pane view switcher through the optional
  root list slot `dsh-workbench.view.utilities`. It receives `{ paneId, row }`, where
  `paneId` is the shown session id. Without consumers the slot takes no space.

The per-pane view switcher depends on DSH internals and may disappear on other versions.
See [architecture](docs/ARCHITECTURE.md) for the adapter and layout model.

## Build from source

Use Node.js 22.23 or later in the 22.x line and npm. The Git checkout contains source,
not the browser bundle. Install the resulting archive rather than the Git URL.

```sh
npm ci
npm run verify
npm pack
```

Verification runs lint, formatting, type checks, Vitest, the bundle build and Knip.
The [CI workflow](.github/workflows/verify.yml) also checks the packed DSH entries.

## Credits

The layout engine and its tests were ported from `ttgamer` (MIT, © Alamion).
The pane interactions were inspired by [dsh-multipane](https://github.com/weiaisuyan/dsh-split-view).
Workbench is an independent plugin distributed under the [MIT license](LICENSE).
