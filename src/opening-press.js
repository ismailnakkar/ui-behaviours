/*
 * One press opens a dialog (data-show-modal) and another sends a form in it: a double click, two quick Enters or a held
 * Enter does not do both.
 */

/** As long as a double click may take. */
const OPENING_MS = 500;

/** The dialog opened last, and when. */
let opened = {dialog: null, at: -Infinity};

/** When the press now under way was made; null between presses, when only a script submits. */
let pressed = null;

/** Whether the Enter key now down is the press that opened the dialog, or one right behind it. */
let enterOpened = false;

/** Capturing: ahead of every behaviour and the page's own listeners, for which an ignored press never happened. */
export function installOpeningPress() {
    // First: the two below go by it.
    document.addEventListener('pointerdown', startPress, {capture: true});
    document.addEventListener('keydown', startPress, {capture: true});
    // Not pointerup: the click it makes may come later.
    document.addEventListener('click', endPress, {capture: true});
    document.addEventListener('keyup', endPress, {capture: true});
    document.addEventListener('pointercancel', endPress, {capture: true});
    document.addEventListener('submit', ignoreSubmit, {capture: true});
    document.addEventListener('keydown', ignoreHeldEnter, {capture: true});
}

export function openByPress(dialog) {
    dialog.showModal();
    // Not the click's timeStamp: on a busy page that is long past by the time the dialog shows.
    opened = {dialog, at: performance.now()};
    enterOpened = true;
}

function startPress({timeStamp}) {
    pressed = timeStamp;
}

// Once its submit, which follows at once, is handled. A press that started meanwhile on a busy page stays under way.
function endPress() {
    const over = pressed;

    setTimeout(() => {
        pressed = pressed === over ? null : pressed;
    });
}

// By when the press was made: on a busy page a double click's second press is handled, or released, long after.
function isOpening() {
    return (pressed ?? performance.now()) - opened.at < OPENING_MS;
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
