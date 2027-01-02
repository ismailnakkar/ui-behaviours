import {type Holdable, notePress} from './held.js';

/** The forms whose submit event of this moment is a script's second one. */
const resubmitting = new WeakSet<HTMLFormElement>();

/**
 * Sends a form whose submit a behaviour had stopped, by the button that was pressed; without it when it left the form
 * meanwhile. The browser sends no form that left the page. Nothing asks the person again (isResubmit()), and the send's
 * second counts from now.
 */
export function resubmit(form: HTMLFormElement, pressed: Holdable | null): void {
    const submitter = pressed?.isConnected && pressed.form === form ? pressed : null;

    if (submitter) {
        notePress(submitter);
    }

    resubmitting.add(form);

    try {
        form.requestSubmit(submitter);
    } finally {
        resubmitting.delete(form);
    }
}

/** Whether the submit event now handled is resubmit()'s: the person answered its questions already. */
export function isResubmit(form: HTMLFormElement): boolean {
    return resubmitting.has(form);
}
