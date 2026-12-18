import {afterEach, beforeAll, describe, expect, it, vi} from 'vitest';
import {installUiBehaviours, post} from '../src/index.js';
import {hold, release} from '../src/hold.js';

// The listeners sit on the document and outlive each test's markup: install once.
beforeAll(() => {
    installUiBehaviours();
});

afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
    document.documentElement.removeAttribute('data-waiting-label');
});

const refused = (): DOMException => new DOMException('The request is not allowed');

function submit(submitter: HTMLElement | null): boolean {
    const event = new SubmitEvent('submit', {bubbles: true, cancelable: true, submitter});

    document.querySelector('form')!.dispatchEvent(event);

    return !event.defaultPrevented;
}

// happy-dom's pageshow carries no persisted flag.
function showPage({persisted}: {persisted: boolean}): void {
    window.dispatchEvent(Object.assign(new Event('pageshow'), {persisted}));
}

/** Held on a guarded page, as installUiBehaviours() makes every page: aria-disabled, not native disabled. */
function shut(button: HTMLButtonElement | HTMLInputElement): boolean {
    return button.getAttribute('aria-disabled') === 'true' && !button.disabled;
}

/** Cancels the event: a press stopped on the page, a submit a script sends itself, a click the page refuses. */
function cancel(event: Event): void {
    event.preventDefault();
}

function click(target: Element, options: MouseEventInit = {}): MouseEvent {
    const event = new MouseEvent('click', {bubbles: true, cancelable: true, ...options});

    target.dispatchEvent(event);

    return event;
}

describe('installUiBehaviours', () => {
    it('guards the page\'s held buttons', () => {
        expect(document.documentElement.hasAttribute('data-hold-guard')).toBe(true);
    });

    it('adds no second set of listeners when called again', () => {
        installUiBehaviours();
        document.body.innerHTML = '<form data-confirm="Delete this ad?"><button>Delete</button></form>';
        const ask = vi.fn<() => boolean>(() => true);
        vi.stubGlobal('confirm', ask);

        submit(document.querySelector('button')!);

        expect(ask).toHaveBeenCalledTimes(1);
    });
});

describe('data-confirm', () => {
    it('asks the form\'s question for a button of its own, and only a yes submits', () => {
        document.body.innerHTML = '<form data-confirm="Delete this ad?"><button>Delete</button></form>';
        const button = document.querySelector('button')!;
        const ask = vi.fn<() => boolean>(() => false);
        vi.stubGlobal('confirm', ask);

        expect(submit(button)).toBe(false);
        expect(ask).toHaveBeenCalledWith('Delete this ad?');

        ask.mockReturnValue(true);
        expect(submit(button)).toBe(true);
    });

    it('asks the pressed button\'s question when buttons share a form', () => {
        // Pressed one after another on one page: a GET form, which the send's hold lets send again.
        document.body.innerHTML = `
            <form>
                <button formaction="/admin/withdrawals/5/approve" data-confirm="Approve withdrawal #5?">Approve</button>
                <button formaction="/admin/withdrawals/5/complete" data-confirm="Complete withdrawal #5?">Complete</button>
                <button formaction="/admin/withdrawals/5/return">Return</button>
            </form>`;
        const [approve, complete, unguarded] = [...document.querySelectorAll('button')] as [HTMLButtonElement, HTMLButtonElement, HTMLButtonElement];
        const ask = vi.fn<() => boolean>(() => false);
        vi.stubGlobal('confirm', ask);

        expect(submit(complete)).toBe(false);
        expect(ask).toHaveBeenLastCalledWith('Complete withdrawal #5?');

        ask.mockReturnValue(true);
        expect(submit(approve)).toBe(true);
        expect(ask).toHaveBeenLastCalledWith('Approve withdrawal #5?');

        ask.mockClear();
        expect(submit(unguarded)).toBe(true);
        expect(ask).not.toHaveBeenCalled();
    });

    it('does not ask about a submit the page already stopped', () => {
        document.body.innerHTML = '<form data-confirm="Delete this ad?"><button>Delete</button></form>';
        document.querySelector('form')!.addEventListener('submit', (event) => event.preventDefault());
        const ask = vi.fn<() => boolean>(() => true);
        vi.stubGlobal('confirm', ask);

        submit(document.querySelector('button')!);

        expect(ask).not.toHaveBeenCalled();
    });
});

/** A press by the visitor: only the browser makes a trusted click, which happy-dom never marks. */
function press(button: HTMLButtonElement): void {
    button.addEventListener('click', (event) => event.preventDefault(), {once: true});
    button.dispatchEvent(Object.defineProperty(
        new MouseEvent('click', {bubbles: true, cancelable: true}), 'isTrusted', {value: true},
    ));
}

/** A tracker's report on the visitor's press: held after the press, then let go `ms` later. */
function report(button: HTMLButtonElement, ms: number): void {
    press(button);
    hold(button, 'report', {busy: true, waitingLabel: true, afterPress: true});
    vi.advanceTimersByTime(ms);
    release(button, 'report');
}

// A field named "method" or "target" hides form.method and form.target in a browser (happy-dom does not, so the test
// puts the field there by hand).
function shadow(form: HTMLFormElement, name: string): void {
    Object.defineProperty(form, name, {value: form.elements.namedItem(name)});
}

describe('the send hold', () => {
    // The form data is built after the submit event: the buttons are held one task later, so the pressed one's name
    // and value still go.
    it('sends the form once, keeping the pressed button\'s value, and holds its buttons a task later', () => {
        vi.useFakeTimers();
        document.body.innerHTML = '<form method="post"><button name="gateway" value="balance">Pay</button></form>';
        const button = document.querySelector('button')!;

        expect(submit(button)).toBe(true);
        expect(document.querySelector('form')!.hasAttribute('data-submitting')).toBe(true);
        expect(shut(button)).toBe(false);
        expect(submit(button)).toBe(false);

        vi.runAllTimers();
        expect(shut(button)).toBe(true);
    });

    it('sends again once the page comes back from the back-forward cache, but not on a fresh show', () => {
        vi.useFakeTimers();
        document.body.innerHTML = '<form method="post"><button>Pay</button></form>';
        const button = document.querySelector('button')!;
        submit(button);
        vi.runAllTimers();

        showPage({persisted: false});
        expect(submit(button)).toBe(false);
        expect(shut(button)).toBe(true);

        showPage({persisted: true});
        expect(shut(button)).toBe(false);
        expect(submit(button)).toBe(true);
    });

    it('leaves a submit the confirm refused unsent, so the next one goes', () => {
        document.body.innerHTML = '<form method="post" data-confirm="Cancel your plan?"><button>Cancel</button></form>';
        const button = document.querySelector('button')!;
        const ask = vi.fn<() => boolean>(() => false);
        vi.stubGlobal('confirm', ask);

        expect(submit(button)).toBe(false);
        ask.mockReturnValue(true);
        expect(submit(button)).toBe(true);
        expect(submit(button)).toBe(false);
    });

    // 2.0: the pressed button works (it sends), so it shows the ring beside its words; the others are only shut.
    it('holds every submit button and gives the pressed one the ring and the page\'s waiting words', () => {
        vi.useFakeTimers();
        document.documentElement.dataset.waitingLabel = 'Loading';
        document.body.innerHTML = '<form><button>Pay by card</button><button>Pay with balance</button></form>';
        const [card, balance] = [...document.querySelectorAll('button')] as [HTMLButtonElement, HTMLButtonElement];

        submit(balance);
        vi.runAllTimers();

        expect([shut(card), shut(balance)]).toEqual([true, true]);
        expect(balance.textContent).toBe('Loading');
        expect(card.innerHTML).toBe('Pay by card');
        expect([card.hasAttribute('data-busy-by'), balance.dataset.busyBy]).toEqual([false, 'sending']);
    });

    // A send answered within the second (the next page loads) never flashes a ring or words.
    it('shuts the pressed button at once with its own label, and shows the ring and the words together a second later', () => {
        vi.useFakeTimers();
        document.documentElement.dataset.waitingLabel = 'Loading';
        document.body.innerHTML = '<form><button>Pay</button></form>';
        const button = document.querySelector('button')!;
        submit(button);

        vi.advanceTimersByTime(999);
        expect(shut(button)).toBe(true);
        expect([button.innerHTML, button.hasAttribute('data-busy-by')]).toEqual(['Pay', false]);

        vi.advanceTimersByTime(1);
        expect([button.textContent, button.dataset.busyBy]).toEqual(['Loading', 'sending']);
    });

    // A tracker's report holds the press first, lets go and sends it again (VHit): the second counts from the visitor's
    // press, not from each wait, so the send never shuts the button with its own label for a second time.
    describe('after a report that hands the press on', () => {
        it('shows the send\'s ring and words at once when the report outlasted the second', () => {
            vi.useFakeTimers();
            document.documentElement.dataset.waitingLabel = 'Loading';
            document.body.innerHTML = '<form><button>Get link</button></form>';
            const button = document.querySelector('button')!;
            report(button, 1500);

            submit(button);
            vi.advanceTimersByTime(1);

            expect(shut(button)).toBe(true);
            expect([button.textContent, button.dataset.busyBy]).toEqual(['Loading', 'sending']);
        });

        it('shows them at the end of the press\'s second when the report came back within it', () => {
            vi.useFakeTimers();
            document.documentElement.dataset.waitingLabel = 'Loading';
            document.body.innerHTML = '<form><button>Get link</button></form>';
            const button = document.querySelector('button')!;
            report(button, 300);
            submit(button);

            vi.advanceTimersByTime(699);
            expect([button.innerHTML, button.hasAttribute('data-busy-by')]).toEqual(['Get link', false]);

            vi.advanceTimersByTime(1);
            expect([button.textContent, button.dataset.busyBy]).toEqual(['Loading', 'sending']);
        });

        // VHit sends the press on with el.click() once its report is back: a script's click, never the visitor's.
        it('does not count a new second from the report\'s own click that sends the press on', () => {
            vi.useFakeTimers();
            document.documentElement.dataset.waitingLabel = 'Loading';
            document.body.innerHTML = '<form><button>Get link</button></form>';
            const button = document.querySelector('button')!;
            report(button, 300);
            button.addEventListener('click', (event) => event.preventDefault(), {once: true});
            button.click();
            submit(button);

            vi.advanceTimersByTime(700);
            expect([button.textContent, button.dataset.busyBy]).toEqual(['Loading', 'sending']);
        });

        it('counts a new second from a new press', () => {
            vi.useFakeTimers();
            document.documentElement.dataset.waitingLabel = 'Loading';
            document.body.innerHTML = '<form><button>Get link</button></form>';
            const button = document.querySelector('button')!;
            report(button, 300);
            vi.advanceTimersByTime(5000);

            press(button);
            submit(button);
            vi.advanceTimersByTime(999);
            expect([button.innerHTML, button.hasAttribute('data-busy-by')]).toEqual(['Get link', false]);

            vi.advanceTimersByTime(1);
            expect(button.dataset.busyBy).toBe('sending');
        });
    });

    // confirm() blocks the page while the visitor reads it: the OK, not the first click, is the press the second counts
    // from, so a send answered soon after it flashes nothing.
    it('counts the second from the confirm\'s OK, not from the press that asked it', () => {
        vi.useFakeTimers();
        document.documentElement.dataset.waitingLabel = 'Loading';
        document.body.innerHTML = '<form data-confirm="Delete this ad?"><button>Delete</button></form>';
        const button = document.querySelector('button')!;
        vi.stubGlobal('confirm', () => {
            vi.advanceTimersByTime(4000);

            return true;
        });
        button.addEventListener('click', (event) => event.preventDefault(), {once: true});
        button.dispatchEvent(Object.defineProperty(
            new MouseEvent('click', {bubbles: true, cancelable: true}), 'isTrusted', {value: true},
        ));
        submit(button);

        vi.advanceTimersByTime(999);
        expect([shut(button), button.innerHTML, button.hasAttribute('data-busy-by')]).toEqual([true, 'Delete', false]);

        vi.advanceTimersByTime(1);
        expect([button.textContent, button.dataset.busyBy]).toEqual(['Loading', 'sending']);
        vi.unstubAllGlobals();
    });

    it('takes the ring and the words away on a back-forward-cache return, within the second or after it', () => {
        vi.useFakeTimers();
        document.documentElement.dataset.waitingLabel = 'Loading';
        document.body.innerHTML = '<form><button>Pay</button></form><form><button>Save</button></form>';
        const [pay, save] = [...document.querySelectorAll('button')] as [HTMLButtonElement, HTMLButtonElement];
        submit(pay);
        vi.advanceTimersByTime(1000);
        save.form!.dispatchEvent(new SubmitEvent('submit', {bubbles: true, cancelable: true, submitter: save}));
        vi.advanceTimersByTime(500);

        showPage({persisted: true});
        vi.advanceTimersByTime(1000);

        for (const button of [pay, save]) {
            expect(shut(button)).toBe(false);
            expect(button.hasAttribute('data-busy-by')).toBe(false);
            expect(button.hasAttribute('data-label-by')).toBe(false);
        }
        expect([pay.innerHTML, save.innerHTML]).toEqual(['Pay', 'Save']);
    });

    it('brings the label back on a back-forward-cache return', () => {
        vi.useFakeTimers();
        document.documentElement.dataset.waitingLabel = 'Loading';
        document.body.innerHTML = '<form><button>Pay <small>$5</small></button></form>';
        const button = document.querySelector('button')!;
        submit(button);
        vi.runAllTimers();

        showPage({persisted: true});

        expect(button.innerHTML).toBe('Pay <small>$5</small>');
    });

    it('leaves a button that was already disabled as it was, through the return too', () => {
        vi.useFakeTimers();
        document.body.innerHTML = '<form><button disabled>Short</button><button>Pay</button></form>';
        const [short, pay] = [...document.querySelectorAll('button')] as [HTMLButtonElement, HTMLButtonElement];
        submit(pay);
        vi.runAllTimers();

        showPage({persisted: true});

        expect(short.disabled).toBe(true);
        expect(short.hasAttribute('aria-disabled')).toBe(false);
        expect(short.hasAttribute('data-held-by')).toBe(false);
        expect(shut(pay)).toBe(false);
    });

    it('leaves the button idle when the confirm refuses the submit', () => {
        vi.useFakeTimers();
        document.body.innerHTML = '<form data-confirm="Cancel your plan?"><button>Cancel</button></form>';
        vi.stubGlobal('confirm', () => false);

        submit(document.querySelector('button')!);
        vi.runAllTimers();

        expect(shut(document.querySelector('button')!)).toBe(false);
    });

    it('releases a button outside the form with data-submitting on a back-forward-cache return', () => {
        vi.useFakeTimers();
        document.body.innerHTML = '<form id="pay"></form><button form="pay" data-waiting-label="Loading">Pay</button>';
        const button = document.querySelector('button')!;
        submit(button);
        vi.runAllTimers();
        expect(shut(button)).toBe(true);
        expect(button.textContent).toBe('Loading');

        showPage({persisted: true});

        expect(shut(button)).toBe(false);
        expect(button.innerHTML).toBe('Pay');
        expect(document.querySelector('form')!.hasAttribute('data-submitting')).toBe(false);
    });

    it('keeps another waiter\'s hold through the return', () => {
        vi.useFakeTimers();
        document.body.innerHTML = '<form><button>Pay</button></form>';
        const button = document.querySelector('button')!;
        submit(button);
        vi.runAllTimers();
        button.dataset.heldBy += ' captcha';

        showPage({persisted: true});

        expect(shut(button)).toBe(true);
        expect(button.dataset.heldBy).toBe('captcha');
    });

    it('holds every form, with or without', () => {
        vi.useFakeTimers();
        document.body.innerHTML = '<form method="post"><button>Sign in</button></form>';
        const button = document.querySelector('button')!;

        expect(submit(button)).toBe(true);
        expect(submit(button)).toBe(false);
        vi.runAllTimers();

        expect(shut(button)).toBe(true);
    });

    it('lets a send whose answer keeps the page (a download) go after 5 seconds, marked on the form or the button', () => {
        vi.useFakeTimers();
        document.documentElement.dataset.waitingLabel = 'Loading';

        for (const markup of ['<form method="post" data-submit-keeps-page><button>Download</button></form>', '<form method="post"><button data-submit-keeps-page>Download</button></form>']) {
            document.body.innerHTML = markup;
            const button = document.querySelector('button')!;

            expect(submit(button)).toBe(true);
            expect(submit(button)).toBe(false);
            vi.advanceTimersByTime(4_999);
            expect(shut(button)).toBe(true);
            expect(button.textContent).toBe('Loading');

            vi.advanceTimersByTime(1);
            expect(shut(button)).toBe(false);
            expect(button.innerHTML).toBe('Download');
            expect(document.querySelector('form')!.hasAttribute('data-submitting')).toBe(false);
            expect(submit(button)).toBe(true);
        }
    });

    it('keeps a button another waiter holds shut when a kept page\'s send lets go', () => {
        vi.useFakeTimers();
        document.body.innerHTML = '<form method="post" data-submit-keeps-page><button>Download</button></form>';
        const button = document.querySelector('button')!;
        submit(button);
        vi.advanceTimersByTime(0);
        hold(button, 'captcha');

        vi.advanceTimersByTime(5_000);

        expect(shut(button)).toBe(true);
        expect(button.dataset.heldBy).toBe('captcha');
    });

    // A press that left, then Back within 5 s: the first press's timer must not open the second one's button early.
    it('drops a kept page\'s pending let-go when the page comes back from the back-forward cache', () => {
        vi.useFakeTimers();
        document.body.innerHTML = '<form method="post" data-submit-keeps-page><button>Download</button></form>';
        const button = document.querySelector('button')!;
        submit(button);
        vi.advanceTimersByTime(3_000);
        showPage({persisted: true});
        submit(button);

        vi.advanceTimersByTime(2_500);
        expect(shut(button)).toBe(true);

        vi.advanceTimersByTime(2_500);
        expect(shut(button)).toBe(false);
    });

    // A browser leaves image buttons out of form.elements (happy-dom keeps them): the test takes them out as a browser does.
    it('holds an image submit button, which form.elements leaves out', () => {
        vi.useFakeTimers();
        document.body.innerHTML = '<form method="post"><button>Pay</button><input type="image" src="go.png" alt="Go"></form>';
        const form = document.querySelector('form')!;
        Object.defineProperty(form, 'elements', {value: [...form.elements].filter((element) => !(element instanceof HTMLInputElement && element.type === 'image'))});

        submit(document.querySelector('button')!);
        vi.runAllTimers();

        expect(shut(document.querySelector('input')!)).toBe(true);
    });

    // Disabled by its fieldset, the page's: never held, so never opened by the send's let-go. happy-dom does not apply a
    // disabled fieldset to :disabled; the test makes the button match as a browser does.
    it('leaves a button its fieldset disables to the page', () => {
        vi.useFakeTimers();
        document.body.innerHTML = '<form method="post"><button>Save</button><fieldset disabled><button>Pay</button></fieldset></form>';
        const [save, pay] = [...document.querySelectorAll('button')] as [HTMLButtonElement, HTMLButtonElement];
        const matches = pay.matches.bind(pay);
        vi.spyOn(pay, 'matches').mockImplementation((selector: string) => selector === ':disabled' || matches(selector));

        submit(save);
        vi.runAllTimers();

        expect(shut(save)).toBe(true);
        expect(pay.hasAttribute('data-held-by')).toBe(false);
    });

    // requestSubmit() with no button (data-submit-on-change, a script): the form's first button shows the words.
    it('gives the form\'s first submit button the ring and the words on a send with no submitter', () => {
        vi.useFakeTimers();
        document.documentElement.dataset.waitingLabel = 'Loading';
        document.body.innerHTML = '<form method="post"><button>Save</button><button name="draft">Draft</button></form>';
        const [save, draft] = [...document.querySelectorAll('button')] as [HTMLButtonElement, HTMLButtonElement];

        submit(null);
        vi.runAllTimers();

        expect(save.textContent).toBe('Loading');
        expect(save.dataset.busyBy).toBe('sending');
        expect(shut(draft)).toBe(true);
        expect(draft.innerHTML).toBe('Draft');
        expect(draft.hasAttribute('data-busy-by')).toBe(false);
    });

    // 0.13 dropped the opt-out: data-submit-keeps-page is how a send lets go.
    it('holds a form still marked data-no-submit-hold like any other', () => {
        vi.useFakeTimers();
        document.body.innerHTML = '<form method="post" data-no-submit-hold><button>Download</button></form>';
        const button = document.querySelector('button')!;

        expect(submit(button)).toBe(true);
        expect(submit(button)).toBe(false);
        vi.runAllTimers();

        expect(shut(button)).toBe(true);
    });

    it('leaves a submit that opens another tab alone, by the form\'s target or the button\'s', () => {
        vi.useFakeTimers();

        for (const markup of ['<form target="_blank"><button>Open</button></form>', '<form><button formtarget="_blank">Open</button></form>']) {
            document.body.innerHTML = markup;
            const button = document.querySelector('button')!;

            expect(submit(button)).toBe(true);
            expect(submit(button)).toBe(true);
            vi.runAllTimers();
            expect(shut(button)).toBe(false);
        }
    });

    it('leaves a dialog\'s own form alone, by its method or the button\'s', () => {
        vi.useFakeTimers();

        for (const markup of ['<form method="dialog"><button>Close</button></form>', '<form><button formmethod="dialog">Close</button></form>']) {
            document.body.innerHTML = markup;
            const button = document.querySelector('button')!;

            submit(button);
            expect(submit(button)).toBe(true);
            vi.runAllTimers();
            expect(shut(button)).toBe(false);
        }
    });

    // A GET form only loads a page: the latest search wins, as the browser has it (a sort select sends on each arrow key).
    it('holds a GET form\'s buttons but lets a newer submit through', () => {
        vi.useFakeTimers();
        document.body.innerHTML = '<form method="get"><input name="q"><button>Search</button></form>';
        const button = document.querySelector('button')!;

        expect(submit(button)).toBe(true);
        expect(submit(null)).toBe(true);
        vi.runAllTimers();

        expect(shut(button)).toBe(true);
    });

    // Chrome opens a Cmd, Ctrl or Shift press's answer in another tab or window: this page stays.
    it('leaves a press with a modifier key alone, which opens another tab', () => {
        vi.useFakeTimers();
        document.body.innerHTML = '<form method="post"><button>Filter</button></form>';
        let button = document.querySelector('button')!;
        // Stops the press here; the submit it would start is sent below.
        window.addEventListener('click', cancel);

        for (const key of ['metaKey', 'ctrlKey', 'shiftKey'] as const) {
            button.dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true, [key]: true}));
            expect(submit(button)).toBe(true);
        }
        vi.runAllTimers();
        window.removeEventListener('click', cancel);

        expect(shut(button)).toBe(false);

        // A press on the button's icon or label is the button's.
        document.body.innerHTML = '<form method="post"><button><span>Filter</span></button></form>';
        const labelled = document.querySelector('button')!;
        window.addEventListener('click', cancel);
        document.querySelector('span')!.dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true, metaKey: true}));
        window.removeEventListener('click', cancel);
        submit(labelled);
        vi.runAllTimers();
        expect(shut(labelled)).toBe(false);

        // A plain press afterwards is held as ever.
        document.body.innerHTML = '<form method="post"><button>Filter</button></form>';
        button = document.querySelector('button')!;
        button.dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true}));
        submit(button);
        vi.runAllTimers();
        expect(shut(button)).toBe(true);
    });

    // The attributes say what the form does, past a field that shadows form.method or form.target.
    it('reads the form\'s method and target from its attributes, past a field of that name', () => {
        vi.useFakeTimers();

        document.body.innerHTML = '<form method="get"><select name="method"></select><button>Show</button></form>';
        shadow(document.querySelector('form')!, 'method');
        submit(document.querySelector('button')!);
        expect(submit(null)).toBe(true);

        for (const [markup, name] of [['<form method="dialog"><input name="method"><button>Close</button></form>', 'method'], ['<form method="post" target="_blank"><input name="target"><button>Open</button></form>', 'target']] as const) {
            document.body.innerHTML = markup;
            shadow(document.querySelector('form')!, name);
            const button = document.querySelector('button')!;

            submit(button);
            expect(submit(button)).toBe(true);
            vi.runAllTimers();
            expect(shut(button)).toBe(false);
        }
    });

    it('lets go of a submit a later listener cancelled, which a script sends itself', () => {
        vi.useFakeTimers();
        document.body.innerHTML = '<form><button>Shorten</button></form>';
        const button = document.querySelector('button')!;
        // A page script's listener on the document, added after installUiBehaviours(), that sends the form itself.
        document.addEventListener('submit', cancel);

        submit(button);
        vi.runAllTimers();
        document.removeEventListener('submit', cancel);

        expect(shut(button)).toBe(false);
        expect(document.querySelector('form')!.hasAttribute('data-submitting')).toBe(false);
        expect(submit(button)).toBe(true);
    });

    // The page is on its way out, and the browser shows its own progress: nothing is said.
    it('says nothing in the status region', () => {
        vi.useFakeTimers();
        document.documentElement.dataset.waitingLabel = 'Loading';
        document.body.innerHTML = '<p role="status" data-hold-status></p><form method="post"><button>Pay</button></form>';

        submit(document.querySelector('button')!);
        vi.runAllTimers();

        expect(document.querySelector('button')!.textContent).toBe('Loading');
        expect(document.querySelector('[data-hold-status]')!.textContent).toBe('');
    });
});

function change(box: Element): void {
    box.dispatchEvent(new Event('change', {bubbles: true}));
}

function renderRows(): {all: HTMLInputElement; rows: HTMLInputElement[]; locked: HTMLInputElement; other: HTMLInputElement} {
    document.body.innerHTML = `
        <input type="checkbox" data-check-all="ids[]">
        <input type="checkbox" name="ids[]">
        <input type="checkbox" name="ids[]" checked>
        <input type="checkbox" name="ids[]" disabled>
        <input type="checkbox" name="exclude[]">`;

    return {
        all: document.querySelector<HTMLInputElement>('[data-check-all]')!,
        rows: [...document.querySelectorAll<HTMLInputElement>('input[name="ids[]"]:not([disabled])')],
        locked: document.querySelector<HTMLInputElement>('input[disabled]')!,
        other: document.querySelector<HTMLInputElement>('input[name="exclude[]"]')!,
    };
}

describe('data-check-all', () => {
    it('ticks and unticks every row it names to match the header box, and nothing else', () => {
        const {all, rows, locked, other} = renderRows();

        all.checked = true;
        change(all);
        expect(rows.map((box) => box.checked)).toEqual([true, true]);
        expect(locked.checked).toBe(false);
        expect(other.checked).toBe(false);

        all.checked = false;
        change(all);
        expect(rows.map((box) => box.checked)).toEqual([false, false]);
    });

    it('follows the rows: checked when all are, indeterminate when some are', () => {
        const {all, rows} = renderRows();

        change(rows[1]!);
        expect([all.checked, all.indeterminate]).toEqual([false, true]);

        rows[0]!.checked = true;
        change(rows[0]!);
        expect([all.checked, all.indeterminate]).toEqual([true, false]);

        rows[0]!.checked = false;
        rows[1]!.checked = false;
        change(rows[1]!);
        expect([all.checked, all.indeterminate]).toEqual([false, false]);
    });

    it('leaves the header alone when another group changes', () => {
        const {all, other} = renderRows();

        other.checked = true;
        change(other);

        expect([all.checked, all.indeterminate]).toEqual([false, false]);
    });
});

/** A mouse button let go on the field; tells whether nothing cancelled it. */
function mouseUp(field: Element): boolean {
    return field.dispatchEvent(new MouseEvent('mouseup', {bubbles: true, cancelable: true}));
}

describe('data-autoselect', () => {
    it('selects the whole value of an input or a textarea on a click', () => {
        document.body.innerHTML = `
            <input type="text" value="https://exe.io/abcd" readonly data-autoselect>
            <textarea readonly data-autoselect>https://exe.io/a</textarea>`;

        for (const field of document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-autoselect]')) {
            field.click();

            expect([field.selectionStart, field.selectionEnd]).toEqual([0, field.value.length]);
        }
    });

    // As showModal() focuses a reopened dialog's autofocus field: typing then replaces the marker, not prefixes it.
    it('selects the whole value when a script focuses the field', () => {
        document.body.innerHTML = `
            <input type="password" value="marker-1f3a" data-autoselect>
            <textarea data-autoselect>https://exe.io/a</textarea>`;

        for (const field of document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-autoselect]')) {
            field.setSelectionRange(0, 0);
            field.focus();

            expect([field.selectionStart, field.selectionEnd]).toEqual([0, field.value.length]);
        }
    });

    // Chromium gives the field focus again, with a focusin, as its window or tab comes back: what was typed stays.
    it('leaves the text as it was when the window comes back to the field', () => {
        document.body.innerHTML = '<input type="password" value="marker-1f3a" data-autoselect>';
        const field = document.querySelector('input')!;

        field.focus();
        field.value = 'new';
        field.setSelectionRange(3, 3);
        window.dispatchEvent(new FocusEvent('blur'));
        field.dispatchEvent(new FocusEvent('focusin', {bubbles: true}));

        expect([field.selectionStart, field.selectionEnd]).toEqual([3, 3]);

        field.blur();
        field.focus();

        expect([field.selectionStart, field.selectionEnd]).toEqual([0, 3]);
    });

    // WebKit's release would collapse focusin's selection to a caret after the click.
    it('cancels the mouseup on the field, and only there', () => {
        document.body.innerHTML = `
            <input type="text" value="https://exe.io/abcd" readonly data-autoselect>
            <input type="text" value="plain">`;
        const [autoselected, plain] = [...document.querySelectorAll('input')] as [HTMLInputElement, HTMLInputElement];

        expect([mouseUp(autoselected), mouseUp(plain)]).toEqual([false, true]);
    });
});

function renderCopyField(): {input: HTMLInputElement; button: HTMLButtonElement} {
    vi.useFakeTimers();
    document.body.innerHTML = `
        <input id="copy-1" type="text" value="https://exe.io/abcd" readonly data-autoselect>
        <button type="button" data-copy="copy-1"><span>Copy</span><span>Copied</span></button>`;

    return {
        input: document.querySelector('input')!,
        button: document.querySelector('button')!,
    };
}

/** Clicks a copy button and lets the clipboard answer. */
async function copyWith(button: HTMLElement): Promise<void> {
    button.click();
    await vi.advanceTimersByTimeAsync(0);
}

describe('data-copy', () => {
    it('marks the button copied for 1.5 seconds, and a second copy restarts them', async () => {
        const {button} = renderCopyField();
        const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);

        // Clicked on the label, as a mouse does, not on the button itself.
        await copyWith(button.querySelector('span')!);
        expect(write).toHaveBeenCalledWith('https://exe.io/abcd');
        expect(button.hasAttribute('data-copied')).toBe(true);

        await vi.advanceTimersByTimeAsync(1_000);
        button.click();
        await vi.advanceTimersByTimeAsync(1_000);
        expect(button.hasAttribute('data-copied')).toBe(true);

        await vi.advanceTimersByTimeAsync(500);
        expect(button.hasAttribute('data-copied')).toBe(false);
    });

    it('selects the value when the browser refuses, and drops a stale copied mark', async () => {
        const {input, button} = renderCopyField();
        const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);

        await copyWith(button);
        expect(button.hasAttribute('data-copied')).toBe(true);

        write.mockRejectedValue(refused());
        await copyWith(button);

        expect(button.hasAttribute('data-copied')).toBe(false);
        expect(button.hasAttribute('data-copy-failed')).toBe(true);
        expect(document.activeElement).toBe(input);
        expect([input.selectionStart, input.selectionEnd]).toEqual([0, input.value.length]);
    });

    it('marks a refusal and selects the value where the page has no clipboard, as on plain http', async () => {
        const {input, button} = renderCopyField();
        vi.stubGlobal('navigator', {});

        await copyWith(button);

        expect(button.hasAttribute('data-copy-failed')).toBe(true);
        expect(document.activeElement).toBe(input);
        expect([input.selectionStart, input.selectionEnd]).toEqual([0, input.value.length]);
    });

    it('marks a refusal for 1.5 seconds, restarts them on a second one, and a copy that works replaces it', async () => {
        const {button} = renderCopyField();
        const write = vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(refused());

        button.click();
        await vi.advanceTimersByTimeAsync(1_000);
        expect(button.hasAttribute('data-copy-failed')).toBe(true);

        button.click();
        await vi.advanceTimersByTimeAsync(1_000);
        expect(button.hasAttribute('data-copy-failed')).toBe(true);

        await vi.advanceTimersByTimeAsync(500);
        expect(button.hasAttribute('data-copy-failed')).toBe(false);

        button.click();
        await vi.advanceTimersByTimeAsync(1_000);
        write.mockResolvedValue(undefined);
        await copyWith(button);
        expect(button.hasAttribute('data-copy-failed')).toBe(false);
        expect(button.hasAttribute('data-copied')).toBe(true);

        // Past the refusal's 1.5 seconds: its timer was cleared and cannot end the copied mark early.
        await vi.advanceTimersByTimeAsync(1_000);
        expect(button.hasAttribute('data-copied')).toBe(true);

        await vi.advanceTimersByTimeAsync(500);
        expect(button.hasAttribute('data-copied')).toBe(false);
    });

    it('copies what a textarea holds now', async () => {
        vi.useFakeTimers();
        document.body.innerHTML = `
            <textarea id="all-links" readonly></textarea>
            <button type="button" data-copy="all-links">Copy</button>`;
        document.querySelector('textarea')!.value = 'https://exe.io/a\nhttps://exe.io/b';
        const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);

        await copyWith(document.querySelector('button')!);

        expect(write).toHaveBeenCalledWith('https://exe.io/a\nhttps://exe.io/b');
    });

    it('copies the text a <pre> shows, and selects it when the browser refuses', async () => {
        vi.useFakeTimers();
        document.body.innerHTML = `
            <pre id="fps-code"><code>&lt;script src="https://exe.io/js/full-page-script.js"&gt;&lt;/script&gt;</code></pre>
            <button type="button" data-copy="fps-code">Copy</button>`;
        const pre = document.querySelector('pre')!;
        const button = document.querySelector('button')!;
        const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);

        await copyWith(button);
        expect(write).toHaveBeenCalledWith('<script src="https://exe.io/js/full-page-script.js"></script>');
        expect(button.hasAttribute('data-copied')).toBe(true);

        write.mockRejectedValue(refused());
        await copyWith(button);

        expect(button.hasAttribute('data-copied')).toBe(false);
        expect(getSelection()?.anchorNode).toBe(pre);
    });

    it('copies the text without the whitespace around it', async () => {
        vi.useFakeTimers();
        document.body.innerHTML = `
            <p id="code">
                ABCD-1234
            </p>
            <button type="button" data-copy="code">Copy</button>`;
        const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);

        await copyWith(document.querySelector('button')!);

        expect(write).toHaveBeenCalledWith('ABCD-1234');
    });

    it('copies the source\'s data-copy-value over the text grouped for reading', async () => {
        vi.useFakeTimers();
        document.body.innerHTML = `
            <code id="setup-key" data-copy-value="JBSWY3DPEHPK3PXP">JBSW Y3DP EHPK 3PXP</code>
            <button type="button" data-copy="setup-key">Copy</button>`;
        const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);

        await copyWith(document.querySelector('button')!);

        expect(write).toHaveBeenCalledWith('JBSWY3DPEHPK3PXP');
    });

    it('copies nothing when the page cancels the click, nor when the source is missing', async () => {
        const {button} = renderCopyField();
        const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
        button.addEventListener('click', cancel);

        await copyWith(button);
        expect(write).not.toHaveBeenCalled();
        expect(button.hasAttribute('data-copied')).toBe(false);

        button.removeEventListener('click', cancel);
        button.dataset.copy = 'gone';
        await copyWith(button);
        expect(write).not.toHaveBeenCalled();
    });
});

function renderCopyStatus(): {button: HTMLButtonElement; status: HTMLElement} {
    vi.useFakeTimers();
    document.body.innerHTML = `
        <input id="short-url" type="text" value="https://exe.io/abcd" readonly>
        <button type="button" data-copy="short-url" data-copy-status="copy-status">Copy</button>
        <p id="copy-status" role="status" data-copied-text="Link copied" data-copy-failed-text="Copy blocked: copy the selected link by hand"></p>`;

    return {
        button: document.querySelector('button')!,
        status: document.querySelector<HTMLElement>('[role="status"]')!,
    };
}

describe('data-copy-status', () => {
    it('says the copy in its live region while the button is marked, emptied at the click so a second copy is said again', async () => {
        const {button, status} = renderCopyStatus();
        vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);

        await copyWith(button);
        expect(status.textContent).toBe('Link copied');

        button.click();
        expect(status.textContent).toBe('');

        await vi.advanceTimersByTimeAsync(0);
        expect(status.textContent).toBe('Link copied');

        await vi.advanceTimersByTimeAsync(1_500);
        expect(button.hasAttribute('data-copied')).toBe(false);
        expect(status.textContent).toBe('');
    });

    it('says a refusal in the region\'s words for it, and nothing for a result it has no words for', async () => {
        const {button, status} = renderCopyStatus();
        const write = vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(refused());

        await copyWith(button);
        expect(status.textContent).toBe('Copy blocked: copy the selected link by hand');

        delete status.dataset.copiedText;
        write.mockResolvedValue(undefined);
        await copyWith(button);
        expect(status.textContent).toBe('');
    });

    it('leaves words the page wrote in the region since', async () => {
        const {button, status} = renderCopyStatus();
        vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);

        await copyWith(button);
        expect(status.textContent).toBe('Link copied');

        status.textContent = 'Your short link is ready';
        await vi.advanceTimersByTimeAsync(1_500);
        expect(status.textContent).toBe('Your short link is ready');
    });
});

describe('data-submit-on-change', () => {
    it('sends the form of a select or a box it marks, through the form\'s submit event', () => {
        document.body.innerHTML = `
            <form>
                <select name="sort" data-submit-on-change>
                    <option value="newest">Newest</option>
                    <option value="oldest">Oldest</option>
                </select>
                <input type="checkbox" name="mine" value="1" data-submit-on-change>
                <input name="q">
            </form>`;
        const sent = vi.fn<(event: SubmitEvent) => void>((event) => event.preventDefault());
        document.querySelector('form')!.addEventListener('submit', sent);

        change(document.querySelector('select')!);
        expect(sent).toHaveBeenCalledOnce();

        document.querySelector<HTMLInputElement>('[name="mine"]')!.click();
        expect(sent).toHaveBeenCalledTimes(2);

        change(document.querySelector('[name="q"]')!);
        expect(sent).toHaveBeenCalledTimes(2);
    });
});

const dialog = (id: string, attributes = ''): string => `<dialog id="${id}" ${attributes}><p>BODY</p><button type="button" data-close-modal><span>Cancel</span></button></dialog>`;

const shortenLink = '<a href="/tools/bulk-shorten" data-show-modal="shorten-dialog"><span>Shorten a link</span></a>';

describe('data-show-modal', () => {
    it('opens the named dialog instead of following the link', () => {
        document.body.innerHTML = shortenLink + dialog('shorten-dialog');

        // Clicked on the label, as a mouse does, not on the link itself.
        const event = click(document.querySelector('a span')!);

        expect(event.defaultPrevented).toBe(true);
        expect(document.querySelector('dialog')!.open).toBe(true);
    });

    it('lets a modified click follow the link', () => {
        document.body.innerHTML = shortenLink + dialog('shorten-dialog');

        const event = click(document.querySelector('a span')!, {ctrlKey: true});

        expect(event.defaultPrevented).toBe(false);
        expect(document.querySelector('dialog')!.open).toBe(false);
    });

    it('opens the dialog on a modified click on a button, which has no link to follow', () => {
        document.body.innerHTML = '<button type="button" data-show-modal="shorten-dialog">Shorten a link</button>' + dialog('shorten-dialog');

        click(document.querySelector('button')!, {shiftKey: true});

        expect(document.querySelector('dialog')!.open).toBe(true);
    });

    it('does nothing when the page has no such dialog', () => {
        document.body.innerHTML = '<button type="button" data-show-modal="cancel-dialog">Cancel subscription</button>';

        expect(click(document.querySelector('button')!).defaultPrevented).toBe(false);
    });

    it('opens nothing when the page cancels the click', () => {
        document.body.innerHTML = shortenLink + dialog('shorten-dialog');
        document.querySelector('a')!.addEventListener('click', (event) => event.preventDefault());

        click(document.querySelector('a')!);

        expect(document.querySelector('dialog')!.open).toBe(false);
    });

    it('leaves an open dialog open', () => {
        document.body.innerHTML = shortenLink + dialog('shorten-dialog');
        const shorten = document.querySelector('dialog')!;
        shorten.showModal();
        const reopen = vi.spyOn(shorten, 'showModal');

        click(document.querySelector('a')!);

        expect(reopen).not.toHaveBeenCalled();
        expect(shorten.open).toBe(true);
    });
});

describe('data-close-modal', () => {
    it('closes its own dialog and fires the native close event', async () => {
        document.body.innerHTML = dialog('one') + dialog('two');
        const [one, two] = [...document.querySelectorAll('dialog')] as [HTMLDialogElement, HTMLDialogElement];
        const closed = vi.fn();
        one.addEventListener('close', closed);
        one.showModal();
        two.show();

        click(one.querySelector('[data-close-modal] span')!);

        expect([one.open, two.open]).toEqual([false, true]);
        await vi.waitFor(() => expect(closed).toHaveBeenCalledOnce());
    });

    it('closes without sending the form it submits', () => {
        document.body.innerHTML = `
            <dialog id="disable-2fa">
                <form method="POST" action="/two-factor"><input name="password" required>
                    <button data-close-modal>Cancel</button>
                </form>
            </dialog>`;
        const disable = document.querySelector('dialog')!;
        const sent = vi.fn<(event: SubmitEvent) => void>((event) => event.preventDefault());
        disable.querySelector('form')!.addEventListener('submit', sent);
        disable.showModal();

        const event = click(disable.querySelector('button')!);

        expect(event.defaultPrevented).toBe(true);
        expect(disable.open).toBe(false);
        expect(sent).not.toHaveBeenCalled();
    });
});

/** A spot on the screen: clientX, clientY. */
type Point = readonly [x: number, y: number];

/** A dialog laid out at 100-300 × 100-300, as happy-dom lays nothing out. */
function renderLightDismiss(attributes = 'closedby="any"'): HTMLDialogElement {
    document.body.innerHTML = dialog('shorten-dialog', attributes);
    const shorten = document.querySelector('dialog')!;
    vi.spyOn(shorten, 'getBoundingClientRect').mockReturnValue({left: 100, right: 300, top: 100, bottom: 300} as unknown as DOMRect);
    shorten.showModal();

    return shorten;
}

/** A press and its click on the dialog element, as the backdrop and the dialog's own padding both land there. */
function pressAndClick(target: Element, from: Point, to: Point = from): void {
    target.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, clientX: from[0], clientY: from[1]}));
    click(target, {clientX: to[0], clientY: to[1]});
}

const OUTSIDE: Point = [20, 20];
const INSIDE: Point = [200, 200];

describe('closedby="any"', () => {
    it('closes the dialog on a click on its backdrop', () => {
        const shorten = renderLightDismiss();

        pressAndClick(shorten, OUTSIDE);

        expect(shorten.open).toBe(false);
    });

    it('stays open on a click inside its box', () => {
        const shorten = renderLightDismiss();

        pressAndClick(shorten, INSIDE);
        pressAndClick(shorten.querySelector('p')!, OUTSIDE);

        expect(shorten.open).toBe(true);
    });

    it('stays open when a text selection is dragged out of the body onto the backdrop', () => {
        const shorten = renderLightDismiss();

        pressAndClick(shorten, INSIDE, OUTSIDE);

        expect(shorten.open).toBe(true);
    });

    it('leaves a dialog without it open', () => {
        const shorten = renderLightDismiss('');

        pressAndClick(shorten, OUTSIDE);

        expect(shorten.open).toBe(true);
    });

    it('leaves the dismissal to a browser that does it natively', () => {
        Object.defineProperty(HTMLDialogElement.prototype, 'closedBy', {configurable: true, get: () => 'any'});

        try {
            const shorten = renderLightDismiss();
            const close = vi.spyOn(shorten, 'close');

            pressAndClick(shorten, OUTSIDE);

            expect(close).not.toHaveBeenCalled();
        } finally {
            Reflect.deleteProperty(HTMLDialogElement.prototype, 'closedBy');
        }
    });
});

/** A banner with its close button as a direct child, the one shape data-dismiss reads. */
const banner = (words: string): string => `<div role="status"><div>${words}</div><button type="button" data-dismiss><svg></svg></button></div>`;

function reducedMotion(matches: boolean): void {
    vi.stubGlobal('matchMedia', (media: string) => ({matches, media}));
}

describe('data-dismiss', () => {
    it('hides its own banner, leaves the page around it and hands focus to main', () => {
        reducedMotion(true);
        document.body.innerHTML = `<main tabindex="-1">${banner('Link saved.')}${banner('That link is gone.')}<p>Page</p></main>`;
        const [saved, gone] = [...document.querySelectorAll<HTMLElement>('[role="status"]')] as [HTMLElement, HTMLElement];
        saved.querySelector('button')!.focus();

        // On the icon, as a mouse clicks, not on the button itself.
        click(saved.querySelector('svg')!);

        expect(saved.hidden).toBe(true);
        expect(gone.hidden).toBe(false);
        expect(document.querySelector('p')!.textContent).toBe('Page');
        expect(document.activeElement).toBe(document.querySelector('main'));
    });

    it('fades the banner out, inert, before it hides, with focus already on main', async () => {
        reducedMotion(false);
        let finish: (() => void) | undefined;
        const fade = vi.spyOn(Element.prototype, 'animate').mockImplementation(() => ({
            finished: new Promise<void>((resolve) => {
                finish = resolve;
            }),
        }) as unknown as Animation);
        document.body.innerHTML = `<main tabindex="-1">${banner('Link saved.')}</main>`;
        const saved = document.querySelector<HTMLElement>('[role="status"]')!;
        saved.querySelector('button')!.focus();

        click(saved.querySelector('button')!);

        expect(fade).toHaveBeenCalledWith({opacity: [1, 0]}, {duration: 150, easing: 'ease-in'});
        expect(saved.inert).toBe(true);
        expect(saved.hidden).toBe(false);
        expect(document.activeElement).toBe(document.querySelector('main'));

        finish!();
        await Promise.resolve();

        expect(saved.hidden).toBe(true);
        expect(saved.inert).toBe(false);
    });

    it('dismisses a banner the page showed again, as a reused toast', () => {
        reducedMotion(true);
        document.body.innerHTML = banner('Link saved.');
        const toast = document.querySelector<HTMLElement>('[role="status"]')!;

        click(toast.querySelector('button')!);
        toast.hidden = false;
        click(toast.querySelector('button')!);

        expect(toast.hidden).toBe(true);
    });

    it('leaves a banner shown again mid-fade shown, once its fade is cancelled', async () => {
        reducedMotion(false);
        document.body.innerHTML = banner('Link saved.');
        const toast = document.querySelector<HTMLElement>('[role="status"]')!;

        click(toast.querySelector('button')!);
        const fade = toast.getAnimations()[0]!;
        const settled = fade.finished.catch(() => {});
        fade.cancel();
        toast.hidden = false;
        await settled;
        await Promise.resolve();

        expect(toast.hidden).toBe(false);
        expect(toast.inert).toBe(false);
    });

    it('leaves focus outside the banner where it is', () => {
        reducedMotion(true);
        document.body.innerHTML = `<main tabindex="-1"><input>${banner('Link saved.')}</main>`;
        const input = document.querySelector('input')!;
        input.focus();

        click(document.querySelector('[data-dismiss]')!);

        expect(document.querySelector<HTMLElement>('[role="status"]')!.hidden).toBe(true);
        expect(document.activeElement).toBe(input);
    });

    it('gives a main without a tabindex tabindex="-1" before it hands it focus', () => {
        reducedMotion(true);
        document.body.innerHTML = `<main>${banner('Link saved.')}</main>`;
        const main = document.querySelector('main')!;
        document.querySelector<HTMLElement>('[data-dismiss]')!.focus();

        click(document.querySelector('[data-dismiss]')!);

        expect(main.getAttribute('tabindex')).toBe('-1');
        expect(document.activeElement).toBe(main);
    });

    it('keeps the tabindex the page gave main', () => {
        reducedMotion(true);
        document.body.innerHTML = `<main tabindex="0">${banner('Link saved.')}</main>`;
        const main = document.querySelector('main')!;
        document.querySelector<HTMLElement>('[data-dismiss]')!.focus();

        click(document.querySelector('[data-dismiss]')!);

        expect(main.getAttribute('tabindex')).toBe('0');
        expect(document.activeElement).toBe(main);
    });

    it('hands the focus to the banner\'s dialog, not to main, which an open modal leaves inert', () => {
        reducedMotion(true);
        document.body.innerHTML = `<main tabindex="-1"><dialog open>${banner('Link saved.')}</dialog></main>`;
        const open = document.querySelector('dialog')!;
        document.querySelector<HTMLElement>('[data-dismiss]')!.focus();

        click(document.querySelector('[data-dismiss]')!);

        expect(open.getAttribute('tabindex')).toBe('-1');
        expect(document.activeElement).toBe(open);
    });

    // A browser drops focus from a hidden element to <body>; happy-dom leaves it on the button.
    it('moves focus nowhere on a page without a main', () => {
        reducedMotion(true);
        document.body.innerHTML = banner('Link saved.');
        const button = document.querySelector<HTMLElement>('[data-dismiss]')!;
        button.focus();

        click(button);

        expect(document.querySelector<HTMLElement>('[role="status"]')!.hidden).toBe(true);
        expect(document.activeElement).toBe(button);
        expect(document.querySelector('[tabindex]')).toBeNull();
    });

    it('ignores a click anywhere else in the banner, and a click the page cancelled', () => {
        reducedMotion(true);
        document.body.innerHTML = banner('Link saved.');
        const saved = document.querySelector<HTMLElement>('[role="status"]')!;
        const button = saved.querySelector('button')!;
        button.addEventListener('click', (event) => event.preventDefault());

        click(saved.querySelector('div')!);
        click(button);

        expect(saved.hidden).toBe(false);
    });
});

function dropdown(): HTMLDetailsElement {
    document.body.innerHTML = '<details data-dropdown open><summary>EN</summary><button>Français</button></details><main>Page</main>';

    return document.querySelector('details')!;
}

describe('data-dropdown', () => {
    it('closes on a click outside it', () => {
        const details = dropdown();

        click(document.querySelector('main')!);

        expect(details.open).toBe(false);
    });

    it('stays open on a click inside it', () => {
        const details = dropdown();

        click(document.querySelector('button')!);

        expect(details.open).toBe(true);
    });

    it('closes on Escape and hands focus back to its summary', () => {
        const details = dropdown();
        const summary = details.querySelector('summary')!;
        summary.tabIndex = 0;

        document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}));

        expect(details.open).toBe(false);
        expect(document.activeElement).toBe(summary);
    });

    it('leaves any other details alone', () => {
        document.body.innerHTML = '<details open id="faq"><summary>Why?</summary></details><main>Page</main>';

        click(document.querySelector('main')!);
        document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}));

        expect(document.querySelector<HTMLDetailsElement>('#faq')!.open).toBe(true);
    });
});

describe('post', () => {
    afterEach(() => {
        document.head.innerHTML = '';
        document.documentElement.lang = '';
    });

    it('posts the body with the AJAX, CSRF and language headers Laravel reads', async () => {
        document.head.innerHTML = '<meta name="csrf-token" content="token-123">';
        document.documentElement.lang = 'fr';
        const answer = new Response('{}');
        const send = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => answer);
        vi.stubGlobal('fetch', send);
        const body = new FormData();
        body.append('url', 'https://example.com');

        expect(await post('/links/shorten', body)).toBe(answer);
        expect(send).toHaveBeenCalledWith('/links/shorten', {
            method: 'POST',
            headers: {
                'X-Requested-With': 'XMLHttpRequest',
                Accept: 'application/json',
                'X-CSRF-TOKEN': 'token-123',
                'Accept-Language': 'fr',
            },
            body,
        });
    });

    it('leaves the token and the language to the form and the browser on a page without them', async () => {
        const send = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => new Response('{}'));
        vi.stubGlobal('fetch', send);

        await post('/contact', new URLSearchParams({_token: 'in-the-form'}));

        expect(send.mock.calls[0]![1].headers).toStrictEqual({'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json'});
    });
});
