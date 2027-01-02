import {readFileSync} from 'node:fs';
import {afterEach, describe, expect, it, type MockInstance, vi} from 'vitest';
import * as entry from '../src/hold.js';
import {declared, hold, onceOpen, release, say} from '../src/hold.js';
import * as root from '../src/index.js';

afterEach(() => {
    document.body.innerHTML = '';
});

function button(markup = '<button>Pay</button>'): HTMLButtonElement {
    document.body.innerHTML = markup;

    return document.querySelector('button')!;
}

const idle = (held: Element): HTMLTemplateElement => held.querySelector<HTMLTemplateElement>(':scope > template[data-idle-label]')!;

// happy-dom lays nothing out: the idle width is what the browser would compute for the button.
const idleWidth = (inlineSize: string): MockInstance<typeof getComputedStyle> => vi.spyOn(window, 'getComputedStyle')
    .mockReturnValue({inlineSize} as unknown as CSSStyleDeclaration);

// Nor has the page a width: it is what the browser would give <html>.
const turnTo = (width: number): void => {
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(width);
    window.dispatchEvent(new Event('resize'));
};

/** A button that took its idle width on a page this wide. */
const heldAt = (width: number, markup?: string): HTMLButtonElement => {
    turnTo(width);
    const pay = button(markup);
    idleWidth('812px');
    hold(pay, 'sending', {label: 'Loading'});

    return pay;
};

const plain = (pay: HTMLButtonElement): [string, boolean, boolean] => [
    pay.innerHTML,
    pay.hasAttribute('data-busy-by'),
    pay.hasAttribute('data-label-by'),
];

/** The status region, then each button. */
const pageWithStatus = (markup: string): [HTMLElement, HTMLButtonElement, ...HTMLButtonElement[]] => {
    document.body.innerHTML = `<p role="status" data-hold-status></p>${markup}`;

    const [first, ...others] = document.querySelectorAll('button');

    return [document.querySelector<HTMLElement>('[data-hold-status]')!, first!, ...others];
};

const region = (): HTMLElement => {
    document.body.innerHTML = '<p role="status" data-hold-status></p>';

    return document.querySelector<HTMLElement>('[data-hold-status]')!;
};

// A MutationObserver reports after the task that changed the button.
const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

// A page whose declared waits a copy took up (a boot, or the waiter's claim()), as onceOpen() would take them up.
const adoptedPage = (
    markup = '<button data-wait-for="ladder" data-waits-adopted>Pay</button>',
): [HTMLElement, HTMLButtonElement] => {
    document.body.innerHTML = `<p role="status" data-hold-status></p>${markup}`;

    return [document.querySelector<HTMLElement>('[data-hold-status]')!, document.querySelector('button')!];
};

describe('hold', () => {
    // Plain unless asked: the ring marks a wait that works (a check, a send), never one on the visitor.
    it('disables a hold plainly by default', () => {
        const pay = button();

        hold(pay, 'request');

        expect(pay.disabled).toBe(true);
        expect(pay.dataset.heldBy).toBe('request');
        expect(pay.hasAttribute('data-busy-by')).toBe(false);
        expect(pay.hasAttribute('aria-busy')).toBe(false);
    });

    it('draws the ring on a busy hold', () => {
        const pay = button();

        hold(pay, 'ladder', {busy: true});

        expect(pay.disabled).toBe(true);
        expect(pay.dataset.busyBy).toBe('ladder');
        expect(pay.hasAttribute('aria-busy')).toBe(false);
    });

    it('opens only when the last reason is released', () => {
        const pay = button();
        hold(pay, 'ladder', {busy: true});
        hold(pay, 'captcha');

        release(pay, 'ladder');
        expect(pay.disabled).toBe(true);
        expect(pay.hasAttribute('data-busy-by')).toBe(false);

        release(pay, 'captcha');
        expect(pay.disabled).toBe(false);
        expect(pay.hasAttribute('data-held-by')).toBe(false);
        expect(pay.hasAttribute('data-busy-by')).toBe(false);
    });

    it('moves a reason between busy and plain when held again', () => {
        const pay = button();
        hold(pay, 'captcha', {busy: true});

        hold(pay, 'captcha');
        expect(pay.hasAttribute('data-busy-by')).toBe(false);

        hold(pay, 'captcha', {busy: true});
        expect(pay.dataset.busyBy).toBe('captcha');
        expect(pay.dataset.heldBy).toBe('captcha');
    });

    it('keeps the ring while any busy reason holds', () => {
        const pay = button();
        hold(pay, 'ladder', {busy: true});
        hold(pay, 'captcha', {busy: true});

        release(pay, 'ladder');

        expect(pay.dataset.busyBy).toBe('captcha');
    });

    it('reads the marks a server or another script wrote', () => {
        const pay = button('<button disabled data-held-by="captcha" data-busy-by="captcha">Pay</button>');

        hold(pay, 'ladder', {busy: true});
        release(pay, 'captcha');

        expect(pay.disabled).toBe(true);
        expect(pay.dataset.heldBy).toBe('ladder');
        expect(pay.dataset.busyBy).toBe('ladder');
    });

    it('ignores the release of a reason that does not hold it', () => {
        const pay = button();
        hold(pay, 'ladder');

        release(pay, 'request');

        expect(pay.disabled).toBe(true);
    });

    // 1.0 dropped them: with aria-disabled a held button keeps its focus, and Firefox restores no aria state.
    it('neither moves focus nor writes autocomplete', () => {
        const pay = button('<button>Pay</button><input>');
        pay.focus();
        hold(pay, 'request');
        document.querySelector('input')!.focus();

        release(pay, 'request');

        expect(document.activeElement).toBe(document.querySelector('input'));
        expect(pay.hasAttribute('autocomplete')).toBe(false);
    });

    // A label swap that throws must not leave a button marked held but pressable.
    it('blocks the button before it writes the words', () => {
        const pay = button();
        pay.replaceChildren = () => {
            throw new Error('swap failed');
        };

        expect(() => hold(pay, 'request', {label: 'Loading'})).toThrow('swap failed');
        expect(pay.disabled).toBe(true);
    });

    it('is exported from its own entry, which installs nothing', () => {
        const pkg = JSON.parse(readFileSync('package.json', 'utf8'));

        expect(pkg.exports['./hold'].default).toBe('./dist/hold.js');
        expect(pkg.sideEffects).not.toContain('./dist/hold.js');
    });

    // One import path: ./hold has no side effects, which a third-party bundle (VHit's tracker) needs.
    it('is exported from ./hold only, with nothing but its API', () => {
        const api = ['claim', 'declared', 'hold', 'onceOpen', 'release', 'say'];

        const exported = Object.keys(entry);
        exported.sort();

        expect(exported).toEqual(api);
        expect([...api, 'isHeld'].filter((name) => name in root)).toEqual([]);
    });
});

describe('a hold\'s words', () => {
    it('shows the words in place of the label, kept in a template in the button', () => {
        const pay = button('<button>Pay <b>now</b></button>');

        hold(pay, 'sending', {label: 'Loading'});

        expect(pay.textContent).toBe('Loading');
        expect(pay.dataset.labelBy).toBe('sending');
        expect(idle(pay).innerHTML).toBe('Pay <b>now</b>');
        expect(pay.childNodes).toHaveLength(2);
    });

    it('brings the label back when the reason lets go', () => {
        const pay = button('<button>Pay <b>now</b></button>');
        hold(pay, 'sending', {label: 'Loading'});

        release(pay, 'sending');

        expect(pay.innerHTML).toBe('Pay <b>now</b>');
        expect(pay.hasAttribute('data-label-by')).toBe(false);
    });

    it('replaces the words when another labelled reason holds, keeping the label once', () => {
        const pay = button();
        hold(pay, 'ladder', {label: 'Please wait'});

        hold(pay, 'sending', {label: 'Loading'});

        expect(pay.textContent).toBe('Loading');
        expect(pay.dataset.labelBy).toBe('ladder sending');
        expect(idle(pay).innerHTML).toBe('Pay');
        expect(pay.querySelectorAll('template')).toHaveLength(1);
    });

    it('clears the words when the reason holds again without them, still held', () => {
        const pay = button();
        hold(pay, 'ladder', {label: 'Loading', busy: true});

        hold(pay, 'ladder');

        expect(pay.innerHTML).toBe('Pay');
        expect(pay.hasAttribute('data-label-by')).toBe(false);
        expect(pay.disabled).toBe(true);
    });

    it('keeps the words until the last labelled reason lets go', () => {
        const pay = button();
        hold(pay, 'captcha', {label: 'Loading'});
        hold(pay, 'sending', {label: 'Sending'});

        release(pay, 'sending');
        expect(pay.textContent).toBe('Sending');
        expect(pay.dataset.labelBy).toBe('captcha');

        release(pay, 'captcha');
        expect(pay.innerHTML).toBe('Pay');
    });

    it('brings the label back while a plain reason still holds the button', () => {
        const pay = button();
        hold(pay, 'captcha');
        hold(pay, 'sending', {label: 'Loading'});

        release(pay, 'sending');

        expect(pay.innerHTML).toBe('Pay');
        expect(pay.disabled).toBe(true);
    });

    it('lists the labelled reasons newest last', () => {
        const pay = button();
        hold(pay, 'captcha', {label: 'Loading'});
        hold(pay, 'sending', {label: 'Loading'});

        hold(pay, 'captcha', {label: 'Loading'});

        expect(pay.dataset.labelBy).toBe('sending captcha');
    });

    it('keeps a submit input\'s value in data-idle-label', () => {
        button('<input type="submit" value="Pay">');
        const input = document.querySelector('input')!;

        hold(input, 'sending', {label: 'Loading'});
        expect(input.getAttribute('value')).toBe('Loading');
        expect(input.dataset.idleLabel).toBe('Pay');

        release(input, 'sending');
        expect(input.getAttribute('value')).toBe('Pay');
        expect(input.hasAttribute('data-idle-label')).toBe(false);
    });

    // With no value the browser shows its own "Submit"; an empty value would show nothing.
    it('leaves a submit input with no value without one again', () => {
        button('<input type="submit">');
        const input = document.querySelector('input')!;
        hold(input, 'sending', {label: 'Loading'});

        release(input, 'sending');

        expect(input.hasAttribute('value')).toBe(false);
    });

    it('gives an image button no words', () => {
        button('<input type="image" src="go.png" alt="Go">');
        const input = document.querySelector('input')!;

        hold(input, 'sending', {label: 'Loading'});

        expect(input.disabled).toBe(true);
        expect(input.hasAttribute('value')).toBe(false);
        expect(input.getAttribute('alt')).toBe('Go');
        expect(input.hasAttribute('data-label-by')).toBe(false);
        expect(input.hasAttribute('data-idle-label')).toBe(false);
    });

    // Server markup or another copy of the protocol may have written the words first.
    it('follows words another script wrote', () => {
        const pay = button('<button disabled data-held-by="captcha" data-label-by="captcha"><template data-idle-label>Pay</template>Loading</button>');

        hold(pay, 'sending', {label: 'Sending'});
        expect(pay.textContent).toBe('Sending');
        expect(idle(pay).innerHTML).toBe('Pay');

        release(pay, 'captcha');
        release(pay, 'sending');
        expect(pay.innerHTML).toBe('Pay');
    });

    describe('the button\'s width', () => {
        it('keeps the idle width while the words show, and lets it go with the label', () => {
            const pay = button();
            idleWidth('96.5px');

            hold(pay, 'sending', {label: 'Loading'});
            expect(pay.style.minInlineSize).toBe('96.5px');

            release(pay, 'sending');
            expect(pay.hasAttribute('style')).toBe(false);
        });

        it('measures it once, before the first words: a later reason\'s words keep it', () => {
            const pay = button();
            idleWidth('96.5px');
            hold(pay, 'ladder', {label: 'Please wait'});

            idleWidth('140px');
            hold(pay, 'sending', {label: 'Loading'});

            expect(pay.style.minInlineSize).toBe('96.5px');
        });

        it('lets it go when the words go, though still held', () => {
            const pay = button();
            idleWidth('96.5px');
            hold(pay, 'ladder', {label: 'Loading'});

            hold(pay, 'ladder');

            expect(pay.hasAttribute('style')).toBe(false);
            expect(pay.disabled).toBe(true);
        });

        it('keeps a submit input\'s idle width too', () => {
            button('<input type="submit" value="Pay">');
            const input = document.querySelector('input')!;
            idleWidth('80px');

            hold(input, 'sending', {label: 'Loading'});
            expect(input.style.minInlineSize).toBe('80px');

            release(input, 'sending');
            expect(input.hasAttribute('style')).toBe(false);
        });

        it('sets none for a plain hold or an image button', () => {
            const pay = button();
            idleWidth('96.5px');
            hold(pay, 'captcha');

            button('<input type="image" src="go.png" alt="Go">');
            const image = document.querySelector('input')!;
            hold(image, 'sending', {label: 'Loading'});

            expect(pay.hasAttribute('style')).toBe(false);
            expect(image.hasAttribute('style')).toBe(false);
        });

        // Not rendered (display: none): the browser computes no width, and the words shift nothing anyway.
        it('sets none for a button with no width', () => {
            const pay = button();
            idleWidth('auto');

            hold(pay, 'sending', {label: 'Loading'});

            expect(pay.hasAttribute('style')).toBe(false);
        });

        describe('once the page\'s width changes', () => {
            it('drops it on a narrower page, as it would make that wider than the screen', () => {
                const pay = heldAt(844);

                turnTo(390);

                expect(pay.hasAttribute('style')).toBe(false);
                expect(pay.textContent).toBe('Loading');
                expect(pay.disabled).toBe(true);

                hold(pay, 'sending', {label: 'Still loading'});
                expect(pay.hasAttribute('style')).toBe(false);

                release(pay, 'sending');
                expect(pay.outerHTML).toBe('<button>Pay</button>');
            });

            it('keeps it on a page that only gets wider or lower, as a phone\'s does under its keyboard', () => {
                const pay = heldAt(390);

                turnTo(390);
                turnTo(844);

                expect(pay.style.minInlineSize).toBe('812px');
            });

            it('measures again with the next wait', () => {
                const pay = heldAt(844);
                turnTo(390);
                release(pay, 'sending');

                idleWidth('358px');
                hold(pay, 'sending', {label: 'Loading'});
                expect(pay.style.minInlineSize).toBe('358px');

                turnTo(320);
                expect(pay.hasAttribute('style')).toBe(false);
            });

            it('leaves the button\'s other styles, and a button without words, alone', () => {
                const pay = heldAt(844, '<button style="color: red">Pay</button><button id="other" style="min-inline-size: 10px">Other</button>');

                turnTo(390);

                expect(pay.getAttribute('style')).toBe('color: red;');
                expect(document.querySelector('#other')!.getAttribute('style')).toBe('min-inline-size: 10px');
            });
        });

        it('leaves the button\'s own styles as they are', () => {
            const pay = button('<button style="color: red">Pay</button>');
            idleWidth('96.5px');
            hold(pay, 'sending', {label: 'Loading'});

            release(pay, 'sending');

            expect(pay.style.color).toBe('red');
            expect(pay.style.minInlineSize).toBe('');
        });
    });

    describe('the page\'s words', () => {
        afterEach(() => {
            document.documentElement.removeAttribute('data-waiting-label');
        });

        it('takes the closest data-waiting-label: the button\'s, then its form\'s, then <html>\'s', () => {
            document.documentElement.dataset.waitingLabel = 'Loading';
            const cases = {
                '<button>Go</button>': 'Loading',
                '<form data-waiting-label="Uploading"><button>Go</button></form>': 'Uploading',
                '<form data-waiting-label="Uploading"><button data-waiting-label="Shortening">Go</button></form>': 'Shortening',
                '<form id="upload" data-waiting-label="Uploading"></form><button form="upload">Go</button>': 'Uploading',
            };

            for (const [markup, words] of Object.entries(cases)) {
                const go = button(markup);

                hold(go, 'request', {waitingLabel: true});

                expect(go.textContent).toBe(words);
                expect(go.dataset.labelBy).toBe('request');
            }
        });

        it('shows no words where the page prints none', () => {
            const go = button('<button>Go</button>');

            hold(go, 'request', {waitingLabel: true});

            expect(go.disabled).toBe(true);
            expect(go.innerHTML).toBe('Go');
            expect(go.hasAttribute('data-label-by')).toBe(false);
        });

        it('shows no words where the closest one is empty, though <html> has some', () => {
            document.documentElement.dataset.waitingLabel = 'Loading';
            const go = button('<form data-waiting-label=""><button>Go</button></form>');

            hold(go, 'request', {waitingLabel: true});

            expect(go.disabled).toBe(true);
            expect(go.innerHTML).toBe('Go');
            expect(go.hasAttribute('data-label-by')).toBe(false);
        });

        it('gives way to a label given with it', () => {
            document.documentElement.dataset.waitingLabel = 'Loading';
            const go = button('<button>Go</button>');

            hold(go, 'request', {label: 'Checking', waitingLabel: true});

            expect(go.textContent).toBe('Checking');
        });
    });
});

describe('a wait after a press', () => {
    // Globals first: the fake timers put back the performance object they faked.
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    // An answer within the second never flashes a ring: the press already said something is happening.
    it('shuts the button at once with its own label, and shows the ring and the words together after a second', () => {
        vi.useFakeTimers();
        const pay = button();

        hold(pay, 'report', {busy: true, label: 'Loading', afterPress: true});
        expect(pay.disabled).toBe(true);
        expect(plain(pay)).toEqual(['Pay', false, false]);

        vi.advanceTimersByTime(999);
        expect(plain(pay)).toEqual(['Pay', false, false]);

        vi.advanceTimersByTime(1);
        expect(pay.dataset.busyBy).toBe('report');
        expect(pay.textContent).toBe('Loading');
        expect(pay.dataset.labelBy).toBe('report');
    });

    it('shows nothing when it lets go within the second', () => {
        vi.useFakeTimers();
        const pay = button();
        hold(pay, 'report', {busy: true, waitingLabel: true, label: 'Loading', afterPress: true});

        vi.advanceTimersByTime(500);
        release(pay, 'report');
        vi.advanceTimersByTime(1000);

        expect(pay.disabled).toBe(false);
        expect(plain(pay)).toEqual(['Pay', false, false]);
    });

    // A script that words its progress holds again: the second keeps counting from the press.
    it('keeps the press\'s second when held again within it, showing the newest look', () => {
        vi.useFakeTimers();
        const pay = button();
        hold(pay, 'upload', {busy: true, label: 'Uploading', afterPress: true});

        vi.advanceTimersByTime(600);
        hold(pay, 'upload', {busy: true, label: 'Uploading 40%', afterPress: true});
        vi.advanceTimersByTime(400);

        expect(pay.textContent).toBe('Uploading 40%');
        expect(pay.dataset.busyBy).toBe('upload');
    });

    it('changes the look at once when held again after the second', () => {
        vi.useFakeTimers();
        const pay = button();
        hold(pay, 'upload', {busy: true, label: 'Uploading', afterPress: true});
        vi.advanceTimersByTime(1000);

        hold(pay, 'upload', {busy: true, label: 'Uploading 40%', afterPress: true});

        expect(pay.textContent).toBe('Uploading 40%');
    });

    it('drops the coming look when held again plainly within the second', () => {
        vi.useFakeTimers();
        const pay = button();
        hold(pay, 'report', {busy: true, label: 'Loading', afterPress: true});

        vi.advanceTimersByTime(500);
        hold(pay, 'report');
        vi.advanceTimersByTime(1000);

        expect(pay.disabled).toBe(true);
        expect(plain(pay)).toEqual(['Pay', false, false]);
    });

    // One press, one second: a report that hands the press on to the send keeps its deadline.
    it('gives another after-press wait held within the second the same deadline', () => {
        vi.useFakeTimers();
        const pay = button();
        hold(pay, 'report', {busy: true, label: 'Loading', afterPress: true});

        vi.advanceTimersByTime(600);
        hold(pay, 'sending', {busy: true, label: 'Loading', afterPress: true});
        expect(plain(pay)).toEqual(['Pay', false, false]);

        vi.advanceTimersByTime(400);
        expect(pay.dataset.busyBy).toBe('report sending');
        expect(pay.textContent).toBe('Loading');
    });

    it('shows another after-press wait at once once the press\'s second is over', () => {
        vi.useFakeTimers();
        const pay = button();
        hold(pay, 'report', {busy: true, label: 'Loading', afterPress: true});
        vi.advanceTimersByTime(1500);

        hold(pay, 'sending', {busy: true, label: 'Sending', afterPress: true});

        expect(pay.dataset.busyBy).toBe('report sending');
        expect(pay.textContent).toBe('Sending');
    });

    it('leaves another reason\'s ring and words as they are meanwhile', () => {
        vi.useFakeTimers();
        const pay = button();
        hold(pay, 'captcha', {busy: true, label: 'Checking'});

        hold(pay, 'report', {busy: true, label: 'Loading', afterPress: true});

        expect(pay.dataset.busyBy).toBe('captcha');
        expect(pay.textContent).toBe('Checking');
    });

    // A slice of hardened Firefox builds has no performance (null): the second runs on Date.now() there.
    it('counts the press\'s second without performance, and opens the button on release', () => {
        vi.useFakeTimers();
        vi.stubGlobal('performance', null);
        const pay = button();

        hold(pay, 'report', {busy: true, label: 'Loading', afterPress: true});
        expect(pay.disabled).toBe(true);

        vi.advanceTimersByTime(999);
        expect(plain(pay)).toEqual(['Pay', false, false]);

        vi.advanceTimersByTime(1);
        expect(pay.dataset.busyBy).toBe('report');
        expect(pay.textContent).toBe('Loading');

        release(pay, 'report');
        expect(pay.disabled).toBe(false);
        expect(plain(pay)).toEqual(['Pay', false, false]);
    });
});

describe('a release', () => {
    // The block comes off before the label goes back: a swap that throws leaves the button open, not shut for good.
    it('opens the button before it brings the label back', () => {
        const pay = button();
        hold(pay, 'captcha', {busy: true, label: 'Loading'});
        pay.replaceChildren = () => {
            throw new Error('a page script broke the swap');
        };

        expect(() => release(pay, 'captcha')).toThrow();

        expect(pay.disabled).toBe(false);
        expect(pay.hasAttribute('data-held-by')).toBe(false);
    });
});

describe('the status region', () => {
    it('says an in-page wait\'s words, and clears them when it lets go', () => {
        const [status, pay] = pageWithStatus('<button data-wait-for="ladder">Pay</button>');

        hold(pay, 'ladder', {label: 'Please wait'});
        expect(status.textContent).toBe('Please wait');

        release(pay, 'ladder');
        expect(status.textContent).toBe('');
    });

    it('says nothing for a hold the markup did not declare: a press\'s wait, as the send hold', () => {
        const [status, pay] = pageWithStatus('<button data-wait-for="ladder">Pay</button>');

        hold(pay, 'report', {busy: true, waitingLabel: true, label: 'Loading'});

        expect(status.textContent).toBe('');
    });

    it('says nothing for a wait without words', () => {
        const [status, pay] = pageWithStatus('<button data-wait-for="ladder">Pay</button>');

        hold(pay, 'ladder', {busy: true});

        expect(status.textContent).toBe('');
    });

    it('keeps what another wait said since', () => {
        const [status, pay, sign] = pageWithStatus('<button data-wait-for="ladder">Pay</button><button data-wait-for="captcha">Sign in</button>');
        hold(pay, 'ladder', {label: 'Please wait'});
        hold(sign!, 'captcha', {label: 'Checking'});

        release(pay, 'ladder');

        expect(status.textContent).toBe('Checking');
    });

    it('takes a reason\'s words back when it holds again without them', () => {
        const [status, pay] = pageWithStatus('<button data-wait-for="captcha">Pay</button>');
        hold(pay, 'captcha', {label: 'Checking'});

        hold(pay, 'captcha');

        expect(status.textContent).toBe('');
    });

    it('does without a region', () => {
        const pay = button();

        hold(pay, 'ladder', {label: 'Please wait'});
        release(pay, 'ladder');

        expect(pay.innerHTML).toBe('Pay');
    });
});

describe('say', () => {
    it('writes the words into the page\'s status region, as plain text', () => {
        const status = region();

        say('Your link is <b>ready</b>');

        expect(status.textContent).toBe('Your link is <b>ready</b>');
        expect(status.children).toHaveLength(0);
    });

    it('leaves the region as it is for empty words', () => {
        const status = region();
        say('Counting down');

        say('');

        expect(status.textContent).toBe('Counting down');
    });

    it('does without a region', () => {
        expect(() => say('Ready')).not.toThrow();
    });
});

describe('ready words, said with onceOpen', () => {
    it('says them at once, in place of the released reason\'s own words, when the release opens the button', () => {
        const [status, pay] = adoptedPage();
        hold(pay, 'ladder', {label: 'Please wait'});

        release(pay, 'ladder');
        onceOpen(pay, () => say('Your link is ready'));

        expect(pay.disabled).toBe(false);
        expect(status.textContent).toBe('Your link is ready');
    });

    it('waits while another reason still holds the button, and says them once it lets go', async () => {
        const [status, pay] = adoptedPage();
        hold(pay, 'ladder');
        hold(pay, 'captcha');

        release(pay, 'ladder');
        onceOpen(pay, () => say('Your link is ready'));
        await settled();
        expect(status.textContent).toBe('');

        release(pay, 'captcha');
        await settled();
        expect(status.textContent).toBe('Your link is ready');
    });
});

describe('onceOpen', () => {
    it('runs at once for a button no reason holds', () => {
        const pay = button();
        let runs = 0;

        onceOpen(pay, () => runs++);

        expect(runs).toBe(1);
    });

    it('waits for the last reason to let go, and runs once only', async () => {
        const pay = button();
        hold(pay, 'ladder');
        hold(pay, 'captcha');
        let runs = 0;

        onceOpen(pay, () => runs++);
        release(pay, 'ladder');
        await settled();
        expect(runs).toBe(0);

        release(pay, 'captcha');
        await settled();
        expect(runs).toBe(1);

        hold(pay, 'request');
        release(pay, 'request');
        await settled();
        expect(runs).toBe(1);
    });

    // Another copy of the package (a bundled one) or a hand-written script lets go through the attribute alone.
    it('hears a hold lifted by another copy', async () => {
        const pay = button('<button disabled data-held-by="ladder">Pay</button>');
        let runs = 0;

        onceOpen(pay, () => runs++);
        pay.removeAttribute('data-held-by');
        await settled();

        expect(runs).toBe(1);
    });

    it('never runs for a button that left the page', async () => {
        const pay = button();
        hold(pay, 'ladder');
        let runs = 0;

        onceOpen(pay, () => runs++);
        pay.remove();
        release(pay, 'ladder');
        await settled();

        onceOpen(pay, () => runs++);
        expect(runs).toBe(0);
    });
});

describe('declared', () => {
    it('finds the buttons and inputs declared to wait for the name, held or not', () => {
        document.body.innerHTML = '<button data-wait-for="ladder captcha">Get</button>'
            + '<input type="submit" data-held-by="ladder" data-wait-for="ladder">'
            + '<button data-wait-for="captcha">Pay</button><div data-wait-for="ladder"></div>';
        const [get, input] = document.querySelectorAll('button, input');

        expect(declared('ladder')).toEqual([get, input]);
    });

    it('looks only within the given root', () => {
        document.body.innerHTML = '<form><button data-wait-for="ladder">Get</button></form>'
            + '<button data-wait-for="ladder">Other</button>';
        const form = document.querySelector('form')!;

        expect(declared('ladder', form)).toEqual([form.querySelector('button')]);
    });

    it('finds none where nothing declares the name', () => {
        button('<button data-wait-for="captcha">Pay</button>');

        expect(declared('ladder')).toEqual([]);
    });
});
