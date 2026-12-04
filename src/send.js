/*
 * The send hold, on every form: a second submit refused, the form's submit buttons held while it sends. It boots the
 * page's holds too: the guard, and the declared waits (waits.js). Its own entry (./send), free of side effects, for a
 * page that runs no installUiBehaviours(): a closed link-page bundle.
 */
import {closestTo, DIALOG, GET, NEW_TAB, once, submitMethod, submitTarget} from './helpers.js';
import {isHeld, liftHold, notePress, placeHold} from './held.js';
import {adoptDeclaredWaits, guardHeldButtons} from './waits.js';

const SUBMITTING = 'data-submitting';
// The reason a form's send holds its buttons by (held.js).
const SENDING = 'sending';
// On a form or a submit button: the answer may keep the page (a download, a magnet: link), so the send lets go after
// KEPT_PAGE_MS and the next press posts.
const KEEPS_PAGE = 'data-submit-keeps-page';
const KEPT_PAGE_MS = 5000;

/** A kept page's send, by form: its pending let-go. */
const sendTimers = new WeakMap();

/** Listens on the document; installUiBehaviours() calls it after data-confirm's listener. Later calls do nothing. */
export const installSendHold = once(() => {
    // The guard first: the declared waits are then held the guarded way.
    guardHeldButtons(document);
    adoptDeclaredWaits(document);
    document.addEventListener('submit', submitOnce);
    // Capture: seen before any page listener cancels the press.
    document.addEventListener('click', notePresses, {capture: true});
    window.addEventListener('pageshow', releaseSubmitted);
});

// Every form: refuses a second submit, and holds the form's submit buttons (the pressed one with the ring and the
// waiting words a second later) one task later: the browser builds the form data after the submit event, and a
// submitter disabled in it would drop its name and value. A send that leaves this page alone (a dialog's, another
// tab's) is left alone, and so is a submit a later listener cancelled to send it itself, which the task-later check
// finds.
function submitOnce(event) {
    const form = event.target;

    if (event.defaultPrevented || !(form instanceof HTMLFormElement) || leavesAlone(form, event.submitter)) {
        return;
    }

    // A GET form only loads a page: a newer search replaces the one loading, as the browser has it.
    if (form.hasAttribute(SUBMITTING) && submitMethod(form, event.submitter) !== GET) {
        event.preventDefault();

        return;
    }

    form.setAttribute(SUBMITTING, '');
    setTimeout(() => {
        if (event.defaultPrevented) {
            form.removeAttribute(SUBMITTING);

            return;
        }

        holdButtons(form, event.submitter);

        if (form.hasAttribute(KEEPS_PAGE) || event.submitter?.hasAttribute(KEEPS_PAGE)) {
            sendTimers.set(form, setTimeout(() => letGo(form), KEPT_PAGE_MS));
        }
    });
}

// A dialog's own form (method="dialog") only closes it, and another tab leaves this one.
function leavesAlone(form, submitter) {
    return submitMethod(form, submitter) === DIALOG || submitTarget(form, submitter) === NEW_TAB
        || (submitter !== null && submitter === pressedToAnotherTab);
}

// The button last pressed with Cmd, Ctrl or Shift, which Chrome answers in another tab or window: this page stays.
let pressedToAnotherTab = null;

// Only the visitor's press is noted for its waits' second: a script's click (a tracker sending the press on after its
// report) is part of the press already made.
function notePresses(event) {
    // The button, not its icon or label that took the click.
    const button = closestTo(event, 'button, input');

    pressedToAnotherTab = event.metaKey || event.ctrlKey || event.shiftKey ? button : null;

    if (event.isTrusted && button !== null) {
        notePress(button);
    }
}

// A button already disabled by the page (and held by no one) stays the page's: it is never held, so never opened. The
// pressed button, or the first one when a script sent the form, is the one working: it shows the ring beside the
// waiting words, so they never read as a stall, a second after the press (held.js's press wait), so a send answered
// sooner shows neither. The others are only shut.
function holdButtons(form, pressed) {
    const buttons = submitButtons(form);
    const working = pressed ?? buttons[0];

    for (const button of buttons) {
        // :disabled, not .disabled: a disabled fieldset disables the button without setting it.
        if (!button.matches(':disabled') || isHeld(button)) {
            const sends = button === working;
            // Not hold(): the page is on its way out (the browser shows its own progress), so nothing is said.
            placeHold(button, SENDING, {busy: sends, waitingLabel: sends, afterPress: true});
        }
    }
}

// A page back from the back-forward cache (Back from a payment page) may send its forms again.
function releaseSubmitted({persisted}) {
    if (persisted) {
        for (const form of document.querySelectorAll(`form[${SUBMITTING}]`)) {
            letGo(form);
        }
    }
}

function letGo(form) {
    clearTimeout(sendTimers.get(form));
    sendTimers.delete(form);
    form.removeAttribute(SUBMITTING);

    for (const button of submitButtons(form)) {
        liftHold(button, SENDING);
    }
}

// By form owner, not form.elements, which leaves image buttons out; form="…" ones outside the form count too.
function submitButtons(form) {
    return [...form.ownerDocument.querySelectorAll('button, input')]
        .filter((element) => element.form === form && (element.type === 'submit' || element.type === 'image'));
}
