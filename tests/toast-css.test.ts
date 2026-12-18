import {existsSync, readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {blocks, declared, PHYSICAL, reads, selectors, specificity} from './stylesheet.js';

// From the package's root, where the suite runs.
const read = (path: string): string => readFileSync(path, 'utf8');
const readme = read('README.md');
const pkg = JSON.parse(read('package.json')) as {exports: Record<string, {types: string; default: string}>; sideEffects: string[]};
const css = read('src/toast.css');

/** The declarations of the first block whose selector is exactly this one. */
const rule = (selector: string): string => blocks(css).find((block) => block.selector === selector)?.body ?? '';

describe('toast.css', () => {
    it('is exported as ./toast.css, with its type stub, and kept by bundlers', () => {
        expect(pkg.exports['./toast.css']).toEqual({types: './dist/toast.d.css.ts', default: './dist/toast.css'});
        expect(existsSync('src/toast.d.css.ts')).toBe(true);
        expect(pkg.sideEffects).toContain('./dist/toast.css');
    });

    // The region, the card and the icon's box weigh nothing: any rule of the app's wins without !important. The parts
    // an app's element rules must not reach (Bootstrap's p margin, a global button fill) outweigh a bare element.
    it('weighs only the message, the close button and the icons, by attributes alone', () => {
        const heavy = selectors(css).filter((selector) => specificity(selector).some((count) => count > 0));

        expect(heavy).toEqual([
            '[data-toast-icon] > svg',
            '[data-toast] > [role="status"]',
            '[data-toast] > [role="alert"]',
            '[data-toast] > [data-dismiss]',
            '[data-toast] > [data-dismiss]:hover',
            '[data-toast] > [data-dismiss] > svg',
        ]);

        for (const selector of heavy) {
            const [ids, classes, types] = specificity(selector);

            expect(selector).not.toMatch(/[.#]/);
            expect(ids).toBe(0);
            expect(classes > 1 || (classes === 1 && types >= 1)).toBe(true);
        }
    });

    it('resets the close button from tokens: an app\'s button rule reaches none of it', () => {
        const close = rule('[data-toast] > [data-dismiss]');

        for (const reset of ['margin: 0;', 'padding: 0;', 'border: 0;', 'box-shadow: none;', 'font: inherit;']) {
            expect(close).toContain(reset);
        }

        for (const [property, token] of [
            ['inline-size', 'size'],
            ['block-size', 'size'],
            ['border-radius', 'radius'],
            ['background', 'background'],
            ['color', 'ink'],
        ]) {
            expect(close).toContain(`${property}: var(--toast-close-${token});`);
        }

        expect(rule('[data-toast] > [data-dismiss]:hover')).toMatch(/background: var\(--toast-close-hover-background\);/);
        expect(rule('[data-toast] > [data-dismiss] > svg')).toMatch(/inline-size: var\(--toast-close-icon-size\);/);
    });

    it('writes the message in the toast\'s font, with no paragraph margin of the app\'s', () => {
        const message = rule('[data-toast] > [role="status"],\n[data-toast] > [role="alert"]');

        expect(message).toMatch(/margin: 0;/);
        expect(message).toMatch(/font: inherit;/);
        expect(message).toMatch(/color: inherit;/);

        const card = rule(':where([data-toast])');

        for (const token of ['font-size', 'font-weight', 'line-height']) {
            expect(card).toContain(`${token}: var(--toast-${token});`);
        }
    });

    it('spans the window but for its insets below --toast-stretch-below, a length the root font size leaves alone', () => {
        expect(rule(':where([data-toasts])')).toContain(
            'inline-size: min(100% - 2 * var(--toast-inset), max(var(--toast-width), (var(--toast-stretch-below) - 100vi) * 1000));',
        );
        expect(css).toMatch(/--toast-stretch-below: \d+px;/);
    });

    it('undoes a popover\'s own box, for the region in a modal dialog\'s top layer', () => {
        const region = rule(':where([data-toasts])');

        for (const reset of ['inset: auto;', 'margin: 0;', 'padding: 0;', 'overflow: visible;', 'border: 0;', 'background: none;']) {
            expect(region).toContain(reset);
        }

        // The physical insets the reset clears come back as logical ones, after it.
        expect(region.indexOf('inset: auto;')).toBeLessThan(region.indexOf('inset-block-start:'));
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

    it('places the region fixed at the top inline end, under --toast-top, by logical properties alone', () => {
        const region = rule(':where([data-toasts])');

        expect(region).toMatch(/position: fixed;/);
        expect(region).toMatch(/inset-block-start: var\(--toast-top\);/);
        expect(region).toMatch(/inset-inline-end: var\(--toast-inset\);/);
        expect(region).toMatch(/pointer-events: none;/);
        expect(css).not.toMatch(PHYSICAL);
    });

    // A modal dialog's title and close button sit at its top: there the region docks at the bottom inline end instead.
    it('docks the region at the bottom inside a modal dialog, at no specificity, after the rule it overrides', () => {
        const docked = ':where(dialog > [data-toasts])';
        const order = blocks(css).map(({selector}) => selector);

        expect(rule(docked)).toMatch(/inset-block-start: auto;\s+inset-block-end: var\(--toast-inset\);/);
        expect(rule(docked)).not.toMatch(/inline/);
        expect(specificity(docked)).toEqual([0, 0, 0]);
        expect(order.indexOf(docked)).toBeGreaterThan(order.indexOf(':where([data-toasts])'));
    });

    it('stacks its toasts with --toast-gap between them, each taking the pointer', () => {
        expect(rule(':where([data-toasts])')).toMatch(/flex-direction: column;\s+gap: var\(--toast-gap\);/);
        expect(rule(':where([data-toast])')).toMatch(/pointer-events: auto;/);
    });

    it('draws the toast from its tokens', () => {
        const card = rule(':where([data-toast])');

        for (const token of ['background', 'ink', 'border', 'radius', 'shadow', 'padding']) {
            expect(card).toContain(`var(--toast-${token})`);
        }
    });

    it('leaves a hidden toast hidden', () => {
        expect(rule(':where([data-toast]:not([hidden]))')).toMatch(/display: flex;/);
        expect(rule(':where([data-toast])')).not.toMatch(/display:/);
    });

    it('takes each tone\'s accent from its --tone-*-color', () => {
        for (const tone of ['info', 'success', 'warning', 'danger']) {
            expect(rule(`:where([data-toast][data-tone="${tone}"])`)).toMatch(new RegExp(`--tone-color: var\\(--tone-${tone}-color\\);`));
        }
    });

    it('moves nothing itself: the slide is the script\'s, which reduced motion stops', () => {
        expect(css).not.toMatch(/animation|transition|@keyframes/);
    });
});
