/*
 * Passkeys, and confirming that it is still the owner (README, "Passkeys and confirming"), over @laravel/passkeys. Its
 * own entry, so a page without them never loads the library. The server decides everything: this only asks.
 */
import {Passkeys} from '@laravel/passkeys';
import {DIALOG, once, setHidden, submitMethod, submitterOf} from './helpers.js';
import {laravelHeaders} from './laravel-request.js';
import {dropProof, purposeOf, sendWithProof} from './needs-proof.js';
import {releasePasskeyForms, usePasskey} from './passkey-form.js';
import {passkeyUseOf} from './passkey-question.js';
import {installProofWindow, sendInWindow} from './proof-window.js';
import {isResubmit} from './resubmit.js';

export {withProof} from './needs-proof.js';

const SUPPORTED = 'supported';
const UNSUPPORTED = 'unsupported';

/**
 * Listens for the forms that ask for a passkey (data-passkey) or wait for a proof (data-needs-proof) and for the
 * page's window (data-proof-window), and shows each data-if-passkeys element that fits the browser. Once per page,
 * before or after installUiBehaviours(), which it needs. Later calls do nothing.
 */
export const installPasskeys: () => void = once(() => {
    Passkeys.configure({fetch: {headers: laravelHeaders()}});
    installProofWindow();
    // On the window: after every listener of the document, the confirm's among them, whichever was installed first.
    window.addEventListener('submit', takeSubmit);
    // A page that comes back from the browser's cache would go on by itself otherwise, and send the form.
    window.addEventListener('pagehide', dropProof);
    window.addEventListener('pageshow', releasePasskeyForms);
    showWhatFits();
});

function takeSubmit(event: SubmitEvent): void {
    const form = event.target;
    const submitter = submitterOf(event);

    if (event.defaultPrevented || !(form instanceof HTMLFormElement) || submitMethod(form, submitter) === DIALOG) {
        return;
    }

    if (isTaken(form, submitter)) {
        event.preventDefault();
    }
}

// Whether the form is sent here, now or once the person confirmed; the browser sends every other one.
function isTaken(form: HTMLFormElement, submitter: ReturnType<typeof submitterOf>): boolean {
    const purpose = isResubmit(form) ? null : purposeOf(form, submitter);

    if (sendInWindow(form, submitter) || (purpose !== null && sendWithProof(form, submitter, purpose))) {
        return true;
    }

    if (passkeyUseOf(form) === null) {
        return false;
    }

    void usePasskey(form, submitter);

    return true;
}

function showWhatFits(): void {
    const fitting = Passkeys.isSupported() ? SUPPORTED : UNSUPPORTED;

    for (const element of document.querySelectorAll<HTMLElement | SVGElement>('[data-if-passkeys]')) {
        setHidden(element, element.dataset.ifPasskeys !== fitting);
    }
}
