/*
 * The hold protocol (README, "The hold protocol"): the attributes every copy of this package, and a script that writes
 * them by hand, keeps on a waiting button, so two waiters (the visit ladder and the captcha, a form's send and a report)
 * never overwrite each other. Internal: package.json exports only ./hold's API (README, "API") and ./send.
 *
 * - data-held-by: every reason holding the button; it is blocked while one does.
 * - data-busy-by: the held reasons that are working; spinner.css draws its ring from it.
 * - data-label-by: the held reasons that show waiting words, newest last. Meanwhile the idle label waits in the button:
 *   a <button>'s nodes in a <template data-idle-label> before the words, an input's value in data-idle-label. It comes
 *   back once the last of them lets go. While the words show, the button's inline min-inline-size holds its idle width,
 *   so they never move the layout; it goes when the idle label comes back.
 * - <html data-hold-guard>: the page guards held buttons (waits.js), so a hold blocks with aria-disabled="true" and the
 *   button keeps its focus; without it, with native disabled, the only block another script's own listeners respect.
 */

/** Every reason holding the button; it is blocked while one does. */
export const HELD = 'data-held-by';

/** The held reasons that are working: spinner.css's ring. */
export const BUSY = 'data-busy-by';

/** The held reasons that show waiting words, newest last; the idle label comes back once none is left. */
export const LABELLED = 'data-label-by';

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
 * How long a wait a press started (a form's send, a page script's request) shows only a shut button with its own
 * label: an answer within it never flashes a ring or words. One second per press, counted from the press.
 */
export const PRESS_GRACE_MS = 1000;

/**
 * Each button's last press (a click only the visitor makes, seen by the send hold's listener): the second of every wait
 * it starts counts from it, so a wait handed over within one press (a tracker's report, then the send) never starts
 * the second again. A wait no press of this copy's page started (a script's submit, a copy that boots nothing) counts
 * from its own hold.
 */
const pressedAt = new WeakMap();

/**
 * By button, the after-press wait in progress: the press's deadline, its timer while the second runs, and each reason
 * that holds the button for it, with the look it shows once the second is over. It goes with the last of them.
 */
const pressWaits = new WeakMap();

/** Notes the visitor's press on the button: the second of the waits it starts counts from now. */
export function notePress(button) {
    pressedAt.set(button, performance.now());
}

/** Whether any reason holds the button. */
export function isHeld(button) {
    return reasons(button, HELD).length > 0;
}

/** The space-separated words of one of the button's attributes: its reasons, or its declared waits. */
export function reasons(button, name) {
    return (button.getAttribute(name) ?? '').split(' ').filter(Boolean);
}

/** Adds `reason` to the button's list `name`, once. */
export function addReason(button, name, reason) {
    write(button, name, with_(reasons(button, name), reason));
}

/**
 * Holds the button for `reason` and returns the words it waits with: `label`'s, or with `waitingLabel` the page's (an
 * explicit `label` wins). Holding again moves it between busy and plain, and without words takes the reason's away.
 * With `afterPress`, a wait its press started, the button is shut at once with its own label, and the ring and the
 * words come together PRESS_GRACE_MS after the press (pressWaits): an answer within that never shows them. Another
 * after-press hold within it, of this reason or another, keeps that deadline and shows its newest look then; after
 * it, the look changes at once.
 */
export function placeHold(button, reason, {busy = false, label, waitingLabel = false, afterPress = false} = {}) {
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

// Shut, with the ring while `busy` and `label`'s words in place of the idle label, or plain without them.
function placeLook(button, reason, {busy = false, label}) {
    takeHold(button, reason);
    write(button, BUSY, busy ? with_(reasons(button, BUSY), reason) : without(reasons(button, BUSY), reason));

    const otherLabelled = without(reasons(button, LABELLED), reason);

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
function pressWaitOn(button, reason) {
    const running = pressWaits.get(button);

    if (running !== undefined && [...running.looks.keys()].some((each) => reasons(button, HELD).includes(each))) {
        return running;
    }

    clearTimeout(running?.timer);

    const now = performance.now();
    const startedAt = pressedAt.get(button) ?? (reasons(button, HELD).includes(reason) ? -Infinity : now);
    const wait = {deadline: startedAt + PRESS_GRACE_MS, looks: new Map()};

    if (wait.deadline > now) {
        // The looks wait out the second only while their reasons still hold the button: a release by any copy ends one.
        wait.timer = setTimeout(() => {
            wait.timer = undefined;
            wait.looks.forEach((look, each) => reasons(button, HELD).includes(each) && placeLook(button, each, look));
        }, wait.deadline - now);
    }

    pressWaits.set(button, wait);

    return wait;
}

// The reason no longer waits for the press: the wait goes with the last of its reasons, and its timer with it.
function leavePressWait(button, reason) {
    const wait = pressWaits.get(button);

    if (wait === undefined || !wait.looks.delete(reason) || wait.looks.size > 0) {
        return;
    }

    clearTimeout(wait.timer);
    pressWaits.delete(button);
}

/** Adds `reason` to the held ones and blocks the button, leaving its look (ring, words) as it is. */
export function takeHold(button, reason) {
    addReason(button, HELD, reason);
    block(button);
}

/**
 * Lets `reason` go and tells whether it held the button; the button opens once no reason holds it. A reason that does
 * not hold it changes nothing, so a button the page disabled stays disabled.
 */
export function liftHold(button, reason) {
    if (!reasons(button, HELD).includes(reason)) {
        return false;
    }

    leavePressWait(button, reason);
    write(button, HELD, without(reasons(button, HELD), reason));
    write(button, BUSY, without(reasons(button, BUSY), reason));
    write(button, LABELLED, without(reasons(button, LABELLED), reason));

    // Open first: a label swap that throws (a page script's markup) leaves an open button, never one shut for good.
    if (!isHeld(button)) {
        open(button);
    }

    showIdleLabelOnceUnlabelled(button);

    return true;
}

/** Blocks a held button the page's way: aria-disabled on a guarded page, native disabled elsewhere; never both. */
export function block(button) {
    if (button.ownerDocument.documentElement.hasAttribute(GUARD)) {
        button.setAttribute(ARIA_DISABLED, 'true');
        button.disabled = false;
    } else {
        button.disabled = true;
    }
}

// Both, whichever blocked it: the page may have switched to the guard while it was held.
function open(button) {
    button.removeAttribute(ARIA_DISABLED);
    button.disabled = false;
}

// The closest data-waiting-label: the button's own, then its form's (a form="…" button outside it included), then the
// page's on <html>. None: no words.
function pageWords(button) {
    const form = button.form;
    const from = button.hasAttribute(WAITING_LABEL) || form === null || form.contains(button) ? button : form;

    return from.closest(`[${WAITING_LABEL}]`)?.getAttribute(WAITING_LABEL);
}

// An image button shows a picture, and its alt names it: it gets no words.
function showsWords(button) {
    return !(isInput(button) && button.type === 'image');
}

function showWords(button, words) {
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

function keepIdleLabel(button) {
    keepIdleWidth(button);

    const template = button.ownerDocument.createElement('template');
    template.setAttribute(IDLE_LABEL, '');
    template.content.append(...button.childNodes);

    return template;
}

function showIdleLabelOnceUnlabelled(button) {
    if (reasons(button, LABELLED).length > 0) {
        return;
    }

    if (isInput(button)) {
        if (button.hasAttribute(IDLE_LABEL)) {
            // An empty one had no value: the browser's own "Submit", which an empty value would blank.
            const value = button.getAttribute(IDLE_LABEL);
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
function keepIdleWidth(button) {
    const width = getComputedStyle(button).inlineSize;

    if (width && width !== NO_WIDTH) {
        button.style.setProperty(IDLE_WIDTH, width);
    }
}

// Leaves no empty style attribute behind on a button that had none.
function dropIdleWidth(button) {
    button.style.removeProperty(IDLE_WIDTH);

    if (button.getAttribute('style') === '') {
        button.removeAttribute('style');
    }
}

function idleLabelOf(button) {
    return button.querySelector(`:scope > template[${IDLE_LABEL}]`);
}

function isInput(button) {
    return button.localName === 'input';
}

function with_(list, reason) {
    return list.includes(reason) ? list : [...list, reason];
}

function without(list, reason) {
    return list.filter((each) => each !== reason);
}

function write(button, name, list) {
    if (list.length > 0) {
        button.setAttribute(name, list.join(' '));
    } else {
        button.removeAttribute(name);
    }
}
