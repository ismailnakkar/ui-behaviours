/*
 * The window that asks "is it you?" (README, "The window"): it shows the account's ways, sends what the person gives and
 * tells its opener once the server has the proof, or that the window was closed.
 */
import {Passkeys} from '@laravel/passkeys';
import {startCountdown} from './countdown.js';
import {closestTo, moveFocusTo, setHidden, submitAction, submitButtons} from './helpers.js';
import type {Holdable} from './held.js';
import {hold, release} from './hold.js';
import {answerTo, type Fields, refreshToken} from './laravel-request.js';
import {isOpening, openByPress} from './opening-press.js';
import {askPasskey, giveUpPasskey, PasskeyUse, passkeyUseOf} from './passkey-question.js';
import {post} from './post.js';
import {clearProblem, type Problem, sayProblem} from './problem.js';
import {type ProofState, resendIn, Way} from './proof-state.js';

/** What the window is opened for. */
export interface ProofQuestion {
    /** A word of the server, sent with every request of the window; '' for none. */
    purpose: string;
    state: ProofState;
    onGiven: () => void;
    onClosed: () => void;
}

interface Opening extends ProofQuestion {
    dialog: HTMLDialogElement;
    /** Null while there is no way this browser can use. */
    way: Way | null;
    mail: MailStep | null;
}

type MailStep = 'sending' | 'sent';

/** The reason the window's requests, and what waits for it, hold a button by. */
export const PROOF = 'proof';

const WINDOW = 'dialog[data-proof-window]';
const MAIL_FORM = 'form[data-proof-mail]';
const CODE_FORM = 'form[data-proof-code]';
const CODE_FIELD = `${CODE_FORM} [name="code"]`;
const COOLDOWN = 'cooldown';

/** The steps without a way. */
const UNREACHABLE = 'unreachable';
const UNSUPPORTED = 'unsupported';

/** The window on the page, while it is open for somebody. */
let opening: Opening | null = null;

/** The window's request now on its way, also after the window was closed. */
let running: Promise<void> | null = null;

export function installProofWindow(): void {
    // Capture, on the window: ahead of the click behaviours on the document.
    window.addEventListener('click', ignoreOpeningPress, {capture: true});
    window.addEventListener('cancel', ignoreOpeningPress, {capture: true});
    document.addEventListener('click', changeWay);
    document.addEventListener('input', acceptTyping);
    // A dialog's close does not bubble.
    document.addEventListener('close', noteClosed, {capture: true});
}

export function proofWindow(): HTMLDialogElement | null {
    return document.querySelector<HTMLDialogElement>(WINDOW);
}

/** The address with the purpose the server is told. */
export function withPurpose(address: string, purpose: string): string {
    if (purpose === '') {
        return address;
    }

    const url = new URL(address, document.baseURI);
    url.searchParams.set('purpose', purpose);

    return url.href;
}

/** Resolves once the closed window's last request is answered: its answer can end the session it was sent with. */
export function proofWindowSettled(): Promise<void> {
    return running ?? Promise.resolve();
}

export function openProofWindow(dialog: HTMLDialogElement, question: ProofQuestion): void {
    opening = {...question, dialog, way: usableWays({dialog, state: question.state})[0] ?? null, mail: null};

    clearForms(dialog);

    for (const place of dialog.querySelectorAll('[data-proof-address]')) {
        place.textContent = question.state.email?.address ?? '';
    }

    showStep(opening);
    openByPress(dialog);
    focusStart(opening);

    if (opening.way === Way.email) {
        startMail(opening);
    }
}

/** Closes the window without a proof, as the person would. */
export function closeProofWindow(): void {
    opening?.dialog.close();
    // The close event comes a task late.
    drop();
}

/** Sends a form of the open window; false for any other form. */
export function sendInWindow(form: HTMLFormElement, submitter: Holdable | null): boolean {
    if (opening === null || !opening.dialog.contains(form)) {
        return false;
    }

    const send = senderOf(form);

    if (send === null) {
        return false;
    }

    if (running === null) {
        void send(opening, form, submitter);
    }

    return true;
}

type Sender = (own: Opening, form: HTMLFormElement, submitter: Holdable | null) => Promise<void>;

function senderOf(form: HTMLFormElement): Sender | null {
    if (passkeyUseOf(form) === PasskeyUse.confirm) {
        return sendPasskey;
    }

    if (form.matches(CODE_FORM)) {
        return sendCode;
    }

    return form.matches(MAIL_FORM) ? sendMail : null;
}

async function sendPasskey(own: Opening, form: HTMLFormElement, submitter: Holdable | null): Promise<void> {
    clearProblem(form);

    const answer = await whileHeld(own, submitter, askPasskey(form, submitter, (url) => withPurpose(url, own.purpose)));

    if (answer.kind === 'answered') {
        finish(own, answer.fields);
    } else if (answer.kind === 'failed') {
        // Not after closing, which gives the question up.
        sayProblem(form, answer.problem);
    }
}

async function sendCode(own: Opening, form: HTMLFormElement, submitter: Holdable | null): Promise<void> {
    clearProblem(form);

    const {way} = own;
    const answer = await whileHeld(own, submitter, answerTo(postForm(own, form, submitter)));

    if (answer.kind === 'answered') {
        finish(own, answer.fields);
    } else if (opening === own && own.way === way) {
        refuseCode(form, answer);
    }
}

async function sendMail(own: Opening, form: HTMLFormElement, submitter: Holdable | null): Promise<void> {
    // A new code ends the one typed so far.
    clearForms(own.dialog);
    own.mail = 'sending';
    showStep(own);

    const answer = await whileHeld(own, submitter, answerTo(postForm(own, form, submitter)));

    if (opening !== own) {
        return;
    }

    own.mail = answer.kind === 'answered' ? 'sent' : null;
    showStep(own);

    if (answer.kind === 'answered') {
        countDown(own, form, resendIn(answer.fields));
    } else {
        sayProblem(form, answer);
    }
}

function postForm({purpose}: Opening, form: HTMLFormElement, submitter: Holdable | null): Promise<Response> {
    return post(withPurpose(submitAction(form, submitter), purpose), new FormData(form));
}

// One request of the window at a time, so none is sent with a session that the one before it ended. The ways stay open
// to a press: another one gives up the passkey's question.
async function whileHeld<T>({dialog}: Opening, pressed: Holdable | null, request: Promise<T>): Promise<T> {
    const buttons = [...dialog.querySelectorAll('form')].flatMap(submitButtons);

    for (const button of buttons) {
        const sends = button === pressed;
        hold(button, PROOF, {busy: sends, waitingLabel: sends, afterPress: true});
    }

    running = request.then(() => undefined);

    try {
        return await request;
    } finally {
        running = null;
        buttons.forEach((button) => release(button, PROOF));
    }
}

// The token holds for the page even when nobody waits any more.
function finish(own: Opening, fields: Fields): void {
    refreshToken(fields);

    if (opening === own) {
        // First: what waited is taken out before the window closes, and what it starts is not this window's to end.
        opening = null;
        own.dialog.close();
        own.onGiven();
    }
}

function startMail(own: Opening): void {
    const form = own.dialog.querySelector<HTMLFormElement>(MAIL_FORM);

    if (form === null) {
        return;
    }

    // Left over from an earlier opening.
    submitButtons(form).forEach((button) => release(button, COOLDOWN));

    if (own.state.email?.isSent) {
        own.mail = 'sent';
        showStep(own);
        countDown(own, form, own.state.email.resendIn);
    } else {
        void sendMail(own, form, null);
    }
}

function countDown(own: Opening, form: HTMLFormElement, seconds: number): void {
    const [button] = submitButtons(form);

    if (button) {
        startCountdown(button, seconds);
    }

    // The button is shut now, and the code is what comes next.
    if (form.contains(document.activeElement)) {
        focusStart(own);
    }
}

function refuseCode(form: HTMLFormElement, problem: Problem): void {
    const field = form.querySelector<HTMLInputElement>('[name="code"]');

    sayProblem(form, problem);

    // Without an answer the code may still be right.
    if (field && problem.kind === 'worded') {
        field.value = '';
        field.setAttribute('aria-invalid', 'true');
        field.focus();
    }
}

function acceptTyping({target}: Event): void {
    if (target instanceof HTMLInputElement && target.form && target.matches(CODE_FIELD) && opening?.dialog.contains(target)) {
        target.removeAttribute('aria-invalid');
        clearProblem(target.form);
    }
}

function changeWay(event: MouseEvent): void {
    const name = closestTo(event, '[data-proof-use]')?.dataset.proofUse;
    const way = opening && usableWays(opening).find((usable) => usable === name);

    if (!opening || !way || event.defaultPrevented) {
        return;
    }

    giveUpPasskey();
    clearForms(opening.dialog);
    opening.way = way;
    showStep(opening);
    focusStart(opening);
}

// The second click of a double click lands on whatever the window shows there, or beside it, which would close it.
function ignoreOpeningPress(event: Event): void {
    const {target} = event;

    if (opening && target instanceof Node && opening.dialog.contains(target) && isOpening()) {
        event.preventDefault();
        event.stopImmediatePropagation();
    }
}

// The cross, Escape, a click beside the window or a script. It may come after the window was opened again.
function noteClosed({target}: Event): void {
    if (opening && target === opening.dialog && !opening.dialog.open) {
        drop();
    }
}

// No request is aborted: its answer may carry the new session.
function drop(): void {
    const closed = opening;

    if (closed) {
        opening = null;
        giveUpPasskey();
        closed.onClosed();
    }
}

function usableWays({dialog, state}: Pick<Opening, 'dialog' | 'state'>): Way[] {
    return state.ways.filter((way) => {
        if (!hasFormFor(dialog, way)) {
            return false;
        }

        return way === Way.passkey ? Passkeys.isSupported() : way !== Way.email || isMailable(state);
    });
}

// The page leaves out a way that cannot work on it: a passkey is of one host, and those below it.
function hasFormFor(dialog: HTMLDialogElement, way: Way): boolean {
    return dialog.querySelector(way === Way.passkey
        ? `form[data-passkey="${PasskeyUse.confirm}"]`
        : `${CODE_FORM} [name="method"][value="${way}"]`) !== null;
}

function isMailable({email}: ProofState): boolean {
    return email?.isReachable === true;
}

function stepOf({way, state}: Opening): string {
    return way ?? (state.ways.includes(Way.email) && !isMailable(state) ? UNREACHABLE : UNSUPPORTED);
}

function showStep(own: Opening): void {
    const {dialog, mail, way} = own;
    const step = stepOf(own);
    const names = [step, mail];
    const usable: readonly string[] = usableWays(own);

    dialog.dataset.proofStep = step;

    for (const element of dialog.querySelectorAll<HTMLElement | SVGElement>('[data-proof-when]')) {
        setHidden(element, !element.dataset.proofWhen?.split(' ').some((name) => names.includes(name)));
    }

    for (const button of dialog.querySelectorAll<HTMLElement>('[data-proof-use]')) {
        const other = button.dataset.proofUse ?? '';
        button.hidden = other === way || !usable.includes(other);
    }
}

function clearForms(dialog: HTMLDialogElement): void {
    dialog.querySelectorAll('form').forEach(clearProblem);

    for (const field of dialog.querySelectorAll<HTMLInputElement>(CODE_FIELD)) {
        field.value = '';
        field.removeAttribute('aria-invalid');
    }
}

// The field, else the main button, never the cross: with neither the window itself, whose text says why.
function focusStart({dialog}: Opening): void {
    const buttons = [...dialog.querySelectorAll<HTMLFormElement>('form[data-passkey]')].flatMap(submitButtons);
    const start = [...dialog.querySelectorAll<HTMLInputElement>(CODE_FIELD), ...buttons]
        .find((control) => !control.closest('[hidden]'));

    if (start) {
        start.focus();
    } else {
        moveFocusTo(dialog);
    }
}
