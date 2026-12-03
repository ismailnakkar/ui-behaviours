/*
 * The send hold, on every form: a second submit refused, the form's submit buttons held while it sends. Its own entry
 * (./send), free of side effects, for a page that runs no installUiBehaviours(): a closed link-page bundle.
 */
import {closestTo, DIALOG, GET, NEW_TAB, once, submitMethod, submitTarget} from './helpers.js';
import {isHeld} from './held.js';
import {hold, release} from './hold.js';

const SUBMITTING = 'data-submitting';
// The reason a form's send holds its buttons by (hold.js).
const SENDING = 'sending';
// On a form or a submit button: the answer may keep the page (a download, a magnet: link), so the send lets go after
// KEPT_PAGE_MS and the next press posts.
const KEEPS_PAGE = 'data-submit-keeps-page';
const KEPT_PAGE_MS = 5000;
// The words a sending button shows, from the app's markup: on the button, its form or the page's <html>.
const WAITING_LABEL = 'data-waiting-label';

/** A kept page's send, by form: its pending let-go. */
const sendTimers = new WeakMap();

/** Listens on the document; installUiBehaviours() calls it after data-confirm's listener. Later calls do nothing. */
export const installSendHold = once(() => {
    document.addEventListener('submit', submitOnce);
    // Capture: seen before any page listener cancels the press.
    document.addEventListener('click', notePress, {capture: true});
    window.addEventListener('pageshow', releaseSubmitted);
});

// Every form: refuses a second submit, and holds the form's submit buttons (the pressed one with the waiting words)
// one task later: the browser builds the form data after the submit event, and a submitter disabled in it would drop
// its name and value. A send that leaves this page alone (a dialog's, another tab's) is left alone, and so is a submit
// a later listener cancelled to send it itself, which the task-later check finds.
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

function notePress(event) {
    // The button, not its icon or label that took the click.
    pressedToAnotherTab = event.metaKey || event.ctrlKey || event.shiftKey ? closestTo(event, 'button, input') : null;
}

// A button already disabled by the page (and held by no one) stays the page's: it is never held, so never opened. All
// are held quietly; the waiting words go on the pressed button, or the first one when a script sent the form.
function holdButtons(form, pressed) {
    const buttons = submitButtons(form);
    const working = pressed ?? buttons[0];

    for (const button of buttons) {
        // :disabled, not .disabled: a disabled fieldset disables the button without setting it.
        if (!button.matches(':disabled') || isHeld(button)) {
            hold(button, SENDING, button === working ? {label: waitingLabel(button)} : {});
        }
    }
}

// The closest data-waiting-label: the button's own, then its form's (a form="…" button outside it included), then the
// page's on <html>. None: no words.
function waitingLabel(button) {
    const from = button.hasAttribute(WAITING_LABEL) || button.form.contains(button) ? button : button.form;

    return from.closest(`[${WAITING_LABEL}]`)?.getAttribute(WAITING_LABEL);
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
        release(button, SENDING);
    }
}

// By form owner, not form.elements, which leaves image buttons out; form="…" ones outside the form count too.
function submitButtons(form) {
    return [...form.ownerDocument.querySelectorAll('button, input')]
        .filter((element) => element.form === form && (element.type === 'submit' || element.type === 'image'));
}
