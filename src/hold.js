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
 */
import {BUSY, HELD, isHeld, LABELLED, reasons} from './held.js';

const IDLE_LABEL = 'data-idle-label';

// Held buttons that had focus: a browser drops it from a disabled button, and a keyboard user would start over from the
// top of the page once the button opens again.
const hadFocus = new WeakSet();

/**
 * Holds the button for `reason`: disabled, with the ring while `busy`, and `label`'s words in place of its own label.
 * Holding again moves it.
 */
export function hold(button, reason, {busy = false, label} = {}) {
    if (button.ownerDocument.activeElement === button) {
        hadFocus.add(button);
    }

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
 * The reasons holding the button, newest last, as a fresh array: a waiter reads them to decide whether to join a wait
 * already in progress, without knowing the attribute they live in.
 */
export function heldBy(button) {
    return reasons(button, HELD);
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

    if (!isHeld(button) && hadFocus.delete(button) && isUnfocused(button.ownerDocument)) {
        button.focus();
    }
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
