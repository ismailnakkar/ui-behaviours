import {isField} from './helpers.js';

/** The element focused as the window lost focus: the window's return gives it focus again, its caret where it was. */
let focusedOnLeave: Element | null = null;

function isAutoselect(element: EventTarget | null): element is HTMLInputElement | HTMLTextAreaElement {
    return isField(element) && element.matches('[data-autoselect]');
}

export function noteFocusedOnLeave(): void {
    focusedOnLeave = document.activeElement;
}

/**
 * data-autoselect: the field's text is selected as it takes the focus. Script focus (showModal()'s autofocus too) only
 * places a caret. A window coming back to a field leaves its text as it was, so typing goes on where it stopped.
 */
export function autoselectOnFocus(event: FocusEvent): void {
    const returning = event.target === focusedOnLeave;

    focusedOnLeave = null;

    if (!returning) {
        autoselect(event);
    }
}

/** On click too: a focused field's press fires no focusin. */
export function autoselect({target}: Event): void {
    if (isAutoselect(target)) {
        target.select();
    }
}

/** WebKit collapses a selection the press landed in to a caret on release, after the click, unless mouseup is cancelled. */
export function keepAutoselection(event: MouseEvent): void {
    if (isAutoselect(event.target)) {
        event.preventDefault();
    }
}
