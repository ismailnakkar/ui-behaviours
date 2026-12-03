/**
 * One way for every waiter to hold a button: the reasons holding it live on the button, so two waiters (the visit
 * ladder and the captcha, a form's send and a script) never overwrite each other, and a script that cannot import
 * this writes the same attributes by the same rules.
 *
 * - data-held-by: every reason holding the button; it is disabled while one does.
 * - data-busy-by: the held reasons that are working; aria-busy="true" (spinner.css's ring) while one is.
 * - data-label-by: the held reasons that show waiting words, newest last. Meanwhile the idle label waits in the button:
 *   a <button>'s nodes in a <template data-idle-label> before the words, an input's value in data-idle-label. It comes
 *   back once the last of them lets go.
 * - data-opened: the button has been open since the page loaded (written once, kept after), so a waiter can tell a
 *   first wait, before any press was possible, from a hold after a press.
 */
import {BUSY, HELD, isHeld, LABELLED, OPENED, reasons} from './held.js';

const IDLE_LABEL = 'data-idle-label';
// The page's waiting words, from the app's markup: on the button, its form or the page's <html>.
const WAITING_LABEL = 'data-waiting-label';

// Held buttons that had focus: a browser drops it from a disabled button, and a keyboard user would start over from the
// top of the page once the button opens again.
const hadFocus = new WeakSet();

/**
 * Holds the button for `reason`: disabled, with the ring while `busy`, and words in place of its own label: `label`'s,
 * or with `words` the page's (an explicit `label` wins). Holding again moves it.
 */
export function hold(button, reason, {busy = false, label, words = false} = {}) {
    if (button.ownerDocument.activeElement === button) {
        hadFocus.add(button);
    }

    // A button this hold finds open could be pressed until now (a send or a report holds it after its press), so its
    // first wait is over; a disabled one (printed held, or by the page) could not.
    if (!isHeld(button) && !button.matches(':disabled')) {
        markOpened(button);
    }

    label ??= words ? pageWords(button) : undefined;

    // Firefox brings a control's disabled state back on a reload or a Back without the cache, with no hold behind it.
    button.setAttribute('autocomplete', 'off');
    write(button, HELD, with_(reasons(button, HELD), reason));
    write(button, BUSY, busy ? with_(reasons(button, BUSY), reason) : without(reasons(button, BUSY), reason));

    const otherLabelled = without(reasons(button, LABELLED), reason);

    if (label && showsWords(button)) {
        write(button, LABELLED, [...otherLabelled, reason]);
        showWords(button, label);
    } else {
        write(button, LABELLED, otherLabelled);
    }

    sync(button);
}

/**
 * Whether the button is held and has not been open since the page loaded: its first wait, before any press was
 * possible. A waiter that only joins a first wait asks this; a button nothing holds is not waiting.
 */
export function waitsToOpen(button) {
    return isHeld(button) && !button.hasAttribute(OPENED);
}

/**
 * Lets `reason` go; the button opens once no reason holds it, and takes focus back if it had it and nothing else took
 * it meanwhile. A reason that does not hold it changes nothing.
 */
export function release(button, reason) {
    if (!reasons(button, HELD).includes(reason)) {
        return;
    }

    write(button, HELD, without(reasons(button, HELD), reason));
    write(button, BUSY, without(reasons(button, BUSY), reason));
    write(button, LABELLED, without(reasons(button, LABELLED), reason));
    sync(button);

    if (isHeld(button)) {
        return;
    }

    markOpened(button);

    if (hadFocus.delete(button) && isUnfocused(button.ownerDocument)) {
        button.focus();
    }
}

function markOpened(button) {
    button.setAttribute(OPENED, '');
}

// The closest data-waiting-label: the button's own, then its form's (a form="…" button outside it included), then the
// page's on <html>. None: no words.
function pageWords(button) {
    const form = button.form;
    const from = button.hasAttribute(WAITING_LABEL) || form === null || form.contains(button) ? button : form;

    return from.closest(`[${WAITING_LABEL}]`)?.getAttribute(WAITING_LABEL);
}

function isUnfocused(document) {
    return document.activeElement === null || document.activeElement === document.body;
}

function sync(button) {
    button.disabled = isHeld(button);

    if (reasons(button, BUSY).length > 0) {
        button.setAttribute('aria-busy', 'true');
    } else {
        button.removeAttribute('aria-busy');
    }

    if (reasons(button, LABELLED).length === 0) {
        showIdleLabel(button);
    }
}

// An image button shows a picture, and its alt names it: it gets no words.
function showsWords(button) {
    return !(isInput(button) && button.type === 'image');
}

function showWords(button, words) {
    if (isInput(button)) {
        if (!button.hasAttribute(IDLE_LABEL)) {
            button.setAttribute(IDLE_LABEL, button.getAttribute('value') ?? '');
        }

        button.setAttribute('value', words);

        return;
    }

    button.replaceChildren(idleLabelOf(button) ?? keepIdleLabel(button), words);
}

function keepIdleLabel(button) {
    const template = button.ownerDocument.createElement('template');
    template.setAttribute(IDLE_LABEL, '');
    template.content.append(...button.childNodes);

    return template;
}

function showIdleLabel(button) {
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
        }

        return;
    }

    const template = idleLabelOf(button);

    if (template !== null) {
        button.replaceChildren(template.content);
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
