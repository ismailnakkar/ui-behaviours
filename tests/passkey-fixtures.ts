import {vi} from 'vitest';

/** A request the page sent, its address taken apart. */
export interface Sent {
    route: string;
    query: Record<string, string>;
    headers: Record<string, string>;
    /** A form's fields, or the library's JSON. */
    body: Record<string, unknown>;
}

type Reply = (sent: Sent) => Response | Promise<Response>;

/** As long as a double click may take: an opened window ignores every press before. */
export const OPENING_MS = 500;

export const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), {status});

export const html = (status = 200): Response => new Response('<!DOCTYPE html>', {status});

/** What fetch() gives after the server led elsewhere, to a page. */
export const redirectedTo = (url: string): Response =>
    Object.defineProperties(html(), {url: {value: url}, redirected: {value: true}});

/** No connection. */
export const offline = (): Promise<Response> => Promise.reject(new TypeError('Failed to fetch'));

/** A reply that waits until the test gives it. */
export function held(): {reply: Reply; give: (response: Response) => Promise<void>} {
    let resolve: (response: Response) => void;
    const promise = new Promise<Response>((give) => {
        resolve = give;
    });

    return {
        reply: () => promise,
        give: async (response) => {
            resolve(response);
            await settle();
        },
    };
}

/** Answers fetch() by route, "POST /proof", and keeps what was sent. */
export class FakeServer {
    sent: Sent[] = [];
    private readonly replies = new Map<string, Reply>();

    constructor() {
        vi.stubGlobal('fetch', (url: string, init: RequestInit = {}) => this.answer(url, init));
    }

    on(route: string, reply: Reply): this {
        this.replies.set(route, reply);

        return this;
    }

    routes(): string[] {
        return this.sent.map(({route}) => route);
    }

    to(route: string): Sent[] {
        return this.sent.filter((sent) => sent.route === route);
    }

    private async answer(url: string, {method = 'GET', headers, body}: RequestInit): Promise<Response> {
        const address = new URL(url, 'https://app.test');
        const sent: Sent = {
            route: `${method} ${address.pathname}`,
            query: Object.fromEntries(address.searchParams),
            headers: headers as Record<string, string>,
            body: body instanceof FormData ? Object.fromEntries(body) : JSON.parse(typeof body === 'string' ? body : '{}'),
        };
        this.sent.push(sent);

        return (this.replies.get(sent.route) ?? (() => json({message: 'Not Found'}, 404)))(sent);
    }
}

interface AskedPasskey {
    signal: AbortSignal;
    resolve: (credential: unknown) => void;
    reject: (error: unknown) => void;
}

const BYTES = new Uint8Array([1, 2, 3]).buffer;

const CREDENTIAL = {
    id: 'AQID',
    rawId: BYTES,
    type: 'public-key',
    authenticatorAttachment: 'platform',
    getClientExtensionResults: () => ({}),
    response: {clientDataJSON: BYTES, attestationObject: BYTES, authenticatorData: BYTES, signature: BYTES, userHandle: BYTES},
};

/** The options both of the library's questions take. */
export const PASSKEY_OPTIONS = {
    options: {challenge: 'AQID', rp: {id: 'app.test', name: 'App'}, user: {id: 'AQID', name: 'a', displayName: 'A'}, pubKeyCredParams: []},
};

/** A browser with passkeys, whose own window the test answers. */
export class FakePasskeys {
    asked: AskedPasskey[] = [];

    constructor() {
        const ask = ({signal}: {signal: AbortSignal}): Promise<unknown> => new Promise((resolve, reject) => {
            signal.addEventListener('abort', () => reject(signal.reason));
            this.asked.push({signal, resolve, reject});
        });

        vi.stubGlobal('PublicKeyCredential', vi.fn<() => void>());
        Object.defineProperty(navigator, 'credentials', {configurable: true, value: {get: ask, create: ask}});
    }

    /** The person uses the passkey. */
    async use(): Promise<void> {
        this.asked.at(-1)!.resolve(CREDENTIAL);
        await settle();
    }

    /** The browser refuses, or the person closes its window (NotAllowedError). */
    async fail(name: string): Promise<void> {
        this.asked.at(-1)!.reject(new DOMException('Browser words', name));
        await settle();
    }
}

/** Runs what is due now: the task a stopped submit waits for, and every answer that is there. */
export async function settle(): Promise<void> {
    // A millisecond a round: a timer set while another runs is due in the next one.
    for (let round = 0; round < 5; round++) {
        await vi.advanceTimersByTimeAsync(1);
    }
}

export function find<E extends Element = HTMLElement>(selector: string): E {
    const element = document.querySelector<E>(selector);

    if (!element) {
        throw new Error(`Nothing on the page matches ${selector}`);
    }

    return element;
}

export async function press(selector: string): Promise<void> {
    find(selector).click();
    await settle();
}

/** The words of a passkey form, as an app prints them. */
export const WORDS = 'data-refused-text="Refused" data-unanswered-text="Unanswered" data-exists-text="Exists"';
