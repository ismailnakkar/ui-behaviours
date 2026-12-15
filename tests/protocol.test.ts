import {readFileSync} from 'node:fs';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {claim, declared, hold, onceOpen, release} from '../src/hold.js';

// The hold protocol's conformance suite (README, "The hold protocol"): frozen from 1.0, so the attribute names are
// literal strings here, never the source's constants, and each rule a hand-written copy must keep is pinned on what a
// copy of this package writes and reads. The declared waits' rules are pinned in waits.test.js.

afterEach(() => {
    document.body.innerHTML = '';
    document.documentElement.removeAttribute('data-hold-guard');
});

function button(markup = '<button>Pay</button>'): HTMLButtonElement | HTMLInputElement {
    document.body.innerHTML = markup;

    return document.querySelector<HTMLButtonElement | HTMLInputElement>('button, input')!;
}

const protocolSection = (): string => {
    const readme = readFileSync('README.md', 'utf8');
    const start = readme.indexOf('### The hold protocol');

    return readme.slice(start, readme.indexOf('\n## ', start));
};

describe('the hold protocol', () => {
    it('documents every attribute it reads or writes', () => {
        const section = protocolSection();

        for (const name of ['data-wait-for', 'data-waits-adopted', 'data-claimed-by', 'data-held-by', 'data-busy-by',
            'data-label-by', 'data-idle-label', 'data-hold-guard', 'data-hold-status', 'data-waiting-label',
            'aria-disabled']) {
            expect(section).toContain(`\`${name}`);
        }
    });

    it('blocks with native disabled on a page without the guard', () => {
        const pay = button();

        hold(pay, 'report');
        expect(pay.disabled).toBe(true);
        expect(pay.hasAttribute('aria-disabled')).toBe(false);

        release(pay, 'report');
        expect(pay.disabled).toBe(false);
    });

    it('blocks with aria-disabled="true" on a guarded page, never both, and a release clears both', () => {
        document.documentElement.setAttribute('data-hold-guard', '');
        // Printed shut before any script ran.
        const pay = button('<button disabled data-held-by="ladder">Pay</button>');

        hold(pay, 'captcha');
        expect(pay.getAttribute('aria-disabled')).toBe('true');
        expect(pay.disabled).toBe(false);

        release(pay, 'ladder');
        release(pay, 'captcha');
        expect(pay.hasAttribute('aria-disabled')).toBe(false);
        expect(pay.disabled).toBe(false);
    });

    it('keeps busy and labelled reasons among the held ones, single words one space apart', () => {
        const pay = button();

        hold(pay, 'ladder', {busy: true, label: 'Please wait'});
        hold(pay, 'captcha', {busy: true});

        expect(pay.getAttribute('data-held-by')).toBe('ladder captcha');
        expect(pay.getAttribute('data-busy-by')).toBe('ladder captcha');
        expect(pay.getAttribute('data-label-by')).toBe('ladder');

        release(pay, 'ladder');
        expect(pay.getAttribute('data-busy-by')).toBe('captcha');
        expect(pay.hasAttribute('data-label-by')).toBe(false);
    });

    // Additive from 1.0: a newer copy's reasons and marks mean nothing to an older one, which must leave them be.
    it('ignores reasons and attributes it does not know, leaving them as they are', () => {
        const pay = button('<button disabled data-held-by="ladder later" data-hold-later="x">Pay</button>');

        release(pay, 'ladder');

        expect(pay.disabled).toBe(true);
        expect(pay.getAttribute('data-held-by')).toBe('later');
        expect(pay.getAttribute('data-hold-later')).toBe('x');
    });

    it('reads the words a hand-written copy put on the button, and gives the label back', () => {
        const pay = button('<button disabled data-held-by="captcha" data-busy-by="captcha" data-label-by="captcha">'
            + '<template data-idle-label>Sign <b>in</b></template>Loading</button>');

        hold(pay, 'sending', {label: 'Sending'});
        expect(pay.textContent).toBe('Sending');

        release(pay, 'captcha');
        release(pay, 'sending');
        expect(pay.innerHTML).toBe('Sign <b>in</b>');
        expect(pay.disabled).toBe(false);
    });

    // The words never move the layout: a hand-written copy keeps the idle width the same way, and clears it with them.
    it('keeps the idle width in min-inline-size while words show, cleared when the idle label comes back', () => {
        const pay = button();
        vi.spyOn(window, 'getComputedStyle').mockReturnValue({inlineSize: '96.5px'} as unknown as CSSStyleDeclaration);

        hold(pay, 'captcha', {label: 'Loading'});
        expect(pay.style.getPropertyValue('min-inline-size')).toBe('96.5px');
        expect(protocolSection()).toContain('`min-inline-size`');

        release(pay, 'captcha');
        expect(pay.style.getPropertyValue('min-inline-size')).toBe('');
    });

    it('writes nothing when a reason that does not hold the button lets go', () => {
        const pay = button('<button disabled>Pay</button>');

        release(pay, 'ladder');

        expect(pay.outerHTML).toBe('<button disabled="">Pay</button>');
    });

    // A hand-written copy lets go by its attribute alone; a reader counts the button open once no reason is left.
    it('counts a button open once data-held-by has no reason, whoever emptied it', async () => {
        const pay = button('<button disabled data-held-by="captcha">Pay</button>');
        let opened = false;

        onceOpen(pay, () => opened = true);
        pay.setAttribute('data-held-by', '');
        await new Promise<void>((resolve) => setTimeout(resolve));

        expect(opened).toBe(true);
    });

    // A server prints a button shut with its waiting look already on (a captcha loading), so its ready label never
    // shows before the script runs. Whoever lets go, its waiter or the 5 s let-go, the label is back and the ring gone.
    it('adopts a button printed with its ring and words, and gives the label back however the wait lets go', () => {
        vi.useFakeTimers();
        const printed = '<button disabled data-wait-for="captcha" data-busy-by="captcha" data-label-by="captcha">'
            + '<template data-idle-label>Sign <b>up</b></template>Loading</button>';
        document.body.innerHTML = printed + printed.replaceAll('captcha', 'ads');
        const [claimed, unclaimed] = [...document.querySelectorAll('button')] as [HTMLButtonElement, HTMLButtonElement];

        expect(claim('captcha')).toEqual([claimed]);
        expect([claimed.disabled, claimed.textContent]).toEqual([true, 'Loading']);
        expect(unclaimed.getAttribute('data-held-by')).toBe('ads');

        release(claimed, 'captcha');
        vi.advanceTimersByTime(5_000);

        for (const each of [claimed, unclaimed]) {
            expect(each.innerHTML).toBe('Sign <b>up</b>');
            expect(each.disabled).toBe(false);
            expect(each.hasAttribute('data-busy-by')).toBe(false);
            expect(each.hasAttribute('data-label-by')).toBe(false);
        }
        vi.useRealTimers();
    });

    it('reads a declared wait from data-wait-for alone, held or not', () => {
        const pay = button('<button disabled data-wait-for="ladder captcha">Pay</button>');

        expect(declared('captcha')).toEqual([pay]);
        expect(pay.hasAttribute('data-held-by')).toBe(false);
    });

    it('is frozen at 1.0, additive from there', () => {
        expect(protocolSection()).toMatch(/frozen at 1\.0/i);
    });
});
