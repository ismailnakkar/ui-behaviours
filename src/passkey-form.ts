import {hold, release} from './hold.js';
import type {Holdable} from './held.js';
import {submitButtons} from './helpers.js';
import {textIn} from './laravel-request.js';
import {askPasskey, type PasskeyAnswer} from './passkey-question.js';
import {clearProblem, sayProblem} from './problem.js';

/** The reason a passkey's question holds its button by. */
const PASSKEY = 'passkey';

/** data-passkey on a page: asks the browser, sends its answer and leaves for the page the server names. */
export async function usePasskey(form: HTMLFormElement, submitter: Holdable | null): Promise<void> {
    clearProblem(form);

    if (submitter) {
        hold(submitter, PASSKEY, {busy: true, waitingLabel: true, afterPress: true});
    }

    const answer = await askPasskey(form, submitter);

    // The button stays shut until the next page is there.
    if (isLeaving(answer)) {
        return;
    }

    if (submitter) {
        release(submitter, PASSKEY);
    }

    if (answer.kind === 'failed') {
        sayProblem(form, answer.problem);
    }
}

/** A page back from the back-forward cache (Back after a sign-in) may ask again. */
export function releasePasskeyForms({persisted}: PageTransitionEvent): void {
    if (persisted) {
        for (const form of document.querySelectorAll<HTMLFormElement>('form[data-passkey]')) {
            submitButtons(form).forEach((button) => release(button, PASSKEY));
        }
    }
}

function isLeaving(answer: PasskeyAnswer): boolean {
    if (answer.kind === 'signed-in') {
        location.assign(answer.url);

        return true;
    }

    if (answer.kind !== 'answered') {
        return false;
    }

    const redirect = textIn(answer.fields, 'redirect');

    if (redirect) {
        location.assign(redirect);
    } else {
        location.reload();
    }

    return true;
}
