/**
 * Browser half: the pane workspace over the native `main` conversation panel.
 */
import type { Context } from '@deepseek-ai/cordis';

import type { InstallContext } from './host';
import { installWorkspace } from './install';
import { dictionaries } from './locales';

export const inject = ['slots', 'sessions', 'layout', 'locale', 'workspaces', 'uiWorkspace'];

export function apply(ctx: Context): void {
    const install = ctx as unknown as InstallContext;
    // Dictionaries are owned for exactly as long as this plugin half is applied;
    // the disposer keeps repeated applies (HMR) from tripping the duplicate guard.
    try {
        const locale = install.locale;
        if (locale !== undefined && locale.register !== undefined) {
            ctx.effect(() => locale.register!('dsh-workbench', dictionaries));
        }
    } catch {
        // A host without the locale service falls back to the plugin's English table.
    }
    ctx.effect(() => installWorkspace(install));
}
