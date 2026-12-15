import {moveFocusTo} from './helpers.js';

/** A refused field where the page opted in, on <body> or one form. */
const OPTED_IN_INVALID_FIELDS = '[data-focus-invalid] [aria-invalid="true"]';

/** Where the page opted in, its error message that names no field on it: the focus falls back to it. */
const OPTED_IN_FALLBACKS = '[data-focus-invalid] [data-focus-invalid-fallback]';

/** A set of radios refused as one: its checked radio, else its first enabled one, takes the focus for it. */
const RADIO_GROUP = '[role="radiogroup"], fieldset';

const ENABLED_RADIOS = 'input[type="radio"]:not(:disabled)';

/** A refused field scrolls to the middle of the screen: its label above and its error line below show. */
const SCROLLED_TO_MIDDLE: ScrollIntoViewOptions = {block: 'center'};

const OPEN_MODAL = 'dialog:modal';

/**
 * checkVisibility()'s checks for a field a person can see and focus: visibility: hidden takes no focus, opacity: 0
 * shows nothing.
 */
const SEEN: CheckVisibilityOptions = {visibilityProperty: true, opacityProperty: true};

/** The computed visibility values that hide an element. */
const HIDING_VISIBILITIES = new Set(['hidden', 'collapse']);

/**
 * data-focus-invalid: the first refused field takes the focus; when none does (none is refused, or none can take it),
 * the page's data-focus-invalid-fallback message does. A field always wins over the message. Nothing moves while a
 * modal is open: its own autofocus owns the focus.
 */
export function focusInvalidOnLoad(): void {
    if (document.querySelector(OPEN_MODAL)) {
        return;
    }

    if (!focusRefusedField()) {
        focusFallback();
    }
}

// A refused field inside a dialog is its autofocus's to focus. A hidden one (a textarea an editor replaced, a file
// input a button stands for) is skipped for the next one seen, as is one that takes no focus (a disabled field, a radio
// group with no enabled radio). preventScroll, then centred: the browser scrolls only as far as the caret, so a field
// at the bottom of the screen would keep its error line below the fold. Tells whether one took the focus.
function focusRefusedField(): boolean {
    for (const refused of document.querySelectorAll<HTMLElement>(OPTED_IN_INVALID_FIELDS)) {
        const field = !refused.closest('dialog') && isSeen(refused) ? fieldOf(refused) : null;

        if (field && takesFocus(field)) {
            refused.scrollIntoView(SCROLLED_TO_MIDDLE);

            return true;
        }
    }

    return false;
}

// The message (an error summary, a refusal that names no field) takes no focus of its own: one without a tabindex gets
// tabindex="-1", so script can focus it and Tab still skips it. Skipped as a field is: inside a dialog, hidden, or
// taking no focus. Focus scrolls it into view as the browser does, only when it is out of view: it reads from its
// start, with no label or error line around it to show.
function focusFallback(): void {
    for (const message of document.querySelectorAll<HTMLElement>(OPTED_IN_FALLBACKS)) {
        if (!message.closest('dialog') && isSeen(message)) {
            moveFocusTo(message);

            if (document.activeElement === message) {
                return;
            }
        }
    }
}

/** The control that takes the focus for a refused element: a radio group's checked radio, else its first enabled one. */
function fieldOf(refused: HTMLElement): HTMLElement | null {
    if (!refused.matches(RADIO_GROUP)) {
        return refused;
    }

    const radios = [...refused.querySelectorAll<HTMLInputElement>(ENABLED_RADIOS)];

    return radios.find((radio) => radio.checked) ?? radios[0] ?? null;
}

// focus() refuses quietly (a disabled field, a radio hidden inside a group seen): only the focus it moved counts.
function takesFocus(field: HTMLElement): boolean {
    field.focus({preventScroll: true});

    return document.activeElement === field;
}

// Without checkVisibility() (Safari before 17.4), a field is seen when it has a box and its visibility shows it.
function isSeen(field: Element): boolean {
    if ('checkVisibility' in Element.prototype) {
        return field.checkVisibility(SEEN);
    }

    return field.getClientRects().length > 0 && !HIDING_VISIBILITIES.has(getComputedStyle(field).visibility);
}
