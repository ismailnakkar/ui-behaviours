/*
 * One press opens a dialog (data-show-modal) and another sends a form in it: a double click, two quick Enters or a held
 * Enter does not do both.
 */

/** As long as a double click may take. */
const OPENING_MS = 500;

/** The dialog opened last, and when. */
let opened = {dialog: null, at: -Infinity};

/** How long the last press waited on a busy page before it was handled. */
let waited = 0;

/** Whether the Enter key now down is the press that opened the dialog, or one right behind it. */
let enterOpened = false;

/** Capturing: ahead of every behaviour and the page's own listeners, for which an ignored press never happened. */
export function installOpeningPress() {
    // First: the two below go by it.
    document.addEventListener('pointerdown', timePress, {capture: true});
    document.addEventListener('keydown', timePress, {capture: true});
    document.addEventListener('submit', ignoreSubmit, {capture: true});
    document.addEventListener('keydown', ignoreHeldEnter, {capture: true});
}

export function openByPress(dialog) {
    dialog.showModal();
    // Not the click's timeStamp: on a busy page that is long past by the time the dialog shows.
    opened = {dialog, at: performance.now()};
    // The opening press's own wait is over.
    waited = 0;
    enterOpened = true;
}

function timePress({timeStamp}) {
    waited = performance.now() - timeStamp;
}

// By when the press was made: on a page busy after the opening, a double click's second press is handled long after.
function isOpening() {
    return performance.now() - waited - opened.at < OPENING_MS;
}

function ignoreSubmit(event) {
    const {target: form, submitter} = event;
    const inside = opened.dialog?.contains(form) || opened.dialog?.contains(submitter ?? null);

    if (inside && isOpening() && !closesDialog(form, submitter)) {
        event.preventDefault();
        event.stopImmediatePropagation();
    }
}

// Its repeats would press whatever the dialog focused: the button that sends, or a field of its form.
function ignoreHeldEnter(event) {
    if (event.key !== 'Enter') {
        return;
    }

    if (!event.repeat) {
        enterOpened = isOpening();
    } else if (enterOpened) {
        event.preventDefault();
        event.stopImmediatePropagation();
    }
}

// The attributes: a field named "method" hides form.method.
function closesDialog(form, submitter) {
    const method = submitter?.getAttribute('formmethod') ?? form.getAttribute('method');

    return method?.toLowerCase() === 'dialog';
}
