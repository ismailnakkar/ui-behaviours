import type {Holdable} from './held.js';
import {hold, release} from './hold.js';
import {answerTo, get} from './laravel-request.js';
import {closeProofWindow, openProofWindow, PROOF, proofWindow, proofWindowSettled, withPurpose} from './proof-window.js';
import {type ProofState, proofStateOf} from './proof-state.js';
import {resubmit} from './resubmit.js';

/** What waits for the proof. */
interface Waiting {
    run: () => void;
    /** Something newer waits in its place, or the person closed the window. */
    drop: () => void;
}

/** The newest: one at a time waits. */
let waiting: Waiting | null = null;

/**
 * For a page script that sends by itself: runs `action` once the server has a fresh proof for `purpose` ('' for none),
 * which it is asked first; the window then asks the person. Nothing runs when the person closes the window. Runs at
 * once without a window on the page. Needs installPasskeys().
 */
export function withProof(purpose: string, action: () => void): void {
    if (!waitForProof(purpose, {run: action, drop: () => undefined})) {
        action();
    }
}

/** data-needs-proof, on the form or its pressed button, whose own wins: null for a form that needs none. */
export function purposeOf(form: HTMLFormElement, submitter: Holdable | null): string | null {
    return submitter?.dataset.needsProof ?? form.dataset.needsProof ?? null;
}

/** Sends the form once the server has the proof. False, and nothing done, without a window on the page. */
export function sendWithProof(form: HTMLFormElement, submitter: Holdable | null, purpose: string): boolean {
    const letGo = (): void => {
        if (submitter) {
            release(submitter, PROOF);
        }
    };
    const isWaiting = waitForProof(purpose, {
        run: () => {
            letGo();
            resubmit(form, submitter);
        },
        drop: letGo,
    });

    if (isWaiting && submitter) {
        hold(submitter, PROOF, {busy: true, waitingLabel: true, afterPress: true});
    }

    return isWaiting;
}

/** Drops what waits, with the window: the person left the page, or something newer waits. */
export function dropProof(): void {
    closeProofWindow();
    waiting?.drop();
    waiting = null;
}

function waitForProof(purpose: string, next: Waiting): boolean {
    const dialog = proofWindow();

    if (dialog === null) {
        return false;
    }

    dropProof();
    waiting = next;
    void ask(dialog, purpose, next);

    return true;
}

async function ask(dialog: HTMLDialogElement, purpose: string, own: Waiting): Promise<void> {
    let isLeaving = false;
    const noteLeaving = (): void => {
        isLeaving = true;
    };
    // Only while it asks: a page that listens for it all the time may not be kept for the Back button.
    window.addEventListener('beforeunload', noteLeaving);

    // The send hold takes its mark off the stopped form a task later; until then it would refuse the form again.
    await new Promise((resolve) => setTimeout(resolve));
    await proofWindowSettled();

    const state = waiting === own ? await stateFor(dialog, purpose) : null;
    window.removeEventListener('beforeunload', noteLeaving);

    if (waiting !== own) {
        return;
    }

    // Leaving the page can end its request: sending now would take the person back from where they go.
    if (state === null && isLeaving) {
        dropProof();

        return;
    }

    if (state === null || state.isGiven || state.ways.length === 0 || !dialog.isConnected) {
        run(own);

        return;
    }

    openProofWindow(dialog, {
        purpose,
        state,
        onGiven: () => run(own),
        onClosed: () => {
            waiting = null;
            own.drop();
        },
    });
}

// Null when the server cannot be asked: what waits is sent then, and the server asks on a page of its own.
async function stateFor(dialog: HTMLDialogElement, purpose: string): Promise<ProofState | null> {
    const answer = await answerTo(get(withPurpose(dialog.dataset.proofWindow ?? '', purpose)));

    return answer.kind === 'answered' ? proofStateOf(answer.fields) : null;
}

function run(own: Waiting): void {
    waiting = null;
    own.run();
}
