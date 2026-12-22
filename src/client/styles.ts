/** Workbench styling, built on the DSH theme tokens so it follows light/dark like native panels. */
const CSS = `
.wb-root{display:flex;flex-direction:column;height:100%;min-height:0;background:var(--dsh-surface-color,transparent);color:var(--dsw-alias-label-primary,#ddd)}
.wb-bar{flex:none;display:flex;align-items:center;gap:8px;height:40px;padding:0 12px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2));font-size:12.5px}
.wb-bar{position:relative;gap:4px;box-sizing:border-box;font-size:12px}
.wb-tools{display:flex;align-items:center;gap:2px}
.wb-presets{border:1px solid var(--dsw-alias-border-l1,#8884);border-radius:8px;padding:2px}
.wb-tool{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:28px;min-width:32px;padding:0 6px;font:inherit;color:inherit;background:transparent;border:none;border-radius:6px;cursor:pointer}
.wb-tool:disabled{opacity:.35;cursor:default}
.wb-tool:enabled:hover{background:color-mix(in srgb,currentColor 8%,transparent)}
.wb-tool:focus-visible,.wb-attention button:focus-visible{outline:2px solid var(--dsw-alias-accent-color,#4a8cf7);outline-offset:-2px}
.wb-tool[aria-pressed=true]{color:var(--dsw-alias-accent-color,#4a8cf7);background:color-mix(in srgb,currentColor 13%,transparent)}
.wb-mark{display:inline-flex;align-items:center;justify-content:center;flex:none;box-sizing:border-box;width:14px;height:14px;font-size:12px;font-weight:600;line-height:1;color:light-dark(#147755,#65cba3)}
.wb-mark[data-status=running]{width:12px;height:12px;margin:1px;border:2px solid var(--dsw-alias-accent-color,#4a8cf7);border-right-color:transparent;border-radius:50%;transform:rotate(-30deg)}
.wb-tool[data-status=waiting],.wb-mark[data-status=waiting]{color:light-dark(#915300,#ffbd61)}
.wb-mark[data-status=waiting]{border:1px solid;border-radius:50%;font-size:10px}
.wb-tool[data-status=waiting]{background:color-mix(in srgb,currentColor 10%,transparent)}
.wb-bar .wb-attention{position:absolute;right:4px;top:100%;display:block;width:min(320px,calc(100% - 8px));max-width:none;min-width:0}
.wb-root[data-narrow] .wb-count-label,.wb-root[data-narrow] .wb-bar-badge{display:none}
.wb-root[data-narrow] .wb-bar{height:auto;min-height:40px;flex-wrap:wrap;padding-block:3px}
.wb-root[data-narrow] .wb-pane-chips{order:1;flex-basis:100%;justify-content:center}
.wb-root[data-narrow] .wb-tool{min-width:26px;padding:0 3px;gap:3px}
.wb-bar-badge{margin-left:2px;padding:1px 6px;border-radius:999px;font-size:10.5px;opacity:.7;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.3))}
.wb-bar-spacer{flex:1}
.wb-pane-chips{display:flex;align-items:center;gap:3px;margin-left:2px}
.wb-chip{min-width:20px;height:20px;padding:0 5px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.3));border-radius:999px;background:transparent;color:inherit;font:inherit;font-size:11px;opacity:.7;cursor:pointer}
.wb-chip:hover{opacity:1;background:rgba(255,255,255,.06)}
.wb-chip[data-active]{opacity:1;border-color:var(--dsw-alias-accent-color,#4a8cf7);color:var(--dsw-alias-accent-color,#4a8cf7)}
.wb-area{flex:1;min-height:0;min-width:0;position:relative;overflow:hidden}
.wb-canvas{position:absolute;inset:0}
.wb-slot{position:absolute;display:flex;min-width:0;min-height:0;padding:2px;box-sizing:border-box}
.wb-slot[data-hidden]{display:none}
.wb-pane{display:flex;flex-direction:column;flex:1;min-width:0;min-height:0;background:var(--dsh-surface-color,transparent);border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.15));border-radius:6px;overflow:hidden;transition:border-color .15s ease}
.wb-pane[data-focused="0"]{border-color:var(--dsw-alias-border-l1,rgba(128,128,128,.09))}
.wb-pane[data-focused=""]{border-color:var(--dsw-alias-accent-color,#4a8cf7)}
.wb-pane[data-focused="0"] .wb-tab[data-active]{border-color:var(--dsw-alias-label-secondary,#888)}
.wb-view-row{flex:none;display:flex;align-items:center;gap:4px;min-width:0;height:28px;padding:0 6px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.12))}
.wb-views{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:2px;height:26px;overflow-x:auto;scrollbar-width:none}
.wb-views::-webkit-scrollbar{height:0}
.wb-view-utilities{flex:none;display:inline-flex;align-items:center;gap:2px;min-width:0}
.wb-view-tab{flex:none;height:26px;padding:0 8px;border:0;border-bottom:2px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary,#aaa);font:inherit;font-size:11.5px;cursor:pointer;white-space:nowrap;opacity:.8}
.wb-view-tab:hover{opacity:1;background:rgba(255,255,255,.05)}
.wb-view-tab[data-active]{opacity:1;color:var(--dsw-alias-label-primary,#fff);border-bottom-color:var(--dsw-alias-accent-color,#4a8cf7)}
.wb-view-tab:focus-visible{outline:2px solid var(--dsw-alias-accent-color,#4a8cf7);outline-offset:-2px;border-radius:4px}
.wb-tabs{flex:none;display:flex;align-items:center;gap:2px;height:34px;padding:0 4px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.15));overflow:hidden}
.wb-tab-strip{display:flex;align-items:center;gap:2px;min-width:0;overflow-x:auto;scrollbar-width:thin;overscroll-behavior-x:contain}
.wb-tab-strip::-webkit-scrollbar{height:3px}
.wb-tab{display:flex;align-items:center;gap:4px;flex:none;max-width:220px;height:32px;padding:0 8px;border:0;border-bottom:2px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary,#aaa);font:inherit;font-size:12px;cursor:grab;white-space:nowrap;user-select:none;touch-action:none}
.wb-tab:active{cursor:grabbing}
.wb-tab[data-dragging]{opacity:.38}
.wb-tab[data-locked]{cursor:default}
.wb-tab[data-active]{color:var(--dsw-alias-label-primary,#fff);border-bottom-color:var(--dsw-alias-accent-color,#4a8cf7)}
.wb-tab:focus-visible{outline:2px solid var(--dsw-alias-accent-color,#4a8cf7);outline-offset:-2px;border-radius:4px}
.wb-tab-label{overflow:hidden;text-overflow:ellipsis}
.wb-tab-close{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;border:0;border-radius:4px;background:transparent;color:inherit;font:inherit;opacity:.55;font-size:12px;flex:none;cursor:pointer}
.wb-tab-close:hover{background:rgba(255,255,255,.1);opacity:1}
.wb-tab-lock{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;border:0;border-radius:4px;background:transparent;color:inherit;font:inherit;font-size:9px;flex:none;opacity:.7;cursor:pointer}
.wb-tab-lock:hover{background:rgba(255,255,255,.1);opacity:1}
.wb-tabs-spacer{flex:1;min-width:4px}
.wb-icon-btn{display:inline-flex;align-items:center;justify-content:center;flex:none;min-width:22px;height:22px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.25));border-radius:5px;background:transparent;color:inherit;font:inherit;font-size:12px;cursor:pointer;padding:0 4px;opacity:.8}
.wb-icon-btn:hover{opacity:1;background:rgba(255,255,255,.07)}
.wb-icon-btn:disabled{opacity:.28;cursor:default;background:transparent}
.wb-icon-svg{width:13px;height:13px;display:block;stroke:currentColor;stroke-width:1.5;fill:none;stroke-linecap:round;stroke-linejoin:round}
.wb-menu-anchor{position:relative;flex:none;display:flex}
.wb-menu,.wb-drop-label{color:var(--dsw-alias-label-primary,CanvasText);background:var(--dsw-alias-bg-module-platform,Canvas)}
.wb-menu{position:relative;z-index:1000;box-sizing:border-box;min-width:220px;max-width:min(360px,60vw);max-height:320px;overflow:auto;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.3));border-radius:8px;box-shadow:0 12px 32px -12px rgba(0,0,0,.7);padding:4px}
.wb-menu-item{display:flex;align-items:center;gap:6px;width:100%;padding:6px 8px;border:0;border-radius:5px;background:transparent;color:inherit;font:inherit;font-size:12px;text-align:left;cursor:pointer}
.wb-menu-item:hover,.wb-menu-item:focus-visible{background:color-mix(in srgb,currentColor 8%,transparent)}
.wb-menu-item:disabled{opacity:.45;cursor:default;background:transparent}
.wb-menu-item[data-separator]{margin-top:4px;padding-top:8px;border-top:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2));border-radius:0 0 5px 5px}
.wb-menu-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wb-menu-empty{padding:6px 8px;font-size:12px;opacity:.5}
.wb-menu-new{font-weight:600;color:var(--dsw-alias-label-primary,#fff);margin-bottom:2px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18));border-radius:5px 5px 0 0}
.wb-body{flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden;transition:opacity .15s ease}
.wb-body > *{min-height:0}
.wb-placeholder{display:flex;align-items:center;justify-content:center;flex:1;padding:8px;text-align:center;font-size:12px;opacity:.5}
.wb-divider{position:absolute;z-index:10;background:transparent;touch-action:none}
.wb-divider::after{content:"";position:absolute;background:var(--dsw-alias-border-l1,rgba(128,128,128,.22));transition:background .12s ease}
.wb-divider[data-direction="row"]{cursor:col-resize}
.wb-divider[data-direction="row"]::after{left:50%;top:0;bottom:0;width:1px;transform:translateX(-50%)}
.wb-divider[data-direction="column"]{cursor:row-resize}
.wb-divider[data-direction="column"]::after{top:50%;left:0;right:0;height:1px;transform:translateY(-50%)}
.wb-divider:hover::after,.wb-divider:active::after,.wb-divider:focus-visible::after{background:var(--dsw-alias-accent-color,#4a8cf7)}
.wb-divider:focus-visible{outline:2px solid var(--dsw-alias-accent-color,#4a8cf7);outline-offset:2px;border-radius:4px}
.wb-divider[data-disabled]{cursor:default;pointer-events:none}
.wb-collapsed{display:flex;align-items:center;gap:6px;flex:1;min-width:0;min-height:0;margin:2px;padding:4px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18));border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary,#aaa);font:inherit;cursor:pointer;overflow:hidden}
.wb-collapsed:hover{border-color:var(--dsw-alias-accent-color,#4a8cf7);color:var(--dsw-alias-label-primary,#fff)}
.wb-collapsed[data-direction="vertical"]{flex-direction:column;justify-content:flex-start}
.wb-collapsed-label{min-width:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;opacity:.8}
.wb-collapsed[data-direction="vertical"] .wb-collapsed-label{writing-mode:vertical-rl;text-orientation:mixed;max-height:100%}
.wb-collapsed-glyph{flex:none;font-size:11px;opacity:.7}
.wb-drop-line{position:absolute;z-index:31;width:2px;background:var(--dsw-alias-accent-color,#4a8cf7);border-radius:2px;pointer-events:none;box-shadow:0 0 0 1px rgba(74,140,247,.25)}
.wb-drop{position:absolute;z-index:30;pointer-events:none;display:flex;align-items:center;justify-content:center;background:rgba(74,140,247,.16);border:1px dashed var(--dsw-alias-accent-color,#4a8cf7);border-radius:6px;transition:left .08s ease,top .08s ease,width .08s ease,height .08s ease}
.wb-drop-label{padding:2px 7px;border-radius:4px;font-size:11px;line-height:1.4;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.3));text-align:center;overflow-wrap:anywhere}
.wb-root[data-narrow] .wb-tab{flex:1 1 auto;max-width:none;min-width:80px;padding:0 6px;touch-action:pan-x;cursor:pointer}
.wb-root[data-narrow] .wb-tab-strip{touch-action:pan-x}
@media (max-width:600px){.wb-bar{padding-left:54px;padding-right:4px}}
@media (prefers-reduced-motion:reduce){.wb-pane,.wb-body,.wb-tab-strip,.wb-divider::after{transition:none}}
`;

const STYLE_ID = 'dsh-workbench-style';

/** Install the style tag once. */
export function installStyles(): void {
    if (document.getElementById(STYLE_ID) !== null) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    document.head.appendChild(style);
}

export function removeStyles(): void {
    document.getElementById(STYLE_ID)?.remove();
}
