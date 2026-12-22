# Workbench release checklist

1. Match the package and lock versions. Run the [build](../README.md#build-from-source).
   Inspect `tar -tzf alamion-dsh-workbench-0.5.2.tgz`. Expect only manifest, license,
   README, Cordis patch and two JS entries.
2. Set `export DSH_HOME="$(mktemp -d)"` in a new shell. Follow the README install steps.
   Check `dsh --profile web --dump-config` for `alamion-workbench` and start `dsh web`.
   Open two sessions, split, move a tab and reload. Check standalone first, then with Workflow.
3. After approval, publish the reviewed commit as `v0.5.2` with the `.tgz` release asset
   and add the GitHub topic `dsh-plugin`. Verify the downloaded archive against the local
   SHA-256. `private: true` prevents npm publication; GitHub Releases need no npm account.
4. Once the public repository is a day old, follow the
   [catalog guidelines](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/blob/main/contributing.md).
   Submit only `data/plugins/Alamion__dsh-workbench.yml` in a separate PR:

```yaml
url: https://github.com/Alamion/dsh-workbench
name: Alamion/dsh-workbench
category: ui
icon: https://raw.githubusercontent.com/Alamion/dsh-workbench/main/assets/icon-180.png
description:
    en: Work in multiple DeepSeek Harness conversations with tabs, split panes and saved layouts.
    zh: 使用标签页、分屏和保存的布局同时处理多个 DeepSeek Harness 会话。
tarball: https://github.com/Alamion/dsh-workbench/releases/download/v0.5.2/alamion-dsh-workbench-0.5.2.tgz
```

Keep the asset URL current on upgrades. A catalog entry does not guarantee inclusion
in every storefront. Check the actual install source before recommending Discover.
