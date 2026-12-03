/**
 * One way for every waiter to hold a button (README, "Holding a button"): the reasons holding it live on the button
 * (held.js), so two waiters never overwrite each other, and a waiter declared in the markup claims its buttons here
 * (waits.js). Free of side effects: a third-party bundle (VHit's tracker) imports it.
 */
import {addReason, HELD, liftHold, placeHold, reasons} from './held.js';
import {adoptDeclaredWaits, CLAIMED, declaredFor, isDeclared} from './waits.js';

/** The layout's role="status" region, where an in-page wait's words are said. */
const STATUS = '[data-hold-status]';

/** The words each held reason said in the status region, by button: cleared on its release if still shown. */
const said = new WeakMap();

/**
 * Holds the button for `reason`: blocked, with the ring while `busy`, and words in place of its own label: `label`'s,
 * or with `words` the page's (an explicit `label` wins). A wait the markup declared (data-wait-for) says its words in
 * the page's status region too; a press's own wait (a report, a send) only changes the button, as the send hold does.
 */
export function hold(button, reason, options = {}) {
    const words = placeHold(button, reason, options);

    // The same words again are not said again: a waiter moving between busy and quiet.
    if (words !== saidBy(button).get(reason)) {
        unsay(button, reason);
        say(button, reason, words);
    }
}

/**
 * Lets `reason` go; the button opens once no reason holds it. A reason that does not hold it changes nothing. Its
 * words leave the status region unless something else was said there since.
 */
export function release(button, reason) {
    if (liftHold(button, reason)) {
        unsay(button, reason);
    }
}

/**
 * Claims the page's buttons declared to wait for `name` (data-wait-for) and returns those still waiting for it, so the
 * 5 s let-go leaves them to the caller, who sets their look with hold() and lets go with release(). Empty once the wait
 * let go, or before the page printed them: call it once the page is parsed. Declared waits no copy has taken up yet
 * are taken up first, so a waiter that runs before ui-behaviours boots finds its buttons held.
 */
export function claim(name) {
    adoptDeclaredWaits(document);

    const waiting = declaredFor(document, name).filter((button) => reasons(button, HELD).includes(name));
    waiting.forEach((button) => addReason(button, CLAIMED, name));

    return waiting;
}

function say(button, reason, words) {
    const status = statusOf(button);

    if (words && status && isDeclared(button, reason)) {
        status.textContent = words;
        saidBy(button).set(reason, words);
    }
}

// Its own words only: another wait may have said something since.
function unsay(button, reason) {
    const words = saidBy(button).get(reason);
    const status = statusOf(button);

    saidBy(button).delete(reason);

    if (words !== undefined && status?.textContent === words) {
        status.textContent = '';
    }
}

function statusOf(button) {
    return button.ownerDocument.querySelector(STATUS);
}

function saidBy(button) {
    if (!said.has(button)) {
        said.set(button, new Map());
    }

    return said.get(button);
}
