import {readFileSync} from 'node:fs';
import {afterEach, describe, expect, it} from 'vitest';
import * as entry from '../src/hold.js';
import {hold, release} from '../src/hold.js';
import * as root from '../src/index.js';

afterEach(() => {
    document.body.innerHTML = '';
});

/** What a browser does to a focused button that turns disabled; happy-dom keeps the focus there. */
function dropFocus(element) {
    element.disabled = false;
    element.blur();
    element.disabled = true;
}

function button(markup = '<button>Pay</button>') {
    document.body.innerHTML = markup;

    return document.querySelector('button');
}

describe('hold', () => {
    it('disables a busy hold and draws the ring', () => {
        const pay = button();

        hold(pay, 'request');

        expect(pay.disabled).toBe(true);
        expect(pay.getAttribute('aria-busy')).toBe('true');
        expect(pay.dataset.heldBy).toBe('request');
        expect(pay.dataset.busyBy).toBe('request');
    });

    it('disables a quiet hold without the ring', () => {
        const pay = button();

        hold(pay, 'captcha', {busy: false});

        expect(pay.disabled).toBe(true);
        expect(pay.hasAttribute('aria-busy')).toBe(false);
    });

    it('opens only when the last reason is released', () => {
        const pay = button();
        hold(pay, 'ladder');
        hold(pay, 'captcha', {busy: false});

        release(pay, 'ladder');
        expect(pay.disabled).toBe(true);
        expect(pay.hasAttribute('aria-busy')).toBe(false);

        release(pay, 'captcha');
        expect(pay.disabled).toBe(false);
        expect(pay.hasAttribute('data-held-by')).toBe(false);
        expect(pay.hasAttribute('data-busy-by')).toBe(false);
    });

    it('moves a reason between busy and quiet when held again', () => {
        const pay = button();
        hold(pay, 'captcha');

        hold(pay, 'captcha', {busy: false});
        expect(pay.hasAttribute('aria-busy')).toBe(false);

        hold(pay, 'captcha');
        expect(pay.getAttribute('aria-busy')).toBe('true');
        expect(pay.dataset.heldBy).toBe('captcha');
    });

    it('keeps the ring while any busy reason holds', () => {
        const pay = button();
        hold(pay, 'ladder');
        hold(pay, 'request');

        release(pay, 'ladder');

        expect(pay.getAttribute('aria-busy')).toBe('true');
    });

    it('reads the marks a server or another script wrote', () => {
        const pay = button('<button disabled aria-busy="true" data-held-by="captcha" data-busy-by="captcha">Pay</button>');

        hold(pay, 'ladder');
        release(pay, 'captcha');

        expect(pay.disabled).toBe(true);
        expect(pay.dataset.heldBy).toBe('ladder');
        expect(pay.getAttribute('aria-busy')).toBe('true');
    });

    it('ignores the release of a reason that does not hold it', () => {
        const pay = button();
        hold(pay, 'ladder');

        release(pay, 'request');

        expect(pay.disabled).toBe(true);
    });

    // Disabling the focused button drops focus to the page: a keyboard user would start over from the top.
    it('gives focus back to a button that had it when held, once it opens', () => {
        const pay = button('<button>Pay</button><input>');
        pay.focus();
        hold(pay, 'request');
        dropFocus(pay);

        release(pay, 'request');

        expect(document.activeElement).toBe(pay);
    });

    it('leaves focus where the visitor moved it meanwhile', () => {
        const pay = button('<button>Pay</button><input>');
        pay.focus();
        hold(pay, 'request');
        document.querySelector('input').focus();

        release(pay, 'request');

        expect(document.activeElement).toBe(document.querySelector('input'));
    });

    it('gives focus back only once the last reason lets go', () => {
        const pay = button();
        pay.focus();
        hold(pay, 'request');
        hold(pay, 'ladder');
        dropFocus(pay);

        release(pay, 'request');
        expect(document.activeElement).toBe(document.body);

        release(pay, 'ladder');
        expect(document.activeElement).toBe(pay);
    });

    // Firefox brings a control's disabled state back on a reload or a Back without the cache: the hold would be gone and
    // the button shut for good.
    it('keeps Firefox from restoring the held state', () => {
        const pay = button();

        hold(pay, 'request');

        expect(pay.getAttribute('autocomplete')).toBe('off');
    });

    it('is exported from its own entry, which installs nothing', () => {
        const pkg = JSON.parse(readFileSync('package.json', 'utf8'));

        expect(pkg.exports['./hold'].default).toBe('./src/hold.js');
        expect(pkg.sideEffects).not.toContain('./src/hold.js');
    });

    // One import path: ./hold has no side effects, which a third-party bundle (VHit's tracker) needs.
    it('is exported from ./hold only, with nothing but hold and release', () => {
        expect(Object.keys(entry).sort()).toEqual(['hold', 'release']);
        expect('hold' in root || 'release' in root || 'isHeld' in root).toBe(false);
    });
});
