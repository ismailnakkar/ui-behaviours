/*
 * The countdown (README, "Counting down a wait"): a button the server printed shut for a short wait (a resend's
 * cooldown) shows the seconds left in its words and opens at zero. Display only: the server enforces the wait.
 */
import {addReason, HELD, liftHold, placeHold, reasons} from './held.js';
import {adoptDeclaredWaits, CLAIMED, declaredFor} from './waits.js';

/** The declared wait the countdown claims. */
const COOLDOWN = 'cooldown';

/** The placeholder in data-countdown-words for the seconds left, as Laravel's __() leaves it when given none. */
const SECONDS = ':seconds';

const SECOND_MS = 1000;

/**
 * Claims the page's cooldown buttons that carry data-countdown-seconds, the others left to their own waiter, and
 * counts each down. Runs right after the declared waits are taken up, so it claims before their 5 s let-go.
 */
export function installCountdowns() {
    adoptDeclaredWaits(document);

    for (const button of declaredFor(document, COOLDOWN)) {
        if (button.hasAttribute('data-countdown-seconds') && reasons(button, HELD).includes(COOLDOWN)) {
            addReason(button, CLAIMED, COOLDOWN);
            // From the monotonic clock, not a tick count: a background tab's throttled timers never make it lag.
            countDown(button, performance.now() + secondsOf(button) * SECOND_MS);
        }
    }
}

function secondsOf(button) {
    const seconds = Number.parseInt(button.dataset.countdownSeconds, 10);

    return Number.isFinite(seconds) ? seconds : 0;
}

// Plain, never busy: the visitor waits out a cooldown, nothing is working. Through placeHold(), not hold(): a declared
// wait's words would be said in the status region every second.
function countDown(button, deadline) {
    // Let go by another copy or script, or the button left the page: the countdown is over.
    if (!button.isConnected || !reasons(button, HELD).includes(COOLDOWN)) {
        return;
    }

    const left = Math.ceil((deadline - performance.now()) / SECOND_MS);

    if (left <= 0) {
        liftHold(button, COOLDOWN);

        return;
    }

    placeHold(button, COOLDOWN, {label: (button.dataset.countdownWords ?? '').replaceAll(SECONDS, String(left))});
    setTimeout(() => countDown(button, deadline), deadline - (left - 1) * SECOND_MS - performance.now());
}
