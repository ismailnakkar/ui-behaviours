/**
 * data-submit-on-change: the field's form is sent when it changes. requestSubmit(), not submit(): the browser checks
 * the fields, and data-confirm and the send's hold apply (with no submitter, the form's first submit button shows the
 * ring and the waiting words, a second later).
 */
export function submitOnChange({target}: Event): void {
    // Only a field in a form has one to send.
    if (target instanceof Element && target.hasAttribute('data-submit-on-change') && 'form' in target
        && target.form instanceof HTMLFormElement) {
        target.form.requestSubmit();
    }
}
