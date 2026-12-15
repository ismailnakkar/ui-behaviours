/**
 * One way for every waiter to hold a button (README, "Holding a button"): the reasons holding it live on the button
 * (held.js), so two waiters never overwrite each other, and a waiter declared in the markup claims its buttons here
 * (waits.js). Free of side effects: a third-party bundle (VHit's tracker) imports it.
 */
import {addReason, HELD, type Holdable, type HoldOptions, isHeld, liftHold, placeHold, reasons} from './held.js';
import {adoptDeclaredWaits, CLAIMED, declared, isDeclared} from './waits.js';

export {declared} from './waits.js';

/** The layout's role="status" region, where an in-page wait's words, and a page's own, are said. */
const STATUS = '[data-hold-status]';

/** The words each held reason said in the status region, by button: cleared on its release if still shown. */
const said = new WeakMap<Holdable, Map<string, string>>();

/**
 * Holds the button for `reason`: blocked (`aria-disabled="true"` on a page whose `<html>` has `data-hold-guard`, which
 * installUiBehaviours() and installSendHold() write; native `disabled` elsewhere); with the busy ring while `busy`
 * (default false); and with words in place of its own label until the last labelled reason lets go (none on an image
 * button): `label`'s, or with `waitingLabel: true` the page's (the closest `data-waiting-label`: the button's, its
 * form's, then `<html>`'s; an empty one shows none). A `label` given wins over `waitingLabel`. Holding again without
 * words takes the reason's words away. With `afterPress: true`, for a wait a press started (a request, an upload, a
 * report), the button is shut at once with its own label and the ring and the words come together one second after the
 * press, so an answer within that second shows neither. The second is the press's: another after-press hold within it,
 * of any reason (a report, then the send), keeps it; after it the look changes at once. The press is the visitor's
 * click the page's boot notes; a wait no noted press started counts from its hold. A wait the markup declared
 * (`data-wait-for`) says its words in the page's `[data-hold-status]` region, if it has one; a press's own wait (a
 * report) only changes the button.
 */
export function hold(button: Holdable, reason: string, options: HoldOptions = {}): void {
    const words = placeHold(button, reason, options);

    // The same words again are not said again: a waiter moving between busy and plain.
    if (words !== saidBy(button).get(reason)) {
        unsay(button, reason);
        sayDeclared(button, reason, words);
    }
}

/**
 * Lets `reason` go; the button opens once no reason holds it, and its own label comes back once no labelled reason
 * holds it. A reason that does not hold it changes nothing, and says nothing. Its words leave the status region unless
 * something else was said there since.
 */
export function release(button: Holdable, reason: string): void {
    if (liftHold(button, reason)) {
        unsay(button, reason);
    }
}

/**
 * Runs `then` once no reason holds the button: at once if none does now, else when the last one lets go, by any copy of
 * the package or a hand-written script (it watches `data-held-by`); never if the button left the page first. Declared
 * waits no copy has taken up yet are taken up first, as claim() does.
 */
export function onceOpen(button: Holdable, then: () => void): void {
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

/**
 * Says `words` in the page's `[data-hold-status]` region, as plain text. Empty words, or a page without the region,
 * say nothing.
 */
export function say(words: string): void {
    sayIn(document, words);
}

/**
 * Claims the buttons declared to wait for `name` (`data-wait-for`) and returns those still waiting for it, marked
 * `data-claimed-by`, so the 5 s let-go of unclaimed waits leaves them to the caller. Empty once the wait let go, or
 * before the page printed them: call it once the page is parsed. Takes up the page's declared waits first if nothing
 * has yet.
 */
export function claim(name: string): Holdable[] {
    // Adopt first: a waiter that runs before ui-behaviours boots still finds its buttons held.
    adoptDeclaredWaits(document);

    const waiting = declared(name).filter((button) => reasons(button, HELD).includes(name));
    waiting.forEach((button) => addReason(button, CLAIMED, name));

    return waiting;
}

function sayDeclared(button: Holdable, reason: string, words: string | undefined): void {
    if (words !== undefined && isDeclared(button, reason) && sayIn(button.ownerDocument, words)) {
        saidBy(button).set(reason, words);
    }
}

function runIfOnPage(button: Holdable, then: () => void): void {
    if (button.isConnected) {
        then();
    }
}

// Tells whether it said them.
function sayIn(page: Document, words: string): boolean {
    const status = statusIn(page);

    if (!words || status === null) {
        return false;
    }

    status.textContent = words;

    return true;
}

// Its own words only: another wait may have said something since.
function unsay(button: Holdable, reason: string): void {
    const words = saidBy(button).get(reason);
    const status = statusIn(button.ownerDocument);

    saidBy(button).delete(reason);

    if (words !== undefined && status?.textContent === words) {
        status.textContent = '';
    }
}

function statusIn(page: Document): Element | null {
    return page.querySelector(STATUS);
}

function saidBy(button: Holdable): Map<string, string> {
    let words = said.get(button);

    if (words === undefined) {
        words = new Map();
        said.set(button, words);
    }

    return words;
}
