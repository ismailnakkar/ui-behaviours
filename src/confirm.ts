import {notePress} from './held.js';

/** data-confirm: a form, or its pressed submit button, asks its question before it sends; only a yes sends. */
export function confirmSubmit(event: SubmitEvent): void {
    if (event.defaultPrevented || !(event.target instanceof HTMLFormElement)) {
        return;
    }

    const message = event.submitter?.dataset.confirm ?? event.target.dataset.confirm;

    if (!message) {
        return;
    }

    if (!confirm(message)) {
        event.preventDefault();
    } else if (event.submitter) {
        // The dialog blocked the page while the visitor read it: the OK is the press its send's second counts from.
        notePress(event.submitter);
    }
}
