/*
 * The countdown (README, "Counting down a wait"): a button shut for a wait shows the time left in its words and opens
 * at zero, whether the server printed it counting (data-countdown-seconds) or a page script started it. Display only:
 * the server enforces the wait.
 */
import {now} from './clock.js';
import {addReason, HELD, type Holdable, liftHold, placeHold, reasons} from './held.js';
import {adoptDeclaredWaits, CLAIMED, declared} from './waits.js';

/** A countdown running on one button: when it reaches zero, and its words for the time left. */
interface Run {
    deadline: number;
    words: (left: number) => string;
}

/** A unit the time left is said in, with its size in seconds. */
type Unit = readonly [unit: string, size: number];

/** The declared wait the countdown claims. */
const COOLDOWN = 'cooldown';

/** The placeholder in data-countdown-words, as Laravel's __() leaves it when given none. */
const TIME = ':time';

/** Fired on the button, bubbling, once its countdown reaches zero. */
const COUNTDOWN_END = 'ui-behaviours:countdown-end';

/**
 * Written out in full: an abbreviated unit (Arabic's is one letter) reads as a code, not a time, and a shorter list
 * joins with "&".
 */
const TIME_STYLE = 'long';

const SECOND_MS = 1000;

/** The units the time left is said in, largest first, each in seconds: days at most, as laravel-length-of-time's. */
const UNITS: readonly Unit[] = [
    ['day', 86_400],
    ['hour', 3600],
    ['minute', 60],
    ['second', 1],
];

/** By button, the countdown running on it: a new start replaces it, and the old one's late tick writes nothing. */
const runs = new WeakMap<Holdable, Run>();

/**
 * Claims the page's cooldown buttons that carry data-countdown-seconds, the others left to their own waiter, and
 * counts each down.
 */
export function installCountdowns(): void {
    adoptDeclaredWaits(document);

    for (const button of declared(COOLDOWN)) {
        if (button.hasAttribute('data-countdown-seconds') && reasons(button, HELD).includes(COOLDOWN)) {
            startCountdown(button, Number.parseInt(button.dataset.countdownSeconds ?? '', 10));
        }
    }
}

/**
 * Counts `seconds` down on the button, as a printed countdown does: holds it plain for `cooldown`, claimed so the 5 s
 * let-go of unclaimed waits leaves it, with its data-countdown-words in place of its label (`:time` for the time left
 * in words, in its data-countdown-locale, else its closest `lang`, else the browser's language), and lets `cooldown`
 * go at zero, where it fires `ui-behaviours:countdown-end` on the button, bubbling. Seconds of 0 or less, or not a
 * number, end it at once. A second start replaces the first; `release(button, 'cooldown')` stops it without the event.
 * Needs no installUiBehaviours().
 */
export function startCountdown(button: HTMLButtonElement | HTMLInputElement, seconds: number): void {
    // Adopt first, as a boot does: a declared cooldown taken up only after this run ended would find it claimed, which
    // the 5 s let-go skips, and stay shut for good.
    adoptDeclaredWaits(button.ownerDocument);

    const run: Run = {
        // From the page's clock (clock.ts), not a tick count: a background tab's throttled timers never make it lag.
        deadline: now() + (Number.isFinite(seconds) ? seconds : 0) * SECOND_MS,
        words: wordsOf(button),
    };

    addReason(button, CLAIMED, COOLDOWN);
    runs.set(button, run);
    countDown(button, run);
}

// Plain, never busy: the visitor waits out a cooldown, nothing is working. Through placeHold(), not hold(): a declared
// wait's words would be said in the status region every second.
function countDown(button: Holdable, run: Run): void {
    if (runs.get(button) !== run || !button.isConnected) {
        return;
    }

    const left = Math.ceil((run.deadline - now()) / SECOND_MS);

    if (left <= 0) {
        runs.delete(button);
        liftHold(button, COOLDOWN);
        button.dispatchEvent(new Event(COUNTDOWN_END, {bubbles: true}));

        return;
    }

    placeHold(button, COOLDOWN, {label: run.words(left)});
    setTimeout(() => tick(button, run), run.deadline - (left - 1) * SECOND_MS - now());
}

// Let go by another copy or script: the countdown is over, and never reaches zero.
function tick(button: Holdable, run: Run): void {
    if (reasons(button, HELD).includes(COOLDOWN)) {
        countDown(button, run);
    }
}

function wordsOf(button: Holdable): (left: number) => string {
    const words = button.dataset.countdownWords ?? '';
    const time = timeFormatOf(button);

    return (left) => words.replaceAll(TIME, time(left));
}

// Each unit in the language's words, the two joined by its "and" ("1 minute and 5 seconds", "1 minute et 5 secondes"),
// where Intl.DurationFormat puts a comma between English units.
function timeFormatOf(button: Holdable): (left: number) => string {
    const locale = localeOf(button);
    const list = new Intl.ListFormat(locale, {type: 'conjunction', style: TIME_STYLE});
    const units = new Map<string, Intl.NumberFormat>(UNITS.map(([unit]) => [
        unit,
        new Intl.NumberFormat(locale, {style: 'unit', unit, unitDisplay: TIME_STYLE}),
    ]));

    return (left) => list.format(unitsOf(left).map(([unit, count]) => units.get(unit)?.format(count) ?? ''));
}

// The first valid BCP 47 tag of the button's data-countdown-locale and its page's language; none: the browser's.
function localeOf(button: Holdable): string | undefined {
    return [button.dataset.countdownLocale, button.closest<HTMLElement>('[lang]')?.lang].find(isLocale);
}

function isLocale(tag: string | undefined): tag is string {
    if (!tag) {
        return false;
    }

    try {
        Intl.getCanonicalLocales(tag);

        return true;
    } catch {
        return false;
    }
}

// As laravel-length-of-time says a wait, so each second reads like the server's first paint: the largest unit and the
// one right after it, rounded up at that one, a unit at zero left out (7,230 seconds: "2 hours and 1 minute"; 3,600:
// "1 hour").
function unitsOf(left: number): (readonly [unit: string, count: number])[] {
    const largest = UNITS.findIndex(([, size]) => left >= size);
    const step = UNITS[largest + 1]?.[1] ?? 1;
    const counts: (readonly [unit: string, count: number])[] = [];
    let rest = Math.ceil(left / step) * step;

    for (const [unit, size] of UNITS) {
        if (rest >= size) {
            counts.push([unit, Math.floor(rest / size)]);
            rest %= size;
        }
    }

    return counts;
}
