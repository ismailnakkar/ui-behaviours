/**
 * One way for every waiter to hold a button (README, "Holding a button"): the reasons holding it live on the button
 * (held.js), so two waiters never overwrite each other, and a waiter declared in the markup claims its buttons here
 * (waits.js). Free of side effects: a third-party bundle (VHit's tracker) imports it.
 */
import {addReason, HELD, isHeld, liftHold, placeHold, reasons} from './held.js';
import {adoptDeclaredWaits, CLAIMED, declaredFor, isDeclared} from './waits.js';

/** The layout's role="status" region, where an in-page wait's words, and a page's own, are said. */
const STATUS = '[data-hold-status]';

/** The words each held reason said in the status region, by button: cleared on its release if still shown. */
const said = new WeakMap();

/**
 * Holds the button for `reason`: blocked, with the ring while `busy`, and words in place of its own label:
 * `label`'s, or with `waitingLabel` the page's (an explicit `label` wins). With `afterPress`, a wait a press started,
 * the ring and the words wait out the press's one second (held.js), however many waits hand it on, while the button is
 * shut with its own label. A wait the markup declared (data-wait-for) says its words in the page's status region too;
 * a press's own wait (a report, a send) only changes the button, as the send hold does.
 */
export function hold(button, reason, options = {}) {
    const words = placeHold(button, reason, options);

    // The same words again are not said again: a waiter moving between busy and plain.
    if (words !== saidBy(button).get(reason)) {
        unsay(button, reason);
        sayDeclared(button, reason, words);
    }
}

/**
 * Lets `reason` go; the button opens once no reason holds it. A reason that does not hold it changes nothing, and
 * says nothing. Its words leave the status region unless something else was said there since. `say`'s words are said
 * there once the button is open: at once if this release opened it, else once the last reason lets go, from any copy
 * of the package; never if the button left the page first.
 */
export function release(button, reason, {say: words} = {}) {
    if (!liftHold(button, reason)) {
        return;
    }

    unsay(button, reason);

    if (words) {
        onceOpen(button, () => sayIn(button.ownerDocument, words));
    }
}

/**
 * Runs `then` once no reason holds the button: at once if none does now, else once the last one lets go, from any copy
 * of the package; never if the button left the page first. Declared waits no copy has taken up yet are taken up first,
 * as claim() does, so a button the server printed shut is not taken for open.
 */
export function onceOpen(button, then) {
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

/**
 * The buttons whose markup declares a wait for `name` (data-wait-for) within `within`, held or not: a waiter's own
 * buttons once its wait let go too, which claim() no longer returns.
 */
export function declared(name, within = document) {
    return declaredFor(within, name);
}

/** Says `words` in the page's status region, as plain text. Empty words, or a page without the region, say nothing. */
export function say(words) {
    sayIn(document, words);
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
