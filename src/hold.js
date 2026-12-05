/**
 * One way for every waiter to hold a button (README, "Holding a button"): the reasons holding it live on the button
 * (held.js), so two waiters never overwrite each other, and a waiter declared in the markup claims its buttons here
 * (waits.js). Free of side effects: a third-party bundle (VHit's tracker) imports it.
 */
import {addReason, HELD, isHeld, liftHold, placeHold, reasons} from './held.js';
import {adoptDeclaredWaits, CLAIMED, declared, isDeclared} from './waits.js';

export {declared} from './waits.js';

/** The layout's role="status" region, where an in-page wait's words, and a page's own, are said. */
const STATUS = '[data-hold-status]';

/** The words each held reason said in the status region, by button: cleared on its release if still shown. */
const said = new WeakMap();

export function hold(button, reason, options = {}) {
    const words = placeHold(button, reason, options);

    // The same words again are not said again: a waiter moving between busy and plain.
    if (words !== saidBy(button).get(reason)) {
        unsay(button, reason);
        sayDeclared(button, reason, words);
    }
}

export function release(button, reason) {
    if (liftHold(button, reason)) {
        unsay(button, reason);
    }
}

export function onceOpen(button, then) {
    // Adopt first: a button the server printed shut is not taken for open.
    adoptDeclaredWaits(button.ownerDocument);

    if (!isHeld(button)) {
        runIfOnPage(button, then);

        return;
    }

    // Watches data-held-by rather than this copy's releases: another copy (a bundled one) or a hand-written script may
    // let the last reason go. A button that left the page (walled) never opens to the visitor: a change on it ends the
    // watch without running `then`, and a watch never fired again goes with the button.
    const watch = new MutationObserver(() => {
        if (!button.isConnected || !isHeld(button)) {
            watch.disconnect();
            runIfOnPage(button, then);
        }
    });
    watch.observe(button, {attributes: true, attributeFilter: [HELD]});
}

export function say(words) {
    sayIn(document, words);
}

export function claim(name) {
    // Adopt first: a waiter that runs before ui-behaviours boots still finds its buttons held.
    adoptDeclaredWaits(document);

    const waiting = declared(name).filter((button) => reasons(button, HELD).includes(name));
    waiting.forEach((button) => addReason(button, CLAIMED, name));

    return waiting;
}

function sayDeclared(button, reason, words) {
    if (isDeclared(button, reason) && sayIn(button.ownerDocument, words)) {
        saidBy(button).set(reason, words);
    }
}

function runIfOnPage(button, then) {
    if (button.isConnected) {
        then();
    }
}

// Tells whether it said them.
function sayIn(page, words) {
    const status = statusIn(page);

    if (!words || status === null) {
        return false;
    }

    status.textContent = words;

    return true;
}

// Its own words only: another wait may have said something since.
function unsay(button, reason) {
    const words = saidBy(button).get(reason);
    const status = statusIn(button.ownerDocument);

    saidBy(button).delete(reason);

    if (words !== undefined && status?.textContent === words) {
        status.textContent = '';
    }
}

function statusIn(page) {
    return page.querySelector(STATUS);
}

function saidBy(button) {
    if (!said.has(button)) {
        said.set(button, new Map());
    }

    return said.get(button);
}
