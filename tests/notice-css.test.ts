import {existsSync, readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {blocks, declared, PHYSICAL, reads, selectors, specificity} from './stylesheet.js';

// From the package's root, where the suite runs.
const read = (path: string): string => readFileSync(path, 'utf8');
const readme = read('README.md');
const pkg = JSON.parse(read('package.json')) as {exports: Record<string, {types: string; default: string}>; sideEffects: string[]};
const css = read('src/notice.css');

/** The declarations of the first block whose selector is exactly this one. */
const rule = (selector: string): string => blocks(css).find((block) => block.selector === selector)?.body ?? '';

describe('notice.css', () => {
    it('is exported as ./notice.css, with its type stub, and kept by bundlers', () => {
        expect(pkg.exports['./notice.css']).toEqual({types: './dist/notice.d.css.ts', default: './dist/notice.css'});
        expect(existsSync('src/notice.d.css.ts')).toBe(true);
        expect(pkg.sideEffects).toContain('./dist/notice.css');
    });

    // The notice and its boxes weigh nothing: any rule of the app's wins without !important. The parts an app's element
    // rules must not reach (Bootstrap's p and h3 margins, a heading's size) outweigh a bare element.
    it('weighs only the copy\'s outer margins, the title and the icon, by attributes alone', () => {
        const heavy = selectors(css).filter((selector) => specificity(selector).some((count) => count > 0));

        expect(heavy).toEqual([
            '[data-notice-icon] > svg',
            '[data-notice] [data-notice-title]',
            '[data-notice-copy] > :first-child',
            '[data-notice-copy] > :last-child',
        ]);

        for (const selector of heavy) {
            const [ids, classes, types] = specificity(selector);

            expect(selector).not.toMatch(/[.#]/);
            expect(ids).toBe(0);
            expect(classes > 1 || (classes === 1 && types >= 1)).toBe(true);
        }
    });

    it('draws the title from tokens, whatever element the app makes it', () => {
        const title = rule('[data-notice] [data-notice-title]');

        expect(title).toMatch(/margin-block: 0 var\(--notice-title-gap\);/);
        expect(title).toMatch(/font-size: var\(--notice-title-font-size\);/);
        expect(title).toMatch(/font-weight: var\(--notice-title-font-weight\);/);
        expect(title).toMatch(/color: inherit;/);

        // A title alone keeps no gap under it: the copy's last-child rule comes after.
        const order = selectors(css);

        expect(order.indexOf('[data-notice] [data-notice-title]')).toBeLessThan(order.indexOf('[data-notice-copy] > :last-child'));
    });

    it('takes each tone\'s ground and border from its own tokens, a tint and the notices\' border by default', () => {
        for (const tone of ['info', 'success', 'warning', 'danger']) {
            const body = rule(`:where([data-notice][data-tone="${tone}"])`);

            expect(body).toContain(`--tone-background: var(--tone-${tone}-background, color-mix(in srgb, var(--tone-${tone}-color) 6%, #fff));`);
            expect(body).toContain(`--tone-border: var(--tone-${tone}-border, var(--notice-border-color));`);
        }

        const card = rule(':where([data-notice])');

        expect(card).toMatch(/background: var\(--tone-background, #fff\);/);
        expect(card).toMatch(/border: 1px solid var\(--tone-border, var\(--notice-border-color\)\);/);
    });

    it('takes its shadow, font size and line height from tokens, no shadow by default', () => {
        const card = rule(':where([data-notice])');

        expect(card).toMatch(/box-shadow: var\(--notice-shadow\);/);
        expect(card).toMatch(/font-size: var\(--notice-font-size\);/);
        expect(card).toMatch(/line-height: var\(--notice-line-height\);/);
        expect(css).toMatch(/--notice-shadow: none;/);
    });

    it('gives every property it reads a default, in :where(:root) or beside each read', () => {
        const bare = reads(css).filter(({property, fallback}) => !declared(css).has(property) && !fallback);

        expect(bare).toEqual([]);
    });

    it('reads every property it declares', () => {
        const unread = [...declared(css)].filter((property) => !reads(css).some((use) => use.property === property));

        expect(unread).toEqual([]);
    });

    it('lists every property in the README', () => {
        const missing = [...declared(css), ...reads(css).map(({property}) => property)]
            .filter((property) => !readme.includes(`\`${property}\``));

        expect(missing).toEqual([]);
    });

    it('draws the tone\'s rail on the inline start, by logical properties alone', () => {
        expect(rule(':where([data-notice])')).toMatch(/border-inline-start: var\(--notice-rail-width\) solid var\(--tone-color, currentColor\);/);
        expect(css).not.toMatch(PHYSICAL);
    });

    it('takes each tone\'s accent from its --tone-*-color, the defaults toast.css has', () => {
        const toast = read('src/toast.css');

        for (const tone of ['info', 'success', 'warning', 'danger']) {
            expect(rule(`:where([data-notice][data-tone="${tone}"])`)).toMatch(new RegExp(`--tone-color: var\\(--tone-${tone}-color\\);`));

            const colour = new RegExp(`--tone-${tone}-color: (#[0-9a-f]+);`);

            expect(css.match(colour)?.[1]).toBe(toast.match(colour)?.[1]);
        }
    });

    it('wraps the action under the copy where the two do not fit, and shrinks it to fit a phone', () => {
        expect(rule(':where([data-notice-body])')).toMatch(/flex-wrap: wrap;/);
        expect(rule(':where([data-notice-copy])')).toMatch(/flex: 1 1 16rem;/);
        expect(rule(':where([data-notice-action])')).toMatch(/flex: 0 1 auto;/);
        expect(rule(':where([data-notice-action])')).toMatch(/min-inline-size: 0;/);
    });

    it('leaves a hidden notice hidden', () => {
        expect(rule(':where([data-notice]:not([hidden]))')).toMatch(/display: flex;/);
        expect(rule(':where([data-notice])')).not.toMatch(/display:/);
    });

    it('is documented', () => {
        expect(readme).toContain('@ismailnakkar/ui-behaviours/notice.css');
        expect(readme).toContain('<div data-notice data-tone="warning">');
    });
});
