import {readFileSync} from 'node:fs';
import {afterEach, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest';
import {installUiBehaviours, showToast, toast as toastOf} from '../src/index.js';
import {installToasts} from '../src/toast.js';

// The dismiss listener sits on the document and outlives each test's markup: install once, on an empty page.
beforeAll(() => {
    installUiBehaviours();
});

beforeEach(() => {
    vi.useFakeTimers();
});

// Globals first: the fake timers put back the performance object they faked.
afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
});

const ANNOUNCED = 250;
const SHOWN_FOR = 6000;

type Tone = 'info' | 'success' | 'warning' | 'danger';

/** A toast as the README prints it: the app's icon, its message in its live region, its close button. */
const toast = (tone: Tone, words: string, attributes = ''): string => `<div data-toast data-tone="${tone}"${attributes}>`
    + '<span data-toast-icon aria-hidden="true"><svg></svg></span>'
    + `<p role="${tone === 'danger' ? 'alert' : 'status'}">${words}</p>`
    + '<button type="button" data-dismiss aria-label="Close"><svg></svg></button></div>';

function page(...toasts: string[]): HTMLElement[] {
    document.body.innerHTML = `<main tabindex="-1"><input><div data-toasts>${toasts.join('')}</div></main>`;

    return [...document.querySelectorAll<HTMLElement>('[data-toast]')];
}

const message = (shown: HTMLElement): string => shown.querySelector('[role]')!.textContent ?? '';

function reducedMotion(matches: boolean): void {
    vi.stubGlobal('matchMedia', (media: string) => ({matches, media}));
}

/** Element.animate() replaced: each call's keyframes and options, and a slide-out that ends when the test says so. */
function animations(): {calls: unknown[][]; finish: () => void} {
    const ends: (() => void)[] = [];
    const animate = vi.spyOn(Element.prototype, 'animate').mockImplementation(() => ({
        finished: new Promise<void>((resolve) => {
            ends.push(resolve);
        }),
        cancel: vi.fn(),
    }) as unknown as Animation);

    return {calls: animate.mock.calls, finish: () => ends.at(-1)?.()};
}

function pointer(target: Element, type: 'pointerenter' | 'pointerleave'): void {
    target.dispatchEvent(new PointerEvent(type));
}

describe('a toast on the page', () => {
    beforeEach(() => {
        reducedMotion(true);
    });

    it('takes its message out and puts it back after a beat, so its live region says it', () => {
        const [saved] = page(toast('success', 'Link <b>saved</b>.'));

        installToasts();

        expect(message(saved!)).toBe('');
        vi.advanceTimersByTime(ANNOUNCED - 1);
        expect(message(saved!)).toBe('');
        vi.advanceTimersByTime(1);
        expect(saved!.querySelector('[role="status"]')!.innerHTML).toBe('Link <b>saved</b>.');
    });

    it('says a danger\'s message in its alert too', () => {
        const [refused] = page(toast('danger', 'Could not send.'));

        installToasts();
        vi.advanceTimersByTime(ANNOUNCED);

        expect(refused!.querySelector('[role="alert"]')!.textContent).toBe('Could not send.');
    });

    it('leaves a toast printed hidden alone', () => {
        const [later] = page(toast('success', 'Copied.', ' hidden'));

        installToasts();
        vi.advanceTimersByTime(ANNOUNCED + SHOWN_FOR);

        expect(later!.hidden).toBe(true);
        expect(message(later!)).toBe('Copied.');
    });

    it.each(['success', 'info'] as const)('hides a %s 6 seconds after it is said', (tone) => {
        const [shown] = page(toast(tone, 'Saved.'));

        installToasts();
        vi.advanceTimersByTime(ANNOUNCED + SHOWN_FOR - 1);
        expect(shown!.hidden).toBe(false);

        vi.advanceTimersByTime(1);
        expect(shown!.hidden).toBe(true);
        expect(message(shown!)).toBe('Saved.');
    });

    // A slice of hardened Firefox builds has no performance (null): the 6 seconds run on Date.now() there. happy-dom's
    // own animate() reads performance, which a browser's does not need.
    it('hides a success 6 seconds after it is said without performance', () => {
        animations();
        vi.stubGlobal('performance', null);
        const [shown] = page(toast('success', 'Saved.'));

        installToasts();
        vi.advanceTimersByTime(ANNOUNCED + SHOWN_FOR - 1);
        expect(shown!.hidden).toBe(false);

        vi.advanceTimersByTime(1);
        expect(shown!.hidden).toBe(true);
    });

    it.each(['warning', 'danger'] as const)('never hides a %s by itself', (tone) => {
        const [shown] = page(toast(tone, 'Could not send.'));

        installToasts();
        vi.advanceTimersByTime(10 * 60 * 1000);

        expect(shown!.hidden).toBe(false);
    });

    it.each(['', ' data-tone="notice"', ' data-tone="toString"', ' data-tone="Success"'])(
        'never hides a toast of no tone it knows (%s)',
        (tone) => {
            document.body.innerHTML = `<div data-toast${tone}><p role="status">Saved.</p></div>`;
            const shown = document.querySelector<HTMLElement>('[data-toast]')!;

            installToasts();
            vi.advanceTimersByTime(60 * 1000);

            expect(shown.hidden).toBe(false);
        },
    );

    it('pauses while the pointer is on it, and runs out its time left once it leaves', () => {
        const [saved] = page(toast('success', 'Saved.'));

        installToasts();
        vi.advanceTimersByTime(ANNOUNCED + 2000);
        pointer(saved!, 'pointerenter');
        vi.advanceTimersByTime(60 * 1000);
        expect(saved!.hidden).toBe(false);

        pointer(saved!, 'pointerleave');
        vi.advanceTimersByTime(SHOWN_FOR - 2000 - 1);
        expect(saved!.hidden).toBe(false);
        vi.advanceTimersByTime(1);
        expect(saved!.hidden).toBe(true);
    });

    it('pauses while the focus is in it, and runs out its time left once it leaves', () => {
        const [saved] = page(toast('info', 'Checkout still being confirmed.'));

        installToasts();
        vi.advanceTimersByTime(ANNOUNCED + 1000);
        saved!.querySelector('button')!.focus();
        vi.advanceTimersByTime(60 * 1000);
        expect(saved!.hidden).toBe(false);

        document.querySelector('input')!.focus();
        vi.advanceTimersByTime(SHOWN_FOR - 1000 - 1);
        expect(saved!.hidden).toBe(false);
        vi.advanceTimersByTime(1);
        expect(saved!.hidden).toBe(true);
    });

    it('stays paused while the focus is in it, the pointer gone', () => {
        const [saved] = page(toast('success', 'Saved.'));

        installToasts();
        vi.advanceTimersByTime(ANNOUNCED);
        pointer(saved!, 'pointerenter');
        saved!.querySelector('button')!.focus();
        pointer(saved!, 'pointerleave');
        vi.advanceTimersByTime(60 * 1000);

        expect(saved!.hidden).toBe(false);
    });

    it('starts paused when the focus is in it as it is said', () => {
        const [saved] = page(toast('success', 'Saved.'));

        installToasts();
        saved!.querySelector('button')!.focus();
        vi.advanceTimersByTime(ANNOUNCED + 60 * 1000);

        expect(saved!.hidden).toBe(false);
    });

    it('moves the focus to nothing of its own', () => {
        page(toast('danger', 'Could not send.'));
        const input = document.querySelector('input')!;
        input.focus();

        installToasts();
        vi.advanceTimersByTime(ANNOUNCED);

        expect(document.activeElement).toBe(input);
    });

    it('is closed by its data-dismiss button, its focus handed to main, and stays closed', () => {
        const [refused, saved] = page(toast('danger', 'Could not send.'), toast('success', 'Saved.'));

        installToasts();
        vi.advanceTimersByTime(ANNOUNCED);
        refused!.querySelector('button')!.focus();
        refused!.querySelector('[data-dismiss] svg')!.dispatchEvent(new MouseEvent('click', {bubbles: true}));

        expect(refused!.hidden).toBe(true);
        expect(saved!.hidden).toBe(false);
        expect(document.activeElement).toBe(document.querySelector('main'));
    });

    it('closed before it is said, keeps its message and starts no time', () => {
        const [saved] = page(toast('success', 'Saved.'));

        installToasts();
        saved!.querySelector('[data-dismiss]')!.dispatchEvent(new MouseEvent('click', {bubbles: true}));

        expect(saved!.hidden).toBe(true);
        expect(message(saved!)).toBe('Saved.');
        vi.advanceTimersByTime(ANNOUNCED + SHOWN_FOR);
        expect(message(saved!)).toBe('Saved.');
    });
});

describe('showToast', () => {
    beforeEach(() => {
        reducedMotion(true);
    });

    it('shows a toast printed hidden, says it and times it', () => {
        const [copied] = page(toast('success', 'Copied.', ' hidden'));

        showToast(copied!);

        expect(copied!.hidden).toBe(false);
        expect(message(copied!)).toBe('');
        vi.advanceTimersByTime(ANNOUNCED);
        expect(message(copied!)).toBe('Copied.');
        vi.advanceTimersByTime(SHOWN_FOR);
        expect(copied!.hidden).toBe(true);
    });

    it('shows a toast a script added, with no install of its own', () => {
        page();
        document.querySelector('[data-toasts]')!.insertAdjacentHTML('beforeend', toast('info', 'Sent.'));
        const sent = document.querySelector<HTMLElement>('[data-toast]')!;

        showToast(sent);
        vi.advanceTimersByTime(ANNOUNCED);

        expect(message(sent)).toBe('Sent.');
    });

    it('shows a closed toast again, its 6 seconds from the start', () => {
        const [saved] = page(toast('success', 'Saved.'));

        showToast(saved!);
        vi.advanceTimersByTime(ANNOUNCED + SHOWN_FOR);
        expect(saved!.hidden).toBe(true);

        showToast(saved!);
        vi.advanceTimersByTime(ANNOUNCED + SHOWN_FOR - 1);
        expect(saved!.hidden).toBe(false);
        expect(message(saved!)).toBe('Saved.');
        vi.advanceTimersByTime(1);
        expect(saved!.hidden).toBe(true);
    });

    it('keeps the message when called again before it is said', () => {
        const [saved] = page(toast('success', 'Saved.'));

        showToast(saved!);
        showToast(saved!);
        vi.advanceTimersByTime(ANNOUNCED);

        expect(message(saved!)).toBe('Saved.');
    });

    it('restarts the time of a toast still on screen', () => {
        const [saved] = page(toast('success', 'Saved.'));

        showToast(saved!);
        vi.advanceTimersByTime(ANNOUNCED + SHOWN_FOR - 1000);
        showToast(saved!);
        vi.advanceTimersByTime(ANNOUNCED + SHOWN_FOR - 1);

        expect(saved!.hidden).toBe(false);
    });
});

describe('the slide', () => {
    it('slides in from the inline end as its message is said, and out to it once its time is up', async () => {
        reducedMotion(false);
        const {calls, finish} = animations();
        const [saved] = page(toast('success', 'Saved.'));

        installToasts();

        expect(calls).toEqual([[
            {translate: ['100% 0', '0 0'], opacity: [0, 1]},
            {duration: 250, delay: ANNOUNCED, easing: 'ease-out', fill: 'backwards'},
        ]]);

        vi.advanceTimersByTime(ANNOUNCED + SHOWN_FOR);

        expect(calls[1]).toEqual([{translate: ['0 0', '100% 0'], opacity: [1, 0]}, {duration: 200, easing: 'ease-in'}]);
        expect(saved!.inert).toBe(true);
        expect(saved!.hidden).toBe(false);

        finish();
        await vi.advanceTimersByTimeAsync(0);

        expect(saved!.hidden).toBe(true);
        expect(saved!.inert).toBe(false);
    });

    it('slides a closed toast out too, never fades it', () => {
        reducedMotion(false);
        const {calls} = animations();
        const [refused] = page(toast('danger', 'Could not send.'));

        installToasts();
        vi.advanceTimersByTime(ANNOUNCED);
        refused!.querySelector('[data-dismiss]')!.dispatchEvent(new MouseEvent('click', {bubbles: true}));

        expect(calls.at(-1)).toEqual([{translate: ['0 0', '100% 0'], opacity: [1, 0]}, {duration: 200, easing: 'ease-in'}]);
    });

    it('slides from the left on a right-to-left page', () => {
        reducedMotion(false);
        const {calls} = animations();
        vi.spyOn(window, 'getComputedStyle').mockReturnValue({direction: 'rtl'} as CSSStyleDeclaration);
        page(toast('success', 'تم الحفظ.'));

        installToasts();

        expect(calls[0]![0]).toEqual({translate: ['-100% 0', '0 0'], opacity: [0, 1]});
    });

    it('appears and goes without moving under reduced motion', () => {
        reducedMotion(true);
        const {calls} = animations();
        const [saved] = page(toast('success', 'Saved.'));

        installToasts();

        // Unseen while its message is out, then there at once.
        expect(calls).toEqual([[{opacity: [0, 1]}, {duration: 0, delay: ANNOUNCED, easing: 'ease-out', fill: 'backwards'}]]);

        vi.advanceTimersByTime(ANNOUNCED + SHOWN_FOR);

        expect(calls).toHaveLength(1);
        expect(saved!.hidden).toBe(true);
        expect(saved!.inert).toBe(false);
    });

    it('shows a toast again mid-slide, its slide cancelled', async () => {
        reducedMotion(false);
        const [saved] = page(toast('success', 'Saved.'));

        showToast(saved!);
        vi.advanceTimersByTime(ANNOUNCED + SHOWN_FOR);
        expect(saved!.inert).toBe(true);

        showToast(saved!);
        await vi.advanceTimersByTimeAsync(0);

        expect(saved!.hidden).toBe(false);
        expect(saved!.inert).toBe(false);
    });
});

/** The region's template for a tone, as `<x-ui-behaviours::toast-template>` prints it. */
const template = (tone: Tone): string => `<template data-toast-template="${tone}">${toast(tone, '')}</template>`;

describe('toast(tone, message)', () => {
    beforeEach(() => {
        reducedMotion(true);
    });

    it('clones the tone\'s template into the region, its message as text, says it and times it', () => {
        page();
        document.querySelector('[data-toasts]')!.innerHTML = template('success') + template('danger');

        const uploaded = toastOf('success', 'Uploaded <b>3</b> files.');

        expect(uploaded.parentElement).toBe(document.querySelector('[data-toasts]'));
        expect(uploaded.dataset.tone).toBe('success');
        expect(uploaded.querySelector('[data-toast-icon]')).not.toBeNull();
        expect(message(uploaded)).toBe('');
        vi.advanceTimersByTime(ANNOUNCED);
        expect(uploaded.querySelector('[role="status"]')!.innerHTML).toBe('Uploaded &lt;b&gt;3&lt;/b&gt; files.');
        vi.advanceTimersByTime(SHOWN_FOR - 1);
        expect(uploaded.isConnected).toBe(true);
    });

    it('removes the toast it built once it hides, and leaves the template for the next', () => {
        page();
        document.querySelector('[data-toasts]')!.innerHTML = template('info');

        const sent = toastOf('info', 'Sent.');

        vi.advanceTimersByTime(ANNOUNCED + SHOWN_FOR);

        expect(sent.isConnected).toBe(false);
        expect(document.querySelectorAll('[data-toasts] > [data-toast]')).toHaveLength(0);
        expect(toastOf('info', 'Sent again.').isConnected).toBe(true);
    });

    it('says a danger in its template\'s alert, and keeps it until closed, then removes it', () => {
        page();
        document.querySelector('[data-toasts]')!.innerHTML = template('danger');

        const refused = toastOf('danger', 'Could not upload.');

        vi.advanceTimersByTime(10 * 60 * 1000);
        expect(refused.querySelector('[role="alert"]')!.textContent).toBe('Could not upload.');
        expect(refused.isConnected).toBe(true);

        refused.querySelector('[data-dismiss]')!.dispatchEvent(new MouseEvent('click', {bubbles: true}));
        expect(refused.isConnected).toBe(false);
    });

    it('stacks a second toast under the first', () => {
        page();
        document.querySelector('[data-toasts]')!.innerHTML = template('success');

        const first = toastOf('success', 'One.');
        const second = toastOf('success', 'Two.');

        expect(first.nextElementSibling).toBe(second);
    });

    it('refuses a tone the region prints no template for', () => {
        page();
        document.querySelector('[data-toasts]')!.innerHTML = template('success');

        expect(() => toastOf('warning', 'Almost full.')).toThrow('No toast template for "warning"');
    });
});

/** happy-dom matches no :modal: a dialog shown by showModal() is one here, as in a browser, and :popover-open follows the stubbed popover calls. */
function browserDialogs(): {popovers: Set<Element>} {
    const modals = new WeakSet<Element>();
    const popovers = new Set<Element>();
    const {showModal, show} = HTMLDialogElement.prototype;
    const {matches} = Element.prototype;

    vi.spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(function (this: HTMLDialogElement) {
        modals.add(this);
        showModal.call(this);
    });
    vi.spyOn(HTMLDialogElement.prototype, 'show').mockImplementation(function (this: HTMLDialogElement) {
        modals.delete(this);
        show.call(this);
    });
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector: string) {
        if (selector === ':modal') {
            return this instanceof HTMLDialogElement && this.open && modals.has(this);
        }

        return selector === ':popover-open' ? popovers.has(this) : matches.call(this, selector);
    });

    return {popovers};
}

/** The region's place on the page, after the header: a modal's last child while one is open. */
function modalPage(dialogs = '<dialog id="first"><p>First</p></dialog><dialog id="second"><p>Second</p></dialog>'): HTMLElement {
    document.body.innerHTML = `<header></header><div data-toasts>${toast('danger', 'Could not send.')}</div><main tabindex="-1">${dialogs}</main>`;

    return document.querySelector<HTMLElement>('[data-toasts]')!;
}

const dialog = (id: string): HTMLDialogElement => document.getElementById(id) as HTMLDialogElement;

/** The observer's records are delivered after the call that opened or closed a dialog. */
async function settled(): Promise<void> {
    await vi.advanceTimersByTimeAsync(0);
}

describe('the region over a modal dialog', () => {
    beforeEach(() => {
        reducedMotion(true);
    });

    it('moves into a modal opened later, as its last child, and back to its place once it closes', async () => {
        browserDialogs();
        const region = modalPage();

        installToasts();
        dialog('first').showModal();
        await settled();

        expect(region.parentElement).toBe(dialog('first'));
        expect(dialog('first').lastElementChild).toBe(region);

        dialog('first').close();
        await settled();

        expect(region.previousElementSibling).toBe(document.querySelector('header'));
        expect(region.nextElementSibling).toBe(document.querySelector('main'));
        expect(document.body.innerHTML).not.toContain('<!--');
    });

    it('moves into a modal already open as the toasts are installed', () => {
        browserDialogs();
        const region = modalPage();

        dialog('second').showModal();
        installToasts();

        expect(region.parentElement).toBe(dialog('second'));
    });

    it('follows the topmost of two modals, and steps back to the first when the second closes', async () => {
        browserDialogs();
        const region = modalPage();

        installToasts();
        dialog('first').showModal();
        await settled();
        dialog('second').showModal();
        await settled();

        expect(region.parentElement).toBe(dialog('second'));

        dialog('second').close();
        await settled();

        expect(region.parentElement).toBe(dialog('first'));
    });

    it('comes back when its modal is taken off the page while open', async () => {
        browserDialogs();
        const region = modalPage();

        installToasts();
        dialog('first').showModal();
        await settled();
        dialog('first').remove();
        await settled();

        expect(region.isConnected).toBe(true);
        expect(region.previousElementSibling).toBe(document.querySelector('header'));
    });

    it('stays in its place for a dialog shown without a modal', async () => {
        browserDialogs();
        const region = modalPage();

        installToasts();
        dialog('first').show();
        await settled();

        expect(region.parentElement).toBe(document.body);
    });

    it('keeps its toasts\' time and close buttons in the dialog', async () => {
        browserDialogs();
        const region = modalPage();
        const refused = region.querySelector<HTMLElement>('[data-toast]')!;

        installToasts();
        dialog('first').showModal();
        await settled();
        vi.advanceTimersByTime(ANNOUNCED);
        refused.querySelector('[data-dismiss]')!.dispatchEvent(new MouseEvent('click', {bubbles: true}));

        expect(message(refused)).toBe('Could not send.');
        expect(refused.hidden).toBe(true);
    });

    it('hands the focus of a toast closed in the dialog to the dialog, never to the inert main', async () => {
        browserDialogs();
        const region = modalPage();
        const refused = region.querySelector<HTMLElement>('[data-toast]')!;

        installToasts();
        dialog('first').showModal();
        await settled();
        vi.advanceTimersByTime(ANNOUNCED);
        refused.querySelector<HTMLElement>('[data-dismiss]')!.focus();
        refused.querySelector('[data-dismiss]')!.dispatchEvent(new MouseEvent('click', {bubbles: true}));

        expect(document.activeElement).toBe(dialog('first'));
    });

    it('shows it as a manual popover in the dialog, over it in the top layer, and as a plain region back home', async () => {
        const {popovers} = browserDialogs();
        const prototype = HTMLElement.prototype as unknown as Record<string, unknown>;

        prototype.showPopover = function (this: HTMLElement) {
            popovers.add(this);
        };
        prototype.hidePopover = function (this: HTMLElement) {
            popovers.delete(this);
        };

        try {
            const region = modalPage();

            installToasts();
            dialog('first').showModal();
            await settled();

            expect(region.getAttribute('popover')).toBe('manual');
            expect(popovers.has(region)).toBe(true);

            dialog('first').close();
            await settled();

            expect(region.hasAttribute('popover')).toBe(false);
            expect(popovers.has(region)).toBe(false);
        } finally {
            delete prototype.showPopover;
            delete prototype.hidePopover;
        }
    });

    it('watches the page once per region, however often the toasts are installed', () => {
        modalPage();
        const observe = vi.spyOn(MutationObserver.prototype, 'observe');

        installToasts();
        installToasts();

        expect(observe).toHaveBeenCalledTimes(1);
    });
});

describe('the README', () => {
    const readme = readFileSync('README.md', 'utf8');

    it('prints a toast as the tests do', () => {
        expect(readme).toContain('<div data-toasts>');
        expect(readme).toContain('<div data-toast data-tone="success">');
        expect(readme).toContain('<span data-toast-icon aria-hidden="true">');
        expect(readme).toContain('<p role="status">Link saved.</p>');
        expect(readme).toContain('<button type="button" data-dismiss aria-label="Close">');
    });

    it('documents showToast and the timing', () => {
        expect(readme).toContain('showToast(toast)');
        expect(readme).toMatch(/6 seconds/);
    });

    it('prints a template per tone and documents toast()', () => {
        expect(readme).toContain('<template data-toast-template="success">');
        expect(readme).toContain("toast('success', 'Uploaded 3 files.')");
    });
});
