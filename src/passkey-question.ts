/*
 * The browser's own passkey window, over @laravel/passkeys: one question at a time, which can be given up.
 */
import {
    PasskeyError, PasskeyExistsError, Passkeys, ServerError, UnexpectedResponseError, UserCancelledError,
} from '@laravel/passkeys';
import {submitAction} from './helpers.js';
import type {Holdable} from './held.js';
import {CONFLICT, failureOf, type Fields, fieldsOf} from './laravel-request.js';
import type {Problem} from './problem.js';

/** What a data-passkey form asks the browser for. */
export const PasskeyUse = {add: 'add', signIn: 'sign-in', confirm: 'confirm'} as const;

/** What came of a question: the server's answer, why there is none, or nothing, as the page gave the question up. */
export type PasskeyAnswer =
    | {kind: 'answered'; fields: Fields}
    | {kind: 'signed-in'; url: string}
    | {kind: 'failed'; problem: Problem}
    | {kind: 'given-up'};

interface Question {
    isGivenUp: boolean;
    settled: Promise<void>;
}

interface Routes {
    options: string;
    submit: string;
}

/** The library demands a name; the server may take a better one, such as the browser's. */
const UNNAMED = 'passkey';

/**
 * How often a question that was given up is ended again: the library may still be loading it, and would open the
 * browser's window afterwards.
 */
const CANCEL_AGAIN_MS = 50;

let current: Question | null = null;

/** The use a form names, null for a form that asks for no passkey. */
export function passkeyUseOf(form: HTMLFormElement): string | null {
    return Object.values(PasskeyUse).find((use) => use === form.dataset.passkey) ?? null;
}

/**
 * Asks for the form's passkey and sends it to its action. `address` completes each of its two addresses. A question
 * still open is given up first. Never rejects.
 */
export function askPasskey(
    form: HTMLFormElement,
    submitter: Holdable | null,
    address: (url: string) => string = (url) => url,
): Promise<PasskeyAnswer> {
    const last = current?.settled;
    giveUpPasskey();

    const question: Question = {isGivenUp: false, settled: Promise.resolve()};
    const answer = ask(question, last, form, {
        options: address(form.dataset.passkeyOptions ?? ''),
        submit: address(submitAction(form, submitter)),
    });
    question.settled = answer.then(() => undefined);
    current = question;

    return answer;
}

/** Closes the browser's window. A passkey already on its way to the server still gets its answer. */
export function giveUpPasskey(): void {
    if (current === null || current.isGivenUp) {
        return;
    }

    current.isGivenUp = true;
    Passkeys.cancel();

    const again = setInterval(() => Passkeys.cancel(), CANCEL_AGAIN_MS);
    void current.settled.then(() => clearInterval(again));
}

async function ask(
    question: Question,
    last: Promise<void> | undefined,
    form: HTMLFormElement,
    routes: Routes,
): Promise<PasskeyAnswer> {
    // One after the other: a late question of the last one would end this one's.
    await last;

    if (question.isGivenUp) {
        return {kind: 'given-up'};
    }

    try {
        return {kind: 'answered', fields: fieldsOf(await request(form, routes)) ?? {}};
    } catch (error) {
        return question.isGivenUp ? {kind: 'given-up'} : failed(form, error);
    } finally {
        if (current === question) {
            current = null;
        }
    }
}

function request(form: HTMLFormElement, routes: Routes): Promise<unknown> {
    if (passkeyUseOf(form) === PasskeyUse.add) {
        return Passkeys.register({name: nameIn(form), routes});
    }

    return Passkeys.verify({routes, remember: () => isRemembered(form)});
}

function nameIn(form: HTMLFormElement): string {
    const name = new FormData(form).get('name');

    return typeof name === 'string' && name !== '' ? name : UNNAMED;
}

function isRemembered(form: HTMLFormElement): boolean {
    const box = document.getElementById(form.dataset.passkeyRemember ?? '');

    return box instanceof HTMLInputElement && box.checked;
}

function failed(form: HTMLFormElement, error: unknown): PasskeyAnswer {
    return (passkeyUseOf(form) === PasskeyUse.signIn ? signedInMeanwhile(error) : null)
        ?? {kind: 'failed', problem: problemOf(error)};
}

// The sign-in page is closed to who is signed in, and another tab was faster: the server leads on by itself, or says so
// and does when the page is loaded again.
function signedInMeanwhile(error: unknown): PasskeyAnswer | null {
    const url = error instanceof UnexpectedResponseError ? redirectOf(error) : null;

    if (url !== null) {
        return {kind: 'signed-in', url};
    }

    return error instanceof ServerError && isConflict(error) ? {kind: 'failed', problem: {kind: 'over'}} : null;
}

// Never the library's own English texts.
function problemOf(error: unknown): Problem {
    if (error instanceof ServerError) {
        return refusalOf(error);
    }

    if (error instanceof UnexpectedResponseError || (error instanceof PasskeyError && isUnanswered(error))) {
        return {kind: 'unanswered'};
    }

    if (error instanceof PasskeyExistsError) {
        return {kind: 'exists'};
    }

    return {kind: error instanceof UserCancelledError ? 'cancelled' : 'refused'};
}

function redirectOf({redirected, url}: UnexpectedResponseError): string | null {
    return redirected ? url : null;
}

function isConflict({status}: ServerError): boolean {
    return status === CONFLICT;
}

// The library fills in words of its own where the server's answer has none.
function refusalOf({message, status}: ServerError): Problem {
    return failureOf(status, message === `Request failed with status ${status}` ? undefined : message);
}

// A TypeError is what fetch() throws without an answer.
function isUnanswered({cause}: PasskeyError): boolean {
    return cause instanceof TypeError;
}
