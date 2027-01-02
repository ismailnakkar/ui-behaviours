import {vi} from 'vitest';
import {FakeServer, find, json, OPENING_MS, PASSKEY_OPTIONS, press} from './passkey-fixtures.js';

export const ADDRESS = 'j***@example.com';

interface State {
    is_given?: boolean;
    methods?: string[];
    email?: {address: string; is_reachable: boolean; is_sent: boolean; resend_in: number} | null;
}

export const email = (state: Partial<NonNullable<State['email']>> = {}): State => ({
    methods: ['email'],
    email: {address: ADDRESS, is_reachable: true, is_sent: false, resend_in: 0, ...state},
});

/** A server that wants a proof by every way, and takes each. */
export function proofServer(state: State = {}): FakeServer {
    return new FakeServer()
        .on('GET /proof', () => json({is_given: false, methods: ['passkey', 'app', 'recovery_code'], email: null, ...state}))
        .on('POST /proof', () => json({csrf_token: 'new-token'}))
        .on('POST /proof/code', () => json({resend_in: 60}))
        .on('GET /proof/passkey', () => json(PASSKEY_OPTIONS))
        .on('POST /proof/passkey', () => json({csrf_token: 'new-token', redirect: '/elsewhere'}));
}

const codeForm = (way: string): string => `
    <form id="${way}" method="POST" action="/proof" data-proof-code data-proof-when="${way}" hidden>
        <input type="hidden" name="_token" value="old-token">
        <input type="hidden" name="method" value="${way}">
        <input name="code" required maxlength="64" aria-describedby="${way}-problem">
        <p id="${way}-problem" role="alert" data-problem data-unanswered-text="Unanswered"></p>
        <button data-waiting-label="">Confirm</button>
    </form>`;

/** The README's window. */
export const WINDOW = `
    <dialog id="proof" closedby="any" data-proof-window="/proof" aria-describedby="proof-text">
        <button type="button" id="cross" data-close-modal aria-label="Close"></button>
        <span id="icon" data-proof-when="passkey unsupported"></span>
        <div id="proof-text" role="status">
            <p data-proof-when="passkey">Use your passkey</p>
            <p data-proof-when="app" hidden>Enter the code of your app</p>
            <p data-proof-when="recovery_code" hidden>Enter a recovery code</p>
            <p data-proof-when="sending" hidden>Sending to <bdi data-proof-address></bdi></p>
            <p data-proof-when="sent" hidden>Sent to <bdi data-proof-address></bdi></p>
            <p data-proof-when="unreachable" hidden>No mail reaches <bdi data-proof-address></bdi></p>
            <p data-proof-when="unsupported" hidden>No passkeys here</p>
        </div>
        <form id="passkey" method="POST" action="/proof/passkey" data-passkey="confirm" data-passkey-options="/proof/passkey" data-proof-when="passkey">
            <input type="hidden" name="_token" value="old-token">
            <p role="alert" data-problem data-refused-text="Refused" data-unanswered-text="Unanswered"></p>
            <button data-waiting-label="">Use passkey</button>
        </form>
        ${['app', 'recovery_code', 'email'].map(codeForm).join('')}
        <form id="mail" method="POST" action="/proof/code" data-proof-mail data-proof-when="email" hidden>
            <input type="hidden" name="_token" value="old-token">
            <button data-waiting-label="" data-countdown-words="Send again in :time">Send again</button>
            <p role="alert" data-problem data-unanswered-text="Unanswered"></p>
        </form>
        <button type="button" data-proof-use="passkey" hidden>Passkey</button>
        <button type="button" data-proof-use="app" hidden>App</button>
        <button type="button" data-proof-use="recovery_code" hidden>Recovery code</button>
    </dialog>`;

/** A form on the page that waits for a proof. */
export const FORM = `
    <form id="save" method="POST" action="/address" data-needs-proof>
        <input type="hidden" name="_token" value="old-token">
        <input name="address" value="new@example.com">
        <button name="step" value="save">Save</button>
    </form>`;

export const proofWindow = (): HTMLDialogElement => find<HTMLDialogElement>('#proof');

/** What is shown of the window's sentences. */
export const shownText = (): string => [...document.querySelectorAll<HTMLElement>('#proof-text > p')]
    .filter((sentence) => !sentence.hidden)
    .map((sentence) => sentence.textContent)
    .join('|');

/** The ids of the forms the window shows. */
export const shownForms = (): string[] => [...document.querySelectorAll<HTMLElement>('#proof form')]
    .filter((form) => !form.hidden)
    .map((form) => form.id);

/** The other ways the window offers. */
export const offered = (): (string | undefined)[] => [...document.querySelectorAll<HTMLElement>('[data-proof-use]')]
    .filter((button) => !button.hidden)
    .map((button) => button.dataset.proofUse);

export const problemIn = (form: string): string => find(`#${form} [data-problem]`).textContent ?? '';

/** Presses a page's button, and waits until the window takes presses. */
export async function openBy(button: string): Promise<void> {
    await press(button);
    await vi.advanceTimersByTimeAsync(OPENING_MS);
}

export async function typeCode(form: string, code: string): Promise<void> {
    const field = find<HTMLInputElement>(`#${form} [name="code"]`);
    field.value = code;
    field.dispatchEvent(new Event('input', {bubbles: true}));
    await press(`#${form} button`);
}

/** The forms the browser would send, by id and the pressed button's value. */
export function watchSends(): string[] {
    const sends: string[] = [];

    // After the package's own listener on the window.
    window.addEventListener('submit', (event) => {
        if (!event.defaultPrevented) {
            const {submitter} = event;
            sends.push([(event.target as HTMLElement).id, submitter instanceof HTMLButtonElement ? submitter.value : ''].filter(Boolean).join(':'));
        }

        event.preventDefault();
    });

    return sends;
}
