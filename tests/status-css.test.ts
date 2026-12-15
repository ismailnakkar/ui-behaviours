import {existsSync, readFileSync} from 'node:fs';
import {afterEach, describe, expect, it} from 'vitest';

/** The package.json fields the tests read. */
interface Package {
    exports: Record<string, {types: string; default: string}>;
    sideEffects: string[];
}

// From the package's root, where the suite runs.
const read = (path: string): string => readFileSync(path, 'utf8');
const pkg = JSON.parse(read('package.json')) as Package;
const PATH = 'src/status.css';
const css = (): string => read(PATH).replace(/\/\*[\s\S]*?\*\//g, '');

/** The one rule's selector and declarations. */
const rule = (): {selector: string; body: string} => {
    const sheet = css();

    return {selector: sheet.slice(0, sheet.indexOf('{')).trim(), body: sheet.slice(sheet.indexOf('{'), sheet.indexOf('}'))};
};

afterEach(() => {
    document.body.innerHTML = '';
});

describe('status.css', () => {
    it('is exported as ./status.css, with its type stub, and kept by bundlers', () => {
        expect(existsSync(PATH)).toBe(true);
        expect(pkg.exports['./status.css']).toEqual({
            types: './dist/status.d.css.ts',
            default: './dist/status.css',
        });
        expect(existsSync('src/status.d.css.ts')).toBe(true);
        expect(pkg.sideEffects).toContain('./dist/status.css');
    });

    // Zero specificity: any rule of the app's, on any selector, wins without !important.
    it('is one rule at no specificity, on the status region alone', () => {
        expect(css().match(/\{/g)).toHaveLength(1);
        expect(rule().selector).toBe(':where([data-hold-status])');

        document.body.innerHTML = '<p role="status" data-hold-status></p><p role="status"></p>';
        const [region, other] = document.body.children;

        expect(region!.matches(rule().selector)).toBe(true);
        expect(other!.matches(rule().selector)).toBe(false);
    });

    // Read, never seen: clipped to nothing and out of the flow, but still in the accessibility tree.
    it('hides the region from sight only', () => {
        expect(rule().body.match(/[a-z-]+(?=:)/g)).toEqual([
            'position', 'width', 'height', 'padding', 'margin', 'overflow', 'clip-path', 'white-space', 'border-width',
        ]);
        expect(rule().body).toMatch(/position: absolute;/);
        expect(rule().body).toMatch(/clip-path: inset\(50%\);/);
        expect(css()).not.toMatch(/display:|visibility:|content-visibility:/);
    });

    it('is documented', () => {
        const readme = read('README.md');

        expect(readme).toContain('@ismailnakkar/ui-behaviours/status.css');
        expect(readme).toContain('<p role="status" data-hold-status></p>');
    });
});
