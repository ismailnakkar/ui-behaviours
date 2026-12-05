/*
 * Declared waits (README, "Waiting for a script"): the server prints a button shut, `disabled data-wait-for="ladder
 * captcha"`, so it is closed before any script runs; the first copy of this package to boot turns each name into a
 * hold, its waiter claims it and lets go when done, and a name nobody claims lets go 5 s after that first boot, so a
 * blocked script never traps the visitor. Every step is written on the button, so any copy, booting in any order, sees it.
 */
import {closestTo} from './helpers.js';
import {block, GUARD, HELD, isHeld, liftHold, reasons, takeHold} from './held.js';

/** The names a button waits for, printed by the server with native disabled. */
const WAIT_FOR = 'data-wait-for';

/** The declared names a waiter has claimed: the let-go leaves them to it. */
export const CLAIMED = 'data-claimed-by';

/** The button's declared waits were turned into holds, once: a released one is never taken up again. */
const ADOPTED = 'data-waits-adopted';

/**
 * From a copy's first boot or claim: a declared wait nobody claimed by then lets go. Counted from there, not from the
 * page's start, so a bundle that loads late (a slow connection) still lets its own waiters claim right after its boot.
 */
const UNCLAIMED_MS = 5000;

const DECLARED = `button[${WAIT_FOR}], input[${WAIT_FOR}]`;

let letGoTimer = null;

/** Whether the markup declared the button to wait for `name`: a wait before the press, not a press's own. */
export function isDeclared(button, name) {
    return reasons(button, WAIT_FOR).includes(name);
}

/**
 * The buttons within `within` (a document or an element) declared to wait for `name`, held or not: a waiter's own
 * buttons once its wait let go too, which claim() no longer returns.
 */
export function declared(name, within = document) {
    return [...within.querySelectorAll(DECLARED)].filter((button) => isDeclared(button, name));
}

/**
 * Holds every declared wait no copy has taken up yet, by its name, in the look it was printed with: the waiter sets
 * its own. The unclaimed ones let go 5 s later.
 */
export function adoptDeclaredWaits(document) {
    const fresh = [...document.querySelectorAll(DECLARED)].filter((button) => !button.hasAttribute(ADOPTED));

    for (const button of fresh) {
        button.setAttribute(ADOPTED, '');
        reasons(button, WAIT_FOR).forEach((name) => takeHold(button, name));
    }

    if (fresh.length > 0) {
        // One timer a copy: at the mark it lets go of every unclaimed wait on the page, whoever took it up.
        letGoTimer ??= setTimeout(() => letGoUnclaimed(document), UNCLAIMED_MS);
    }
}

function letGoUnclaimed(document) {
    for (const button of document.querySelectorAll(`[${ADOPTED}]`)) {
        const claimed = reasons(button, CLAIMED);

        for (const name of reasons(button, WAIT_FOR)) {
            if (!claimed.includes(name)) {
                liftHold(button, name);
            }
        }
    }
}

/**
 * Marks the page guarded and installs the guard: every hold from now blocks with aria-disabled, which keeps the
 * button focusable with its reason in reach, and a press or a submit by a held button is stopped before any page
 * listener sees it. Buttons already held (printed, or by a copy that booted first) switch over.
 */
export function guardHeldButtons(document) {
    document.documentElement.setAttribute(GUARD, '');
    // Capture: ahead of every listener of the page's, for which a press on a held button never happened.
    document.addEventListener('click', refusePress, {capture: true});
    document.addEventListener('submit', refuseSubmit, {capture: true});

    for (const button of document.querySelectorAll(`[${HELD}]`)) {
        if (isHeld(button)) {
            block(button);
        }
    }
}

// A click on a held button, by pointer, Enter or Space, or the click a browser makes for an implicit submission (Enter
// in a field) on the form's default button.
function refusePress(event) {
    const button = closestTo(event, `[${HELD}]`);

    if (button !== null && isHeld(button)) {
        refuse(event);
    }
}

// A script's requestSubmit(button) sends with no click.
function refuseSubmit(event) {
    if (event.submitter && isHeld(event.submitter)) {
        refuse(event);
    }
}

function refuse(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
}
