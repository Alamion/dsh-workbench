import { describe, expect, it } from 'vitest';

import { dictionaries, en, fallbackTranslate } from '../src/client/locales';

describe('workbench dictionaries', () => {
    it('has the same keys in every shipped locale', () => {
        const keys = Object.keys(en).sort();
        for (const [locale, dict] of Object.entries(dictionaries)) {
            expect(Object.keys(dict).sort(), locale).toEqual(keys);
        }
    });

    it('fills placeholders and falls back to English', () => {
        expect(fallbackTranslate('paneCountPlural', { count: 3 })).toBe('3 panes');
        expect(fallbackTranslate('resize')).toBe(
            'Drag to resize, double-click for equal panes, arrows with focus'
        );
        expect(fallbackTranslate('missing.key')).toBe('missing.key');
    });
});
