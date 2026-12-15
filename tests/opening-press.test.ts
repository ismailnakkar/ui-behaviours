import {afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest';
import {installUiBehaviours} from '../src/index.js';

const DOUBLE_CLICK_MS = 200;
const OPENING_MS = 500;

/** Every submit that reached the page's own listener and would be sent. */
let sent: string[];

// The listeners sit on the document and outlive each test's markup: install once.
beforeAll(() => {
    vi.useFakeTimers();
    installUiBehaviours();
    document.addEventListener('submit', (event) => {
        if (!event.defaultPrevented) {
            sent.push((event.target as HTMLFormElement).id);
        }

        event.preventDefault();
    });
});

afterAll(() => {
    vi.useRealTimers();
});

beforeEach(() => {
    // Past the half second of the dialog the case before opened.
    vi.advanceTimersByTime(OPENING_MS);
    sent = [];
    document.body.innerHTML = `
        <button type="button" id="opener" data-show-modal="return">Return</button>
        <button type="button" id="other-opener" data-show-modal="other">Other</button>
        <form id="page"><button>Search</button></form>
        <dialog id="return">
            <form id="inside"><input name="note"><button id="send">Return</button></form>
            <button id="send-page" form="page">Search</button>
            <button id="send-footer" form="inside">Return</button>
        </dialog>
        <dialog id="other"><form id="elsewhere"><button>Send</button></form></dialog>`;
});

afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
});

const click = (selector: string): void => document.querySelector<HTMLElement>(selector)!.click();

/** Whether the page let the key through. */
const enter = (selector: string, {repeat = false, key = 'Enter'}: {repeat?: boolean; key?: string} = {}): boolean =>
    document.querySelector(selector)!.dispatchEvent(new KeyboardEvent('keydown', {key, repeat, bubbles: true, cancelable: true}));

/** Enter pressed on the opener, which the browser clicks. */
function openByEnter(): void {
    enter('#opener');
    click('#opener');
}

describe('the press that opens a dialog', () => {
    it.each(['#send', '#send-footer', '#send-page'])('sends nothing by %s in it', (button) => {
        click('#opener');
        vi.advanceTimersByTime(DOUBLE_CLICK_MS);
        click(button);

        expect(sent).toEqual([]);
        expect(document.querySelector<HTMLDialogElement>('#return')!.open).toBe(true);
    });

    // A script's requestSubmit(), as a stepper's, names no button.
    it('sends nothing by a submit without a button', () => {
        click('#opener');
        const submit = new SubmitEvent('submit', {bubbles: true, cancelable: true});
        document.querySelector('#inside')!.dispatchEvent(submit);

        expect(submit.defaultPrevented).toBe(true);
        expect(sent).toEqual([]);
    });

    it('leaves the next press to send, half a second later, once', () => {
        click('#opener');
        vi.advanceTimersByTime(OPENING_MS - 1);
        click('#send');
        vi.advanceTimersByTime(1);
        click('#send');

        expect(sent).toEqual(['inside']);
    });

    // The second press of a double click waits for the page; its submit comes long after the opening.
    it.each([
        ['pointerdown', PointerEvent],
        ['keydown', KeyboardEvent],
    ])('sends nothing on a page busy after the opening, by a %s made before', (type, PressEvent) => {
        const send = document.querySelector('#send')!;

        click('#opener');
        vi.advanceTimersByTime(DOUBLE_CLICK_MS);
        const press = new PressEvent(type, {bubbles: true});
        vi.advanceTimersByTime(OPENING_MS);
        // A page's own listener may stop it on the way.
        send.addEventListener(type, (event) => event.stopPropagation(), {once: true});
        send.dispatchEvent(press);
        click('#send');

        expect(sent).toEqual([]);

        vi.advanceTimersByTime(OPENING_MS);
        send.dispatchEvent(new PressEvent(type, {bubbles: true}));
        click('#send');

        expect(sent).toEqual(['inside']);
    });

    // The page hangs while the button is down: the press was handled at once, its release long after.
    it.each([
        ['pointerdown', PointerEvent],
        ['keydown', KeyboardEvent],
    ])('sends nothing on a page busy between a %s and its click', (type, PressEvent) => {
        const send = document.querySelector('#send')!;

        click('#opener');
        vi.advanceTimersByTime(DOUBLE_CLICK_MS);
        send.dispatchEvent(new PressEvent(type, {bubbles: true}));
        vi.advanceTimersByTime(OPENING_MS * 2);
        click('#send');

        expect(sent).toEqual([]);

        vi.advanceTimersByTime(1);
        send.dispatchEvent(new PressEvent(type, {bubbles: true}));
        click('#send');

        expect(sent).toEqual(['inside']);
    });

    // The opening press ends late, after the second one started.
    it('sends nothing when its own end is handled after the second press started', () => {
        const send = document.querySelector('#send')!;

        click('#opener');
        send.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true}));
        vi.advanceTimersByTime(OPENING_MS * 2);
        click('#send');

        expect(sent).toEqual([]);
    });

    it.each([
        ['pointerdown', 'click', PointerEvent],
        ['pointerdown', 'pointercancel', PointerEvent],
        ['keydown', 'keyup', KeyboardEvent],
    ])('leaves a script to send half a second later, after a %s in it that ended by a %s', (start, end, PressEvent) => {
        const note = document.querySelector('[name="note"]')!;

        click('#opener');
        vi.advanceTimersByTime(DOUBLE_CLICK_MS);
        note.dispatchEvent(new PressEvent(start, {bubbles: true}));
        note.dispatchEvent(new Event(end, {bubbles: true}));
        vi.advanceTimersByTime(OPENING_MS);
        document.querySelector<HTMLFormElement>('#inside')!.requestSubmit();

        expect(sent).toEqual(['inside']);
    });

    it('leaves a script to send half a second later, however long its own click waited for the page', () => {
        const press = new PointerEvent('pointerdown', {bubbles: true});
        vi.advanceTimersByTime(OPENING_MS * 10);
        document.querySelector('#opener')!.dispatchEvent(press);
        click('#opener');
        vi.advanceTimersByTime(OPENING_MS);
        document.querySelector<HTMLFormElement>('#inside')!.requestSubmit();

        expect(sent).toEqual(['inside']);
    });

    it('is the last one: a dialog opened again has its own half second', () => {
        click('#opener');
        vi.advanceTimersByTime(OPENING_MS);
        document.querySelector<HTMLDialogElement>('#return')!.close();
        click('#opener');
        click('#send');

        expect(sent).toEqual([]);
    });

    it('neither counts as sent nor asks', () => {
        const form = document.querySelector<HTMLFormElement>('#inside')!;
        const ask = vi.fn(() => true);
        vi.stubGlobal('confirm', ask);
        form.dataset.confirm = 'Return it?';

        click('#opener');
        click('#send');

        expect(ask).not.toHaveBeenCalled();
        expect(form.hasAttribute('data-submitting')).toBe(false);

        vi.advanceTimersByTime(OPENING_MS);
        click('#send');

        expect(ask).toHaveBeenCalledOnce();
        expect(sent).toEqual(['inside']);
    });

    // A script that sends the form itself, with fetch(), reads no defaultPrevented.
    it('reaches no listener of the form', () => {
        const listener = vi.fn();
        document.querySelector('#inside')!.addEventListener('submit', listener);

        click('#opener');
        click('#send');

        expect(listener).not.toHaveBeenCalled();
    });

    it('leaves the forms outside the dialog alone', () => {
        click('#opener');
        click('#page button');
        click('#other form button');

        expect(sent).toEqual(['page', 'elsewhere']);
    });

    it('is data-show-modal\'s: a dialog the page opens itself sends at once', () => {
        document.querySelector<HTMLDialogElement>('#return')!.showModal();
        click('#send');

        expect(sent).toEqual(['inside']);
    });

    it('opened nothing when the dialog was open already', () => {
        document.querySelector<HTMLDialogElement>('#return')!.showModal();
        click('#opener');
        click('#send');

        expect(sent).toEqual(['inside']);
    });

    it.each([
        ['a form method="dialog"', 'method="DIALOG"', ''],
        ['a formmethod="dialog" button', 'method="post"', 'formmethod="dialog"'],
    ])('leaves %s alone', (_what, method, formmethod) => {
        document.querySelector('#return')!.innerHTML = `
            <form id="close" ${method}><button ${formmethod}>Close</button></form>`;

        click('#opener');
        click('#close button');

        expect(sent).toEqual(['close']);
    });

    // A field named "method" (a payout form's radios) takes form.method's place.
    it('sends nothing from a form with a field named method, or by a button that sends a method="dialog" form', () => {
        document.querySelector('#return')!.innerHTML = `
            <form id="payout" method="post"><input name="method" value="dialog"><button>Save</button></form>
            <form id="close" method="dialog"><button formmethod="post">Save</button></form>`;
        // As a browser has it; happy-dom does not.
        const payout = document.querySelector('#payout')!;
        Object.defineProperty(payout, 'method', {value: payout.querySelector('input')});

        click('#opener');
        click('#payout button');
        click('#close button');

        expect(sent).toEqual([]);
    });
});

describe('an Enter that repeats', () => {
    it('from the press that opened the dialog does nothing, however long it is held', () => {
        const listener = vi.fn();
        document.querySelector('[name="note"]')!.addEventListener('keydown', listener);

        openByEnter();

        expect(enter('[name="note"]', {repeat: true})).toBe(false);
        vi.advanceTimersByTime(OPENING_MS * 10);
        expect(enter('[name="note"]', {repeat: true})).toBe(false);
        expect(enter('#send', {repeat: true})).toBe(false);
        // A stepper in the dialog would move on.
        expect(listener).not.toHaveBeenCalled();
    });

    it('from a second press right behind it does nothing either', () => {
        openByEnter();
        vi.advanceTimersByTime(DOUBLE_CLICK_MS);

        expect(enter('[name="note"]')).toBe(true);
        vi.advanceTimersByTime(OPENING_MS);
        expect(enter('[name="note"]', {repeat: true})).toBe(false);
    });

    // New lines in a textarea.
    it('from a later press is let through', () => {
        openByEnter();
        vi.advanceTimersByTime(OPENING_MS);

        expect(enter('[name="note"]')).toBe(true);
        expect(enter('[name="note"]', {repeat: true})).toBe(true);
    });

    it('on a page where no press opened a dialog is let through', () => {
        enter('#page button');

        expect(enter('#page button', {repeat: true})).toBe(true);
    });

    it('is the only key held back', () => {
        openByEnter();

        expect(enter('[name="note"]', {repeat: true, key: 'a'})).toBe(true);
    });
});
