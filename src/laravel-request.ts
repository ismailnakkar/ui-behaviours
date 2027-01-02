/** Laravel's layout tag for the session's CSRF token: <meta name="csrf-token" content="{{ csrf_token() }}">. */
const CSRF_TOKEN = 'meta[name="csrf-token"]';

/** The field @csrf prints in a form. */
const TOKEN_FIELDS = 'input[name="_token"]';

const UNAUTHORIZED = 401;
const FORBIDDEN = 403;
/** Another session was faster: the account changed, or somebody is signed in already. */
export const CONFLICT = 409;
const PAGE_EXPIRED = 419;
const UNPROCESSABLE = 422;
const LOCKED = 423;
const TOO_MANY_REQUESTS = 429;

/** Signed out, a page too old, a second step owed: only loading the page again leads on. */
const OVER: readonly number[] = [UNAUTHORIZED, PAGE_EXPIRED, LOCKED];

/** A refusal the server words for the person who reads it. */
const WORDED: readonly number[] = [FORBIDDEN, CONFLICT, UNPROCESSABLE, TOO_MANY_REQUESTS];

/** A JSON object's fields, none of them checked yet. */
export type Fields = Record<string, unknown>;

/** Why a request did nothing: the page is over, the server says why in `sentence`, or there was no usable answer. */
export type Failure = {kind: 'over'} | {kind: 'worded'; sentence: string} | {kind: 'unanswered'};

export type Answer = {kind: 'answered'; fields: Fields} | Failure;

/**
 * The headers of a Laravel AJAX request. X-Requested-With makes it $request->ajax(); Accept has Laravel answer a
 * refusal (422, 419) as JSON, not a redirect; the page's language serves a route with none in its URL, where the
 * browser's own would win.
 */
export function laravelHeaders(): Record<string, string> {
    const language = document.documentElement.lang;

    return {
        'X-Requested-With': 'XMLHttpRequest',
        Accept: 'application/json',
        ...(language && {'Accept-Language': language}),
    };
}

/** The page's CSRF token as a request's header; none on a page without the meta tag. */
export function tokenHeader(): Record<string, string> {
    const token = tokenTag()?.content;

    return token ? {'X-CSRF-TOKEN': token} : {};
}

/** GETs url as a Laravel AJAX request. */
export function get(url: string): Promise<Response> {
    return fetch(url, {headers: laravelHeaders()});
}

/** What came of a request: never rejects. */
export async function answerTo(request: Promise<Response>): Promise<Answer> {
    try {
        const response = await request;
        const fields = fieldsOf(await response.json().catch(() => null));

        if (!response.ok) {
            return failureOf(response.status, sentenceIn(fields));
        }

        return fields ? {kind: 'answered', fields} : {kind: 'unanswered'};
    } catch {
        return {kind: 'unanswered'};
    }
}

/** What a refusal's status means to the person; `sentence` is the server's own, if it gave one. */
export function failureOf(status: number, sentence: string | undefined): Failure {
    if (OVER.includes(status)) {
        return {kind: 'over'};
    }

    return sentence && WORDED.includes(status) ? {kind: 'worded', sentence} : {kind: 'unanswered'};
}

/**
 * Writes an answer's `csrf_token` into the page's meta tag and every form's _token field: the session it came with may
 * have a new one, and a form holding the old one would be refused. An answer without one leaves the page alone.
 */
export function refreshToken(fields: Fields): void {
    const token = textIn(fields, 'csrf_token');

    if (!token) {
        return;
    }

    tokenTag()?.setAttribute('content', token);

    for (const field of document.querySelectorAll<HTMLInputElement>(TOKEN_FIELDS)) {
        field.value = token;
    }
}

/** A JSON value's fields, undefined when it is no object. */
export function fieldsOf(value: unknown): Fields | undefined {
    return typeof value === 'object' && value !== null ? value as Fields : undefined;
}

export function textIn(fields: Fields, name: string): string | undefined {
    const value = fields[name];

    return typeof value === 'string' ? value : undefined;
}

function tokenTag(): HTMLMetaElement | null {
    return document.querySelector<HTMLMetaElement>(CSRF_TOKEN);
}

// The first field's first error: Laravel's own message counts the others after it ("… (and 1 more error)").
function sentenceIn(fields: Fields | undefined): string | undefined {
    const errors = Object.values(fieldsOf(fields?.errors) ?? {}).flat();

    return errors.find((error) => typeof error === 'string') ?? (fields && textIn(fields, 'message'));
}
