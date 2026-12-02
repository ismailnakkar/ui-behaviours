/**
 * One way for every waiter to hold a button: the reasons holding it live on the button, so two waiters (the visit
 * ladder and the captcha, a form's send and a script) never overwrite each other, and a script that cannot import
 * this (laravel-captcha's widget) writes the same two attributes by the same rules.
 *
 * - data-held-by: every reason holding the button; it is disabled while one does.
 * - data-busy-by: the held reasons that are working; aria-busy="true" (spinner.css's ring) while one is.
 */
const HELD = 'data-held-by';
const BUSY = 'data-busy-by';

// Held buttons that had focus: a browser drops it from a disabled button, and a keyboard user would start over from the
// top of the page once the button opens again.
const hadFocus = new WeakSet();

/** Holds the button for `reason`: disabled, with the ring while it is busy (the default). Holding again moves it. */
export function hold(button, reason, {busy = true} = {}) {
    if (button.ownerDocument.activeElement === button) {
        hadFocus.add(button);
    }

    // Firefox brings a control's disabled state back on a reload or a Back without the cache, with no hold behind it.
    button.setAttribute('autocomplete', 'off');
    write(button, HELD, with_(reasons(button, HELD), reason));
    write(button, BUSY, busy ? with_(reasons(button, BUSY), reason) : without(reasons(button, BUSY), reason));
    sync(button);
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
    sync(button);

    if (!isHeld(button) && hadFocus.delete(button) && isUnfocused(button.ownerDocument)) {
        button.focus();
    }
}

function isUnfocused(document) {
    return document.activeElement === null || document.activeElement === document.body;
}

/** Whether any reason holds the button. */
export function isHeld(button) {
    return reasons(button, HELD).length > 0;
}

function sync(button) {
    button.disabled = isHeld(button);

    if (reasons(button, BUSY).length > 0) {
        button.setAttribute('aria-busy', 'true');
    } else {
        button.removeAttribute('aria-busy');
    }
}

function reasons(button, name) {
    return (button.getAttribute(name) ?? '').split(' ').filter(Boolean);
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
