import {afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest';
import {installUiBehaviours} from '../src/index.js';
import {installPasskeys} from '../src/passkeys.js';
import {FakePasskeys, type FakeServer, find, held, json, offline, PASSKEY_OPTIONS, press, settle} from './passkey-fixtures.js';
import {
    email, FORM, offered, openBy, problemIn, proofServer, proofWindow, shownForms, shownText, typeCode, watchSends, WINDOW,
} from './proof-fixtures.js';

let server: FakeServer;
let passkeys: FakePasskeys;
let sends: string[];
const reload = vi.fn<() => void>();

beforeAll(() => {
    vi.useFakeTimers();
    installUiBehaviours();
    installPasskeys();
    sends = watchSends();
});

afterAll(() => {
    vi.useRealTimers();
});

beforeEach(() => {
    reload.mockReset();
    vi.spyOn(location, 'reload').mockImplementation(reload);
    passkeys = new FakePasskeys();
    server = proofServer();
    sends.length = 0;
    document.head.innerHTML = '<meta name="csrf-token" content="old-token">';
    document.body.innerHTML = FORM + WINDOW;
});

afterEach(async () => {
    proofWindow().close();
    await vi.advanceTimersByTimeAsync(1000);
});

/** The account's ways, as the server lists them. */
const withWays = (...methods: string[]): void => {
    server.on('GET /proof', () => json({is_given: false, methods, email: null}));
};

const field = (form: string): HTMLInputElement => find<HTMLInputElement>(`#${form} [name="code"]`);
const isHidden = (selector: string): boolean => find<Element>(selector).hasAttribute('hidden');
const token = (): string => find<HTMLInputElement>('#save [name="_token"]').value;
const isSaveHeld = (): boolean => find('#save button').hasAttribute('data-held-by');

describe('the window', () => {
    it('opens at the first way the browser can use', async () => {
        await openBy('#save button');
        expect(proofWindow().dataset.proofStep).toBe('passkey');
        proofWindow().close();

        vi.stubGlobal('PublicKeyCredential', undefined);
        await openBy('#save button');
        expect(proofWindow().dataset.proofStep).toBe('app');
    });

    it('shows only what belongs to the step', async () => {
        await openBy('#save button');
        expect([shownText(), shownForms(), offered(), find('#icon').hidden])
            .toEqual(['Use your passkey', ['passkey'], ['app', 'recovery_code'], false]);

        await press('[data-proof-use="recovery_code"]');
        expect([shownText(), shownForms(), offered(), find('#icon').hidden])
            .toEqual(['Enter a recovery code', ['recovery_code'], ['passkey', 'app'], true]);
    });

    it('shows and hides an svg of a step by the attribute, as an svg has no hidden property', async () => {
        find('#icon').insertAdjacentHTML('afterend', `
            <svg id="key" data-proof-when="passkey"></svg>
            <svg id="phone" data-proof-when="app" hidden></svg>`);

        await openBy('#save button');
        expect(['#key', '#phone'].map(isHidden)).toEqual([false, true]);

        await press('[data-proof-use="app"]');
        expect(['#key', '#phone'].map(isHidden)).toEqual([true, false]);
    });

    it('says so when the browser can use none of the ways', async () => {
        vi.stubGlobal('PublicKeyCredential', undefined);
        withWays('passkey');

        await openBy('#save button');

        expect([proofWindow().dataset.proofStep, shownText(), shownForms(), offered()])
            .toEqual(['unsupported', 'No passkeys here', [], []]);
        // Never the cross.
        expect(document.activeElement).toBe(proofWindow());
    });

    // A passkey works only on the host it was made for, and below it: elsewhere a page prints no form for it.
    it('leaves out a way that the page prints no form for', async () => {
        find('#passkey').remove();

        await openBy('#save button');

        expect([proofWindow().dataset.proofStep, shownForms(), offered()]).toEqual(['app', ['app'], ['recovery_code']]);
        proofWindow().close();

        withWays('passkey');
        await openBy('#save button');
        expect(proofWindow().dataset.proofStep).toBe('unsupported');
    });

    it('offers the other ways, never email', async () => {
        find('#proof').insertAdjacentHTML('beforeend', '<button type="button" data-proof-use="retina">Retina</button>');
        server.on('GET /proof', () => json({is_given: false, ...email(), methods: ['app', 'email']}));

        await openBy('#save button');

        expect(offered()).toEqual([]);
        expect(shownForms()).toEqual(['app']);
    });

    it('focuses the field or the main button, and leaves Tab its order', async () => {
        await openBy('#save button');
        expect(document.activeElement).toBe(find('#passkey button'));

        await press('[data-proof-use="app"]');
        expect(document.activeElement).toBe(field('app'));
        expect(field('app').hasAttribute('tabindex')).toBe(false);
    });

    it('starts empty each time', async () => {
        withWays('app', 'recovery_code');
        server.on('POST /proof', () => json({errors: {code: ['Wrong.']}}, 422));
        await openBy('#save button');
        await typeCode('app', '123456');
        field('app').value = '1';
        proofWindow().close();

        await openBy('#save button');

        expect([field('app').value, field('app').hasAttribute('aria-invalid'), problemIn('app')]).toEqual(['', false, '']);
    });

    it('starts empty with another way, and with the one before again', async () => {
        server.on('POST /proof', () => json({errors: {code: ['Wrong.']}}, 422));
        await openBy('#save button');
        await press('[data-proof-use="app"]');
        await typeCode('app', '123456');

        await press('[data-proof-use="recovery_code"]');
        await press('[data-proof-use="app"]');

        expect([field('app').hasAttribute('aria-invalid'), problemIn('app')]).toEqual([false, '']);
    });

    it('leaves a click on a way that the page stopped', async () => {
        await openBy('#save button');
        document.body.addEventListener('click', (event) => event.preventDefault(), {once: true});

        await press('[data-proof-use="app"]');

        expect(proofWindow().dataset.proofStep).toBe('passkey');
    });

    it('ignores the second click of the press that opened it', async () => {
        await press('#save button');

        for (const target of ['[data-proof-use="app"]', '#passkey button', '#cross', '#proof']) {
            await press(target);
        }
        const dismiss = new Event('cancel', {cancelable: true});
        proofWindow().dispatchEvent(dismiss);

        expect(dismiss.defaultPrevented).toBe(true);
        expect(proofWindow().open).toBe(true);
        expect(proofWindow().dataset.proofStep).toBe('passkey');
        expect(passkeys.asked).toEqual([]);

        await vi.advanceTimersByTimeAsync(500);
        await press('#cross');
        expect(proofWindow().open).toBe(false);
    });

    it('sends the way and the code of a form', async () => {
        await openBy('#save button');
        await press('[data-proof-use="recovery_code"]');
        await typeCode('recovery_code', 'ABCDE');

        expect(server.to('POST /proof')[0]!.body).toEqual({_token: 'old-token', method: 'recovery_code', code: 'ABCDE'});
        expect(server.to('POST /proof')[0]!.headers['X-CSRF-TOKEN']).toBe('old-token');
    });

    it('closes, then sends', async () => {
        withWays('app');
        const order: string[] = [];
        proofWindow().addEventListener('close', () => order.push('closed'));
        find('#save').addEventListener('submit', () => order.push(`sent, open: ${proofWindow().open}`));

        await openBy('#save button');
        order.length = 0;
        await typeCode('app', '123456');

        expect(order).toEqual(['closed', 'sent, open: false']);
        expect(sends).toEqual(['save:save']);
        expect(token()).toBe('new-token');
        expect(find<HTMLMetaElement>('meta').content).toBe('new-token');
    });

    it('empties a wrong code and says why, until the next typing', async () => {
        withWays('app');
        server.on('POST /proof', () => json({message: 'Wrong.', errors: {code: ['That code is not right.']}}, 422));
        await openBy('#save button');

        await typeCode('app', '123456');

        expect(problemIn('app')).toBe('That code is not right.');
        expect([field('app').value, field('app').getAttribute('aria-invalid')]).toEqual(['', 'true']);
        expect(document.activeElement).toBe(field('app'));
        expect(sends).toEqual([]);

        field('app').dispatchEvent(new Event('input', {bubbles: true}));
        expect([problemIn('app'), field('app').hasAttribute('aria-invalid')]).toEqual(['', false]);
    });

    it('keeps the code when no answer came', async () => {
        withWays('app');
        server.on('POST /proof', offline);
        await openBy('#save button');

        await typeCode('app', '123456');

        expect([problemIn('app'), field('app').value, field('app').hasAttribute('aria-invalid')]).toEqual(['Unanswered', '123456', false]);
    });

    it('says what is wrong with a passkey', async () => {
        server.on('POST /proof/passkey', () => json({message: 'That passkey was removed.'}, 422));
        await openBy('#save button');

        await press('#passkey button');
        await passkeys.use();

        expect(problemIn('passkey')).toBe('That passkey was removed.');
        expect(find('#passkey button').hasAttribute('data-held-by')).toBe(false);
    });

    it.each([401, 419, 423])('loads the page again when signed out, on a %i', async (status) => {
        withWays('app');
        server.on('POST /proof', () => json({message: 'Unauthenticated.'}, status));
        await openBy('#save button');

        await typeCode('app', '123456');

        expect(reload).toHaveBeenCalledOnce();
        expect(problemIn('app')).toBe('');
    });

    it.each([
        ['the cross', () => press('#cross')],
        ['Escape or a script', async () => proofWindow().close()],
    ])('drops what waited on closing by %s', async (_what, close) => {
        await openBy('#save button');
        await press('#passkey button');

        await close();
        await settle();

        expect(passkeys.asked[0]!.signal.aborted).toBe(true);
        expect(isSaveHeld()).toBe(false);
        expect(sends).toEqual([]);
        expect(problemIn('passkey')).toBe('');
        expect(find<HTMLInputElement>('#save [name="address"]').value).toBe('new@example.com');
    });

    it('writes the token that comes after closing, and sends nothing', async () => {
        withWays('app');
        const answer = held();
        server.on('POST /proof', answer.reply);
        await openBy('#save button');
        await typeCode('app', '123456');

        proofWindow().close();
        await answer.give(json({csrf_token: 'late-token'}));

        expect(token()).toBe('late-token');
        expect(sends).toEqual([]);
    });

    it('says nothing about a refusal that comes after closing', async () => {
        withWays('app');
        const answer = held();
        server.on('POST /proof', answer.reply);
        await openBy('#save button');
        await typeCode('app', '123456');

        proofWindow().close();
        await answer.give(json({message: 'Wrong.'}, 422));

        expect(problemIn('app')).toBe('');
    });

    // A browser fires it a task after close().
    it('ignores a late close', async () => {
        await openBy('#save button');

        proofWindow().dispatchEvent(new Event('close'));
        await typeWithApp();

        expect(sends).toEqual(['save:save']);
    });

    it('keeps what a script waits for after it was given, whenever the close comes', async () => {
        withWays('app');
        vi.spyOn(proofWindow(), 'close').mockImplementation(() => proofWindow().removeAttribute('open'));
        server.on('GET /passkeys/options', () => json(PASSKEY_OPTIONS));
        find('#save').setAttribute('data-passkey', 'add');
        find('#save').setAttribute('data-passkey-options', '/passkeys/options');
        await openBy('#save button');
        await typeCode('app', '123456');

        proofWindow().dispatchEvent(new Event('close'));

        expect(passkeys.asked).toHaveLength(1);
        expect(passkeys.asked[0]!.signal.aborted).toBe(false);
        await passkeys.fail('NotAllowedError');
    });

    it('cancels the browser\'s question when another way is chosen', async () => {
        await openBy('#save button');
        await press('#passkey button');

        await press('[data-proof-use="app"]');

        expect(passkeys.asked[0]!.signal.aborted).toBe(true);
        expect(problemIn('passkey')).toBe('');
        expect(find('#app button').hasAttribute('data-held-by')).toBe(false);
        await typeCode('app', '123456');
        expect(sends).toEqual(['save:save']);
    });

    it('closes a question of the browser that was still loading', async () => {
        const options = held();
        server.on('GET /proof/passkey', options.reply);
        await openBy('#save button');
        await press('#passkey button');

        await press('[data-proof-use="app"]');
        await options.give(json(PASSKEY_OPTIONS));
        expect(passkeys.asked).toHaveLength(1);
        await vi.advanceTimersByTimeAsync(50);
        await settle();

        expect(passkeys.asked[0]!.signal.aborted).toBe(true);
        expect(find('#app button').hasAttribute('data-held-by')).toBe(false);
    });

    it('counts a passkey that was already on its way', async () => {
        const answer = held();
        server.on('POST /proof/passkey', answer.reply);
        await openBy('#save button');
        await press('#passkey button');
        await passkeys.use();

        await press('[data-proof-use="app"]');
        await answer.give(json({csrf_token: 'new-token'}));

        expect(sends).toEqual(['save:save']);
    });

    it('holds the buttons of its other forms while one is sent, and lets the field be typed in', async () => {
        const answer = held();
        server.on('POST /proof/passkey', answer.reply);
        await openBy('#save button');
        await press('#passkey button');
        await passkeys.use();
        await press('[data-proof-use="app"]');
        await vi.advanceTimersByTimeAsync(1000);

        expect(find('#app button').getAttribute('aria-disabled')).toBe('true');
        expect(find('#app button').hasAttribute('data-busy-by')).toBe(false);
        expect(find('#passkey button').dataset.busyBy).toBe('proof');
        expect(field('app').disabled).toBe(false);

        // A script's submit, which no held button stops.
        field('app').value = '123456';
        find<HTMLFormElement>('#app').requestSubmit();
        expect(server.to('POST /proof')).toEqual([]);

        await answer.give(json({message: 'No.'}, 422));
        expect(find('#app button').hasAttribute('aria-disabled')).toBe(false);
        // Another way is in use: its refusal belongs to nothing that shows.
        expect(problemIn('passkey')).toBe('');
    });

    it('says nothing about a code whose way was left', async () => {
        const answer = held();
        server.on('POST /proof', answer.reply);
        await openBy('#save button');
        await press('[data-proof-use="app"]');
        await typeCode('app', '123456');

        await press('[data-proof-use="recovery_code"]');
        await answer.give(json({message: 'Wrong.'}, 422));

        expect(problemIn('app')).toBe('');
        expect(document.activeElement).toBe(field('recovery_code'));
    });

    it('waits for a request on its way before it asks again', async () => {
        withWays('app');
        const answer = held();
        server.on('POST /proof', answer.reply);
        await openBy('#save button');
        await typeCode('app', '123456');
        proofWindow().close();
        server.on('GET /proof', () => json({is_given: true, methods: ['app'], email: null}));

        await press('#save button');
        expect(server.to('GET /proof')).toHaveLength(1);

        await answer.give(json({csrf_token: 'new-token'}));
        expect(server.to('GET /proof')).toHaveLength(2);
        expect(sends).toEqual(['save:save']);
    });

    it('stands over another dialog and leads back into it', async () => {
        document.body.innerHTML = `<dialog id="settings" open>${FORM}</dialog>${WINDOW}`;

        await openBy('#save button');
        expect([proofWindow().open, find<HTMLDialogElement>('#settings').open]).toEqual([true, true]);

        await press('#cross');
        expect([proofWindow().open, find<HTMLDialogElement>('#settings').open]).toEqual([false, true]);
    });

    it('sends the forms of the same kind outside it as they are', async () => {
        document.body.insertAdjacentHTML('beforeend', `
            <form id="page-code" method="POST" action="/proof" data-proof-code><input name="code" value="1"><button>Confirm</button></form>
            <form id="page-mail" method="POST" action="/proof/code" data-proof-mail><button>Send again</button></form>`);

        // The server's own refusal stays as it printed it.
        find('#page-code input').setAttribute('aria-invalid', 'true');
        find('#page-code input').dispatchEvent(new Event('input', {bubbles: true}));
        expect(find('#page-code input').getAttribute('aria-invalid')).toBe('true');
        await press('#page-code button');
        await press('#page-mail button');

        expect(server.sent).toEqual([]);
        expect(sends).toEqual(['page-code', 'page-mail']);
    });
});

async function typeWithApp(): Promise<void> {
    await press('[data-proof-use="app"]');
    await typeCode('app', '123456');
}
