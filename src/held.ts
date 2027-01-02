/*
 * The hold protocol (README, "The hold protocol"): the attributes every copy of this package, and a script that writes
 * them by hand, keeps on a waiting button, so two waiters never overwrite each other. Internal: its public API is
 * ./hold.
 */
import {now} from './clock.js';
import {once} from './helpers.js';

/** A button a wait holds: a `<button>`, or an `<input>` button. */
export type Holdable = HTMLButtonElement | HTMLInputElement;

/** How a hold looks, and when it starts to (hold()'s README entry). */
export interface HoldOptions {
    busy?: boolean;
    label?: string;
    waitingLabel?: boolean;
    afterPress?: boolean;
}

/** What a reason shows on the button it holds: the busy ring, and words in place of its label. */
interface Look {
    busy?: boolean;
    label?: string | undefined;
}

/** A press's wait in progress on one button (pressWaitOn()). */
interface PressWait {
    deadline: number;
    timer?: ReturnType<typeof setTimeout> | undefined;
    looks: Map<string, Look>;
}

/** Every reason holding the button; it is blocked while one does. */
export const HELD = 'data-held-by';

/** The held reasons that are working: spinner.css's ring. */
const BUSY = 'data-busy-by';

/** The held reasons that show waiting words, newest last; the idle label comes back once none is left. */
const LABELLED = 'data-label-by';

/** On <html>: held buttons are blocked by aria-disabled and the guard's listeners, not native disabled. */
export const GUARD = 'data-hold-guard';

const ARIA_DISABLED = 'aria-disabled';
const IDLE_LABEL = 'data-idle-label';
// The idle width a button keeps while its words show.
const IDLE_WIDTH = 'min-inline-size';
// The browser computes no width for a button it does not render (display: none): there is no layout to keep.
const NO_WIDTH = 'auto';
// The page's waiting words, from the app's markup: on the button, its form or the page's <html>.
const WAITING_LABEL = 'data-waiting-label';

/**
 * Before this, a press's wait shows only a shut button with its own label: a quick answer never flashes the ring or
 * words.
 */
const PRESS_GRACE_MS = 1000;

/**
 * Each button's last press (a click only the visitor makes, seen by the send hold's listener): the second of every wait
 * it starts counts from it, so a wait handed over within one press (a tracker's report, then the send) never starts
 * the second again. A wait no press of this copy's page started (a script's submit, a copy that boots nothing) counts
 * from its own hold.
 */
const pressedAt = new WeakMap<Element, number>();

/**
 * By button, the after-press wait in progress: the press's deadline, its timer while the second runs, and each reason
 * that holds the button for it, with the look it shows once the second is over. It goes with the last of them.
 */
const pressWaits = new WeakMap<Holdable, PressWait>();

/** The page's width when a button last took its idle width, or at the last resize since. */
let pageWidth = 0;

/** Notes the visitor's press on the button: the second of the waits it starts counts from now. */
export function notePress(button: Element): void {
    pressedAt.set(button, now());
}

/** Whether any reason holds the button. */
export function isHeld(button: Element): boolean {
    return reasons(button, HELD).length > 0;
}

/** The space-separated words of one of the button's attributes: its reasons, or its declared waits. */
export function reasons(button: Element, name: string): string[] {
    return (button.getAttribute(name) ?? '').split(' ').filter(Boolean);
}

export function addReason(button: Element, name: string, reason: string): void {
    write(button, name, including(reasons(button, name), reason));
}

/**
 * hold() on the button alone, without the status region; returns the words it waits with. An after-press look waits
 * out the press's second (pressWaitOn); a hold within it shows its newest look then.
 */
export function placeHold(
    button: Holdable,
    reason: string,
    {busy = false, label, waitingLabel = false, afterPress = false}: HoldOptions = {},
): string | undefined {
    label ??= waitingLabel ? pageWords(button) : undefined;

    const look = {busy, label};
    const wait = afterPress && (busy || label) ? pressWaitOn(button, reason) : undefined;

    if (wait === undefined) {
        leavePressWait(button, reason);
        placeLook(button, reason, look);
    } else if (wait.timer === undefined) {
        wait.looks.set(reason, look);
        placeLook(button, reason, look);
    } else {
        wait.looks.set(reason, look);
        placeLook(button, reason, {});
    }

    return label || undefined;
}

function placeLook(button: Holdable, reason: string, {busy = false, label}: Look): void {
    takeHold(button, reason);
    write(button, BUSY, busy ? including(reasons(button, BUSY), reason) : excluding(reasons(button, BUSY), reason));

    const otherLabelled = excluding(reasons(button, LABELLED), reason);

    // Last: the block is already on, so a label swap that throws leaves the button held and unpressable.
    if (label && showsWords(button)) {
        write(button, LABELLED, [...otherLabelled, reason]);
        showWords(button, label);
    } else {
        write(button, LABELLED, otherLabelled);
        showIdleLabelOnceUnlabelled(button);
    }
}

// The press's wait in progress on the button, or a new one: its deadline is a second after the button's last press, or
// after now for a wait no press of this page started. A reason already holding the button outside one (plain, then
// busy) is past any second of its own: it changes at once. One whose reasons all let go through another copy is over.
function pressWaitOn(button: Holdable, reason: string): PressWait {
    const running = pressWaits.get(button);

    if (running !== undefined && [...running.looks.keys()].some((each) => reasons(button, HELD).includes(each))) {
        return running;
    }

    clearTimeout(running?.timer);

    const current = now();
    const startedAt = pressedAt.get(button) ?? (reasons(button, HELD).includes(reason) ? -Infinity : current);
    const wait: PressWait = {deadline: startedAt + PRESS_GRACE_MS, looks: new Map()};

    if (wait.deadline > current) {
        // The looks wait out the second only while their reasons still hold the button: a release by any copy ends one.
        wait.timer = setTimeout(() => {
            wait.timer = undefined;
            wait.looks.forEach((look, each) => reasons(button, HELD).includes(each) && placeLook(button, each, look));
        }, wait.deadline - current);
    }

    pressWaits.set(button, wait);

    return wait;
}

// The reason no longer waits for the press: the wait goes with the last of its reasons, and its timer with it.
function leavePressWait(button: Holdable, reason: string): void {
    const wait = pressWaits.get(button);

    if (wait === undefined || !wait.looks.delete(reason) || wait.looks.size > 0) {
        return;
    }

    clearTimeout(wait.timer);
    pressWaits.delete(button);
}

/** Adds `reason` to the held ones and blocks the button, leaving its look (ring, words) as it is. */
export function takeHold(button: Holdable, reason: string): void {
    addReason(button, HELD, reason);
    block(button);
}

/**
 * Lets `reason` go and tells whether it held the button; the button opens once no reason holds it. A reason that does
 * not hold it changes nothing, so a button the page disabled stays disabled.
 */
export function liftHold(button: Holdable, reason: string): boolean {
    if (!reasons(button, HELD).includes(reason)) {
        return false;
    }

    leavePressWait(button, reason);
    write(button, HELD, excluding(reasons(button, HELD), reason));
    write(button, BUSY, excluding(reasons(button, BUSY), reason));
    write(button, LABELLED, excluding(reasons(button, LABELLED), reason));

    // Open first: a label swap that throws (a page script's markup) leaves an open button, never one shut for good.
    if (!isHeld(button)) {
        open(button);
    }

    showIdleLabelOnceUnlabelled(button);

    return true;
}

export function block(button: Holdable): void {
    if (button.ownerDocument.documentElement.hasAttribute(GUARD)) {
        button.setAttribute(ARIA_DISABLED, 'true');
        button.disabled = false;
    } else {
        button.disabled = true;
    }
}

// Both, whichever blocked it: the page may have switched to the guard while it was held.
function open(button: Holdable): void {
    button.removeAttribute(ARIA_DISABLED);
    button.disabled = false;
}

// The closest data-waiting-label: the button's own, then its form's (a form="…" button outside it included), then the
// page's on <html>. None: no words.
function pageWords(button: Holdable): string | undefined {
    const form = button.form;
    const from = button.hasAttribute(WAITING_LABEL) || form === null || form.contains(button) ? button : form;

    return from.closest(`[${WAITING_LABEL}]`)?.getAttribute(WAITING_LABEL) ?? undefined;
}

// An image button shows a picture, and its alt names it: it gets no words.
function showsWords(button: Holdable): boolean {
    return !(isInput(button) && button.type === 'image');
}

function showWords(button: Holdable, words: string): void {
    if (isInput(button)) {
        if (!button.hasAttribute(IDLE_LABEL)) {
            keepIdleWidth(button);
            button.setAttribute(IDLE_LABEL, button.getAttribute('value') ?? '');
        }

        button.setAttribute('value', words);

        return;
    }

    button.replaceChildren(idleLabelOf(button) ?? keepIdleLabel(button), words);
}

function keepIdleLabel(button: Holdable): HTMLTemplateElement {
    keepIdleWidth(button);

    const template = button.ownerDocument.createElement('template');
    template.setAttribute(IDLE_LABEL, '');
    template.content.append(...button.childNodes);

    return template;
}

function showIdleLabelOnceUnlabelled(button: Holdable): void {
    if (reasons(button, LABELLED).length > 0) {
        return;
    }

    if (isInput(button)) {
        const value = button.getAttribute(IDLE_LABEL);

        if (value !== null) {
            // An empty one had no value: the browser's own "Submit", which an empty value would blank.
            button.removeAttribute(IDLE_LABEL);

            if (value === '') {
                button.removeAttribute('value');
            } else {
                button.setAttribute('value', value);
            }

            dropIdleWidth(button);
        }

        return;
    }

    const template = idleLabelOf(button);

    if (template !== null) {
        button.replaceChildren(template.content);
        dropIdleWidth(button);
    }
}

// Measured once, with the idle label still in: a later reason's words keep the same width. The computed inline size
// is the box the page laid out, whatever the writing mode, box-sizing or a transform.
function keepIdleWidth(button: Holdable): void {
    const width = getComputedStyle(button).inlineSize;

    if (width && width !== NO_WIDTH) {
        button.style.setProperty(IDLE_WIDTH, width);
        pageWidth = currentPageWidth();
        dropIdleWidthsOnNarrowerPage();
    }
}

// A phone turned meanwhile: the width of the wider page would make this one wider than its screen. Not capped by a
// min(…, 100%) instead: a percentage counts for nothing in a parent as wide as its content (a flex item's form), so the
// button would shrink to its words there. Found on the page, not kept in a list: a waiting button may leave it for good.
const dropIdleWidthsOnNarrowerPage = once(() => {
    addEventListener('resize', () => {
        const width = currentPageWidth();

        if (width < pageWidth) {
            document.querySelectorAll<Holdable>(`[${LABELLED}]`).forEach(dropIdleWidth);
        }

        pageWidth = width;
    });
});

// Not innerWidth, which grows with a page that is wider than a phone's screen.
function currentPageWidth(): number {
    return document.documentElement.clientWidth;
}

// Leaves no empty style attribute behind on a button that had none.
function dropIdleWidth(button: Holdable): void {
    button.style.removeProperty(IDLE_WIDTH);

    if (button.getAttribute('style') === '') {
        button.removeAttribute('style');
    }
}

function idleLabelOf(button: Holdable): HTMLTemplateElement | null {
    return button.querySelector<HTMLTemplateElement>(`:scope > template[${IDLE_LABEL}]`);
}

function isInput(button: Holdable): button is HTMLInputElement {
    return button.localName === 'input';
}

function including(list: string[], reason: string): string[] {
    return list.includes(reason) ? list : [...list, reason];
}

function excluding(list: string[], reason: string): string[] {
    return list.filter((each) => each !== reason);
}

function write(button: Element, name: string, list: string[]): void {
    if (list.length > 0) {
        button.setAttribute(name, list.join(' '));
    } else {
        button.removeAttribute(name);
    }
}
