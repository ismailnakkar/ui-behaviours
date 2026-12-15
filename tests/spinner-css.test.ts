import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';

// From the package's root, where the suite runs.
const read = (path: string): string => readFileSync(path, 'utf8');
const css = (): string => read('src/spinner.css').replace(/\/\*[\s\S]*?\*\//g, '');

const RING = ':where(button)[data-busy-by]::before {';

/** The declarations of the block the selector opens. */
const ring = (): string => {
    const sheet = css();
    const start = sheet.indexOf(RING);

    return start === -1 ? '' : sheet.slice(start, sheet.indexOf('}', start));
};

describe('spinner.css', () => {
    // Zero specificity on the button: an app's own button rule wins without !important.
    it('draws on busy buttons only, at no specificity', () => {
        expect(css()).toContain(RING);
    });

    it('turns in the text colour, once every 0.8s', () => {
        expect(ring()).toMatch(/border-top-color: currentColor;/);
        expect(ring()).toMatch(/animation: .*ui-behaviours-spin 0\.8s linear infinite;/);
    });

    // A check before the press rings at once beside its words; the one second's grace after a press is the hold's
    // (hold() with afterPress), which holds the ring and the words back together.
    it('shows at once, with no delay of its own', () => {
        expect(ring()).toMatch(/animation: ui-behaviours-spin 0\.8s linear infinite;/);
        expect(css()).not.toContain('ring-delay');
    });

    // In a flex button it keeps its size, and a button with a gap of its own sets --spinner-gap: 0.
    it('keeps its size in a flex button and takes its gap from --spinner-gap', () => {
        expect(ring()).toMatch(/flex: none;/);
        expect(ring()).toMatch(/margin-inline-end: var\(--spinner-gap, 0\.5em\);/);
        expect(read('README.md')).toContain('--spinner-gap');
    });

    // A ring taller than a tight line (line-height: 1) would stretch the button while it waits.
    it('never grows the line it sits on, centred on the text', () => {
        expect(ring()).toMatch(/margin-block: -1em;/);
        expect(ring()).toMatch(/vertical-align: middle;/);
    });

    it('has an Upgrading line for 0.11', () => {
        expect(read('README.md')).toMatch(/### From 0\.10\n/);
    });

    it('slows to half speed under reduced motion, never stops', () => {
        const sheet = css();
        const media = sheet.slice(sheet.indexOf('@media (prefers-reduced-motion: reduce)'));

        expect(media).toMatch(/animation-duration: 1\.6s;/);
    });

    it('is exported', () => {
        const pkg = JSON.parse(read('package.json')) as {exports: Record<string, {default: string}>};

        expect(pkg.exports['./spinner.css']?.default).toBe('./dist/spinner.css');
    });

    it('is documented', () => {
        expect(read('README.md')).toContain("@ismailnakkar/ui-behaviours/spinner.css");
    });
});
