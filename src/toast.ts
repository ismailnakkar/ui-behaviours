/*
 * Toasts (README, "Toasts"): the result of an action, said in its message's live region and slid in from the inline
 * end. A success or an info hides by itself after 6 seconds, paused while the pointer is on it or the focus in it; a
 * warning or a danger stays until its data-dismiss button closes it.
 */
import {now} from './clock.js';
import {mayAnimate} from './helpers.js';
import {followModals} from './toast-region.js';

export const TOAST = '[data-toast]';

/** The toast's message, its own live region: polite, or an alert for a danger. */
export const MESSAGE = ':scope > [role="status"], :scope > [role="alert"]';

/** A toast's tone: its accent, its message's live role, and whether it hides by itself. */
export type ToastTone = 'info' | 'success' | 'warning' | 'danger';

/** Whether a toast of each tone hides by itself; one of no tone it knows stays until closed. */
const HIDES_BY_ITSELF: Readonly<Record<ToastTone, boolean>> = {
    info: true,
    success: true,
    warning: false,
    danger: false,
};

const SHOWN_FOR_MS = 6000;

// A live region's change is said only once the screen reader has taken in the region: a message there as the page
// loads, or in a toast a script just added, is said only if it is put back after a beat.
const ANNOUNCE_AFTER_MS = 250;

const SLIDE_IN_MS = 250;

const SLIDE_OUT_MS = 200;

const RTL = 'rtl';

/** By toast, its clock: listeners are added once, however often the toast is shown again. */
const clocks = new WeakMap<HTMLElement, Clock>();

/** By toast, its slide out while it runs: showing the toast again cancels it. */
const leaving = new WeakMap<HTMLElement, Animation>();

/** The toasts a script built: each is removed once it hides, so a page that says many keeps no pile of hidden ones. */
const built = new WeakSet<HTMLElement>();

/**
 * Shows each toast the page printed, but those printed `hidden`, which a script shows with showToast(), and moves the
 * region into each modal dialog while it is the topmost open one.
 */
export function installToasts(): void {
    for (const toast of document.querySelectorAll<HTMLElement>(TOAST)) {
        if (!toast.hidden) {
            showToast(toast);
        }
    }

    followModals();
}

/** Marks a toast a script built from a template: it is removed, not kept hidden, once it hides. */
export function removeOnceHidden(toast: HTMLElement): void {
    built.add(toast);
}

/**
 * Shows a toast: clears its `hidden`, says its message, slides it in from the inline end (it appears, under reduced
 * motion) and, for a success or an info, hides it after 6 seconds on screen. A second call shows it again, its 6
 * seconds from the start. Needs no installUiBehaviours(), but its close button does.
 */
export function showToast(toast: HTMLElement): void {
    let clock = clocks.get(toast);

    if (!clock) {
        clock = new Clock(toast);
        clocks.set(toast, clock);
    }

    leaving.get(toast)?.cancel();
    toast.hidden = false;
    clock.show();
}

/**
 * Slides a toast out to the inline end and hides it, `inert` meanwhile; at once under reduced motion. Hidden, not
 * removed, so a page may show it again; a cancelled slide leaves it shown.
 */
export function slideOut(toast: HTMLElement): void {
    clocks.get(toast)?.stop();

    if (!mayAnimate(toast)) {
        hide(toast);

        return;
    }

    const slide = toast.animate(
        {translate: ['0 0', offstage(toast)], opacity: [1, 0]},
        {duration: SLIDE_OUT_MS, easing: 'ease-in'},
    );
    // A slide cancelled by showToast() settles after it: by then a later slide may be the toast's.
    const release = (): void => {
        if (leaving.get(toast) === slide) {
            leaving.delete(toast);
            toast.inert = false;
        }
    };

    toast.inert = true;
    leaving.set(toast, slide);
    slide.finished.then(() => {
        hide(toast);
        release();
    }, release);
}

function hide(toast: HTMLElement): void {
    toast.hidden = true;

    if (built.has(toast)) {
        toast.remove();
    }
}

/** A toast's time on screen: it runs only while the pointer is off it and the focus out of it. */
class Clock {
    readonly #toast: HTMLElement;
    #announce: ReturnType<typeof setTimeout> | undefined;
    /** Puts the message's words back: set while they are out, waiting to be said. */
    #putBack: (() => void) | undefined;
    #expiry: ReturnType<typeof setTimeout> | undefined;
    #left = 0;
    #since = 0;
    #running = false;
    #hovered = false;
    #focused = false;

    constructor(toast: HTMLElement) {
        this.#toast = toast;
        toast.addEventListener('pointerenter', () => {
            this.#hovered = true;
            this.#pause();
        });
        toast.addEventListener('pointerleave', () => {
            this.#hovered = false;
            this.#resume();
        });
        toast.addEventListener('focusin', () => {
            this.#focused = true;
            this.#pause();
        });
        toast.addEventListener('focusout', ({relatedTarget}) => {
            if (!(relatedTarget instanceof Node && toast.contains(relatedTarget))) {
                this.#focused = false;
                this.#resume();
            }
        });
    }

    /** Takes the message out and puts it back after a beat, so it is said; the toast comes in, and its time starts, then. */
    show(): void {
        this.stop();

        const message = this.#toast.querySelector(MESSAGE);
        const words = message ? [...message.childNodes] : [];

        message?.replaceChildren();
        this.#putBack = () => {
            this.#putBack = undefined;
            message?.append(...words);
        };
        this.#enter();
        this.#announce = setTimeout(() => {
            this.#announce = undefined;
            this.#putBack?.();
            this.#start();
        }, ANNOUNCE_AFTER_MS);
    }

    /** Stops its time, and puts back a message still waiting to be said, so a toast hidden early keeps its words. */
    stop(): void {
        clearTimeout(this.#announce);
        clearTimeout(this.#expiry);
        this.#announce = undefined;
        this.#expiry = undefined;
        this.#running = false;
        this.#putBack?.();
    }

    // Held unseen, at the slide's start, while its message is out: it comes in with its words.
    #enter(): void {
        if (typeof this.#toast.animate !== 'function') {
            return;
        }

        const slides = mayAnimate(this.#toast);

        this.#toast.animate(
            slides ? {translate: [offstage(this.#toast), '0 0'], opacity: [0, 1]} : {opacity: [0, 1]},
            {duration: slides ? SLIDE_IN_MS : 0, delay: ANNOUNCE_AFTER_MS, easing: 'ease-out', fill: 'backwards'},
        );
    }

    #start(): void {
        const tone = this.#toast.dataset.tone;

        if (!(isToastTone(tone) && HIDES_BY_ITSELF[tone])) {
            return;
        }

        this.#left = SHOWN_FOR_MS;
        this.#running = true;
        this.#focused = this.#toast.contains(document.activeElement);
        this.#resume();
    }

    #pause(): void {
        if (this.#expiry === undefined) {
            return;
        }

        clearTimeout(this.#expiry);
        this.#expiry = undefined;
        this.#left -= now() - this.#since;
    }

    #resume(): void {
        if (!this.#running || this.#hovered || this.#focused || this.#expiry !== undefined) {
            return;
        }

        this.#since = now();
        this.#expiry = setTimeout(() => {
            this.#expiry = undefined;
            this.#running = false;
            slideOut(this.#toast);
        }, Math.max(this.#left, 0));
    }
}

function isToastTone(tone: string | undefined): tone is ToastTone {
    return tone !== undefined && Object.hasOwn(HIDES_BY_ITSELF, tone);
}

/** Its own width past where it sits, towards the inline end: right, or left on a right-to-left page. */
function offstage(toast: HTMLElement): string {
    return getComputedStyle(toast).direction === RTL ? '-100% 0' : '100% 0';
}
