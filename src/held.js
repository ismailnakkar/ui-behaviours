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
 * Holds the button for `reason` and returns the words it waits with: `label`'s, or with `words` the page's (an
 * explicit `label` wins). Holding again moves it between busy and quiet, and without words takes the reason's away.
 */
export function placeHold(button, reason, {busy = false, label, words = false} = {}) {
    label ??= words ? pageWords(button) : undefined;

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

    return label || undefined;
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

    write(button, HELD, without(reasons(button, HELD), reason));
    write(button, BUSY, without(reasons(button, BUSY), reason));
    write(button, LABELLED, without(reasons(button, LABELLED), reason));
    showIdleLabelOnceUnlabelled(button);

    if (!isHeld(button)) {
        open(button);
    }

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
