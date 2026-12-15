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
const PATH = 'src/disabled.css';
const css = (): string => read(PATH).replace(/\/\*[\s\S]*?\*\//g, '');

/** The one rule's selector and declarations. */
const rule = (): {selector: string; body: string} => {
    const sheet = css();

    // One line: the sheet wraps the selector list, which happy-dom's matches() cannot parse.
    const selector = sheet.slice(0, sheet.indexOf('{')).trim().replace(/\s*\n\s*/g, '');

    return {selector, body: sheet.slice(sheet.indexOf('{'), sheet.indexOf('}'))};
};

/** Whether the rule's selector takes the element: happy-dom computes no opacity or cursor from a sheet. */
function dimmed(markup: string): boolean {
    document.body.innerHTML = markup;

    return document.body.firstElementChild!.matches(rule().selector);
}

afterEach(() => {
    document.body.innerHTML = '';
});

describe('disabled.css', () => {
    it('is exported as ./disabled.css, with its type stub, and kept by bundlers', () => {
        expect(existsSync(PATH)).toBe(true);
        expect(pkg.exports['./disabled.css']).toEqual({
            types: './dist/disabled.d.css.ts',
            default: './dist/disabled.css',
        });
        expect(existsSync('src/disabled.d.css.ts')).toBe(true);
        expect(pkg.sideEffects).toContain('./dist/disabled.css');
    });

    // The one disabled look: the button's own colours dimmed by one value, and the not-allowed cursor.
    it('dims by --disabled-opacity, 0.6 by default, with the not-allowed cursor', () => {
        expect(rule().body).toMatch(/opacity: var\(--disabled-opacity, 0\.6\);/);
        expect(rule().body).toMatch(/cursor: not-allowed;/);
    });

    // Only the look: the pointer stays the app's to guard, so the sheet never touches hover, focus or colours.
    it('sets nothing else, and nothing on hover', () => {
        expect(rule().body.match(/[a-z-]+(?=:)/g)).toEqual(['opacity', 'cursor']);
        expect(css()).not.toMatch(/:hover|:focus|:active|pointer-events/);
    });

    // Zero specificity: any rule of the app's, on any selector, wins without !important.
    it('is one rule at no specificity', () => {
        expect(css().match(/\{/g)).toHaveLength(1);
        expect(rule().selector).toMatch(/^:where\(.*\):where\(:disabled, \[aria-disabled="true"\]\)$/s);
    });

    it.each([
        ['a disabled button', '<button disabled>Pay</button>', true],
        ['a held button on a guarded page', '<button aria-disabled="true">Pay</button>', true],
        ['a disabled submit input', '<input type="submit" value="Pay" disabled>', true],
        ['a disabled image button', '<input type="image" alt="Pay" disabled>', true],
        ['a shut role="button"', '<a role="button" aria-disabled="true">Pay</a>', true],
        ['a shut control the app marks', '<span data-disabled-look aria-disabled="true">›</span>', true],
        ['an open button', '<button>Pay</button>', false],
        ['a button with aria-disabled="false"', '<button aria-disabled="false">Pay</button>', false],
        ['a disabled text field', '<input type="text" disabled>', false],
        ['a disabled select', '<select disabled><option>A</option></select>', false],
        ['a shut element the app did not mark', '<li aria-disabled="true">›</li>', false],
        ['a disabled fieldset', '<fieldset disabled></fieldset>', false],
    ])('%s: %s', (_name, markup, looks) => {
        expect(dimmed(markup)).toBe(looks);
    });

    it('is documented', () => {
        const readme = read('README.md');

        expect(readme).toContain("@ismailnakkar/ui-behaviours/disabled.css");
        expect(readme).toContain('data-disabled-look');
        expect(readme).toContain('--disabled-opacity');
    });
});
