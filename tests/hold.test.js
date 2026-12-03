import {readFileSync} from 'node:fs';
import {afterEach, describe, expect, it} from 'vitest';
import * as entry from '../src/hold.js';
import {hold, release, waitsToOpen} from '../src/hold.js';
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
    // The ring is the exception: only a check before the first press asks for it.
    it('disables a hold quietly by default', () => {
        const pay = button();

        hold(pay, 'request');

        expect(pay.disabled).toBe(true);
        expect(pay.dataset.heldBy).toBe('request');
        expect(pay.hasAttribute('aria-busy')).toBe(false);
        expect(pay.hasAttribute('data-busy-by')).toBe(false);
    });

    it('draws the ring on a busy hold', () => {
        const pay = button();

        hold(pay, 'ladder', {busy: true});

        expect(pay.disabled).toBe(true);
        expect(pay.getAttribute('aria-busy')).toBe('true');
        expect(pay.dataset.busyBy).toBe('ladder');
    });

    it('opens only when the last reason is released', () => {
        const pay = button();
        hold(pay, 'ladder', {busy: true});
        hold(pay, 'captcha');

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
        hold(pay, 'captcha', {busy: true});

        hold(pay, 'captcha');
        expect(pay.hasAttribute('aria-busy')).toBe(false);

        hold(pay, 'captcha', {busy: true});
        expect(pay.getAttribute('aria-busy')).toBe('true');
        expect(pay.dataset.heldBy).toBe('captcha');
    });

    it('keeps the ring while any busy reason holds', () => {
        const pay = button();
        hold(pay, 'ladder', {busy: true});
        hold(pay, 'captcha', {busy: true});

        release(pay, 'ladder');

        expect(pay.getAttribute('aria-busy')).toBe('true');
    });

    it('reads the marks a server or another script wrote', () => {
        const pay = button('<button disabled aria-busy="true" data-held-by="captcha" data-busy-by="captcha">Pay</button>');

        hold(pay, 'ladder', {busy: true});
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
    it('is exported from ./hold only, with nothing but hold, release and waitsToOpen', () => {
        expect(Object.keys(entry).sort()).toEqual(['hold', 'release', 'waitsToOpen']);
        expect('hold' in root || 'release' in root || 'waitsToOpen' in root || 'isHeld' in root).toBe(false);
    });
});

describe('the opening mark', () => {
    const printedHeld = '<button disabled data-held-by="ladder" data-busy-by="ladder" aria-busy="true">Pay</button>';

    it('is written when the last reason lets go, not while another still holds', () => {
        const pay = button(printedHeld);
        hold(pay, 'captcha');

        release(pay, 'ladder');
        expect(pay.hasAttribute('data-opened')).toBe(false);

        release(pay, 'captcha');
        expect(pay.getAttribute('data-opened')).toBe('');
    });

    // A press waiter (a send, a report) holds a button the visitor could press until then.
    it('is written when a hold finds the button open', () => {
        const pay = button();

        hold(pay, 'sending');

        expect(pay.hasAttribute('data-opened')).toBe(true);
    });

    it('is not written by a hold on a button the page disabled', () => {
        const pay = button('<button disabled>Pay</button>');

        hold(pay, 'captcha');

        expect(pay.hasAttribute('data-opened')).toBe(false);
    });

    it('is kept once the button is held again', () => {
        const pay = button(printedHeld);
        release(pay, 'ladder');

        hold(pay, 'sending');

        expect(pay.hasAttribute('data-opened')).toBe(true);
    });
});

describe('waitsToOpen', () => {
    it('holds for a button printed held', () => {
        expect(waitsToOpen(button('<button disabled data-held-by="ladder">Pay</button>'))).toBe(true);
    });

    it('holds while another waiter joins the first wait', () => {
        const pay = button('<button disabled data-held-by="ladder">Pay</button>');

        hold(pay, 'captcha');
        release(pay, 'ladder');

        expect(waitsToOpen(pay)).toBe(true);
    });

    it('does not hold once the button opened and is held again, as by a send', () => {
        const pay = button('<button disabled data-held-by="ladder">Pay</button>');
        release(pay, 'ladder');

        hold(pay, 'sending');

        expect(waitsToOpen(pay)).toBe(false);
    });

    // A button printed open could be pressed: its first hold follows a press, or could have.
    it('does not hold for a button held after it was printed open', () => {
        const pay = button();

        hold(pay, 'report');

        expect(waitsToOpen(pay)).toBe(false);
    });

    it('does not hold for a button nothing ever held', () => {
        expect(waitsToOpen(button())).toBe(false);
        expect(waitsToOpen(button('<button disabled>Pay</button>'))).toBe(false);
    });
});

describe('a hold\'s words', () => {
    const idle = (held) => held.querySelector(':scope > template[data-idle-label]');

    it('shows the words in place of the label, kept in a template in the button', () => {
        const pay = button('<button>Pay <b>now</b></button>');

        hold(pay, 'sending', {label: 'Loading…'});

        expect(pay.textContent).toBe('Loading…');
        expect(pay.dataset.labelBy).toBe('sending');
        expect(idle(pay).innerHTML).toBe('Pay <b>now</b>');
        expect(pay.childNodes).toHaveLength(2);
    });

    it('brings the label back when the reason lets go', () => {
        const pay = button('<button>Pay <b>now</b></button>');
        hold(pay, 'sending', {label: 'Loading…'});

        release(pay, 'sending');

        expect(pay.innerHTML).toBe('Pay <b>now</b>');
        expect(pay.hasAttribute('data-label-by')).toBe(false);
    });

    it('replaces the words when another labelled reason holds, keeping the label once', () => {
        const pay = button();
        hold(pay, 'ladder', {label: 'Please wait'});

        hold(pay, 'sending', {label: 'Loading…'});

        expect(pay.textContent).toBe('Loading…');
        expect(pay.dataset.labelBy).toBe('ladder sending');
        expect(idle(pay).innerHTML).toBe('Pay');
        expect(pay.querySelectorAll('template')).toHaveLength(1);
    });

    it('clears the words when the reason holds again without them, still held', () => {
        const pay = button();
        hold(pay, 'ladder', {label: 'Loading…', busy: true});

        hold(pay, 'ladder');

        expect(pay.innerHTML).toBe('Pay');
        expect(pay.hasAttribute('data-label-by')).toBe(false);
        expect(pay.disabled).toBe(true);
    });

    it('keeps the words until the last labelled reason lets go', () => {
        const pay = button();
        hold(pay, 'captcha', {label: 'Loading…'});
        hold(pay, 'sending', {label: 'Sending…'});

        release(pay, 'sending');
        expect(pay.textContent).toBe('Sending…');
        expect(pay.dataset.labelBy).toBe('captcha');

        release(pay, 'captcha');
        expect(pay.innerHTML).toBe('Pay');
    });

    it('brings the label back while a quiet reason still holds the button', () => {
        const pay = button();
        hold(pay, 'captcha');
        hold(pay, 'sending', {label: 'Loading…'});

        release(pay, 'sending');

        expect(pay.innerHTML).toBe('Pay');
        expect(pay.disabled).toBe(true);
    });

    it('lists the labelled reasons newest last', () => {
        const pay = button();
        hold(pay, 'captcha', {label: 'Loading…'});
        hold(pay, 'sending', {label: 'Loading…'});

        hold(pay, 'captcha', {label: 'Loading…'});

        expect(pay.dataset.labelBy).toBe('sending captcha');
    });

    it('keeps a submit input\'s value in data-idle-label', () => {
        button('<input type="submit" value="Pay">');
        const input = document.querySelector('input');

        hold(input, 'sending', {label: 'Loading…'});
        expect(input.getAttribute('value')).toBe('Loading…');
        expect(input.dataset.idleLabel).toBe('Pay');

        release(input, 'sending');
        expect(input.getAttribute('value')).toBe('Pay');
        expect(input.hasAttribute('data-idle-label')).toBe(false);
    });

    // With no value the browser shows its own "Submit"; an empty value would show nothing.
    it('leaves a submit input with no value without one again', () => {
        button('<input type="submit">');
        const input = document.querySelector('input');
        hold(input, 'sending', {label: 'Loading…'});

        release(input, 'sending');

        expect(input.hasAttribute('value')).toBe(false);
    });

    it('gives an image button no words', () => {
        button('<input type="image" src="go.png" alt="Go">');
        const input = document.querySelector('input');

        hold(input, 'sending', {label: 'Loading…'});

        expect(input.disabled).toBe(true);
        expect(input.hasAttribute('value')).toBe(false);
        expect(input.getAttribute('alt')).toBe('Go');
        expect(input.hasAttribute('data-label-by')).toBe(false);
        expect(input.hasAttribute('data-idle-label')).toBe(false);
    });

    // Server markup or another copy of the protocol may have written the words first.
    it('follows words another script wrote', () => {
        const pay = button('<button disabled data-held-by="captcha" data-label-by="captcha"><template data-idle-label>Pay</template>Loading…</button>');

        hold(pay, 'sending', {label: 'Sending…'});
        expect(pay.textContent).toBe('Sending…');
        expect(idle(pay).innerHTML).toBe('Pay');

        release(pay, 'captcha');
        release(pay, 'sending');
        expect(pay.innerHTML).toBe('Pay');
    });

    describe('the page\'s words', () => {
        afterEach(() => {
            document.documentElement.removeAttribute('data-waiting-label');
        });

        it('takes the closest data-waiting-label: the button\'s, then its form\'s, then <html>\'s', () => {
            document.documentElement.dataset.waitingLabel = 'Loading…';
            const cases = {
                '<button>Go</button>': 'Loading…',
                '<form data-waiting-label="Uploading…"><button>Go</button></form>': 'Uploading…',
                '<form data-waiting-label="Uploading…"><button data-waiting-label="Shortening…">Go</button></form>': 'Shortening…',
                '<form id="upload" data-waiting-label="Uploading…"></form><button form="upload">Go</button>': 'Uploading…',
            };

            for (const [markup, words] of Object.entries(cases)) {
                const go = button(markup);

                hold(go, 'request', {words: true});

                expect(go.textContent).toBe(words);
                expect(go.dataset.labelBy).toBe('request');
            }
        });

        it('shows no words where the page prints none', () => {
            const go = button('<button>Go</button>');

            hold(go, 'request', {words: true});

            expect(go.disabled).toBe(true);
            expect(go.innerHTML).toBe('Go');
            expect(go.hasAttribute('data-label-by')).toBe(false);
        });

        it('shows no words where the closest one is empty, though <html> has some', () => {
            document.documentElement.dataset.waitingLabel = 'Loading…';
            const go = button('<form data-waiting-label=""><button>Go</button></form>');

            hold(go, 'request', {words: true});

            expect(go.disabled).toBe(true);
            expect(go.innerHTML).toBe('Go');
            expect(go.hasAttribute('data-label-by')).toBe(false);
        });

        it('gives way to a label given with it', () => {
            document.documentElement.dataset.waitingLabel = 'Loading…';
            const go = button('<button>Go</button>');

            hold(go, 'request', {label: 'Checking…', words: true});

            expect(go.textContent).toBe('Checking…');
        });
    });
});
