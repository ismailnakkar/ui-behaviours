import {afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest';
import {installUiBehaviours} from '../src/index.js';
import {installPasskeys, withProof} from '../src/passkeys.js';
import {FakePasskeys, type FakeServer, find, held, html, json, offline, PASSKEY_OPTIONS, press, settle} from './passkey-fixtures.js';
import {email, FORM, openBy, problemIn, proofServer, proofWindow, typeCode, watchSends, WINDOW} from './proof-fixtures.js';

let server: FakeServer;
let passkeys: FakePasskeys;
let sends: string[];

// The passkeys first: their listener still runs after the confirm's.
beforeAll(() => {
    vi.useFakeTimers();
    installPasskeys();
    installUiBehaviours();
    sends = watchSends();
});

afterAll(() => {
    vi.useRealTimers();
});

beforeEach(() => {
    passkeys = new FakePasskeys();
    server = proofServer();
    sends.length = 0;
    document.body.innerHTML = FORM + WINDOW;
});

afterEach(async () => {
    proofWindow().close();
    await vi.advanceTimersByTimeAsync(1000);
    document.body.innerHTML = '<dialog id="proof"></dialog>';
});

const isHeld = (selector = '#save button'): boolean => find(selector).dataset.heldBy === 'proof';
const given = (): Response => json({is_given: true, methods: ['app'], email: null});

describe('data-needs-proof', () => {
    it('opens the window, and sends the form once the server has the proof', async () => {
        await openBy('#save button');

        expect(proofWindow().open).toBe(true);
        expect(sends).toEqual([]);
        expect(isHeld()).toBe(true);

        await press('#passkey button');
        await passkeys.use();

        expect(proofWindow().open).toBe(false);
        expect(sends).toEqual(['save:save']);
        expect(isHeld()).toBe(false);
    });

    it('sends at once while a proof is fresh', async () => {
        server.on('GET /proof', given);

        await press('#save button');

        expect(server.routes()).toEqual(['GET /proof']);
        expect(server.sent[0]!.query).toEqual({});
        expect(sends).toEqual(['save:save']);
        expect(proofWindow().open).toBe(false);
    });

    it('shows that it asks a second after the press', async () => {
        const state = held();
        server.on('GET /proof', state.reply);

        await press('#save button');
        expect(find('#save button').getAttribute('aria-disabled')).toBe('true');
        expect(find('#save button').hasAttribute('data-busy-by')).toBe(false);
        await vi.advanceTimersByTimeAsync(1000);
        expect(find('#save button').dataset.busyBy).toBe('proof');

        await state.give(given());
        expect(sends).toEqual(['save:save']);
    });

    it('sends without a window', async () => {
        proofWindow().remove();
        document.body.insertAdjacentHTML('beforeend', '<dialog id="proof"></dialog>');

        find('#save button').click();

        expect(sends).toEqual(['save:save']);
        expect(server.sent).toEqual([]);
    });

    it.each([
        ['without a connection', offline],
        ['after an error of the server', () => json({message: 'Server Error'}, 500)],
        ['when signed out', () => json({message: 'Unauthenticated.'}, 401)],
        ['when refused', () => json({message: 'Too many.'}, 429)],
        ['after an answer that is a page', () => html()],
        ['after an answer that is no state', () => json({ok: true})],
        ['to an account without a way', () => json({is_given: false, methods: [], email: null})],
        ['to an account with ways this release does not know', () => json({is_given: false, methods: ['retina'], email: null})],
    ])('sends %s', async (_what, reply) => {
        server.on('GET /proof', reply);

        await press('#save button');

        expect(sends).toEqual(['save:save']);
        expect(proofWindow().open).toBe(false);
        expect(isHeld()).toBe(false);
    });

    // POST only, as the send hold refuses a second submit of a form it still has marked.
    it('sends after an answer that is there before the next task', async () => {
        vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Blocked')));

        await press('#save button');

        expect(sends).toEqual(['save:save']);
    });

    it('asks data-confirm first and once, whichever was installed first', async () => {
        const ask = vi.fn<() => boolean>(() => false);
        vi.stubGlobal('confirm', ask);
        find('#save').dataset.confirm = 'Change it?';

        await press('#save button');
        expect(server.sent).toEqual([]);

        ask.mockReturnValue(true);
        await openBy('#save button');
        expect(ask).toHaveBeenCalledTimes(2);

        await typeWay('123456');
        expect(ask).toHaveBeenCalledTimes(2);
        expect(sends).toEqual(['save:save']);
    });

    it('leaves a cancelled submit alone', async () => {
        document.body.addEventListener('submit', (event) => event.preventDefault(), {once: true});

        await press('#save button');

        expect(server.sent).toEqual([]);
        expect(sends).toEqual([]);
        expect(isHeld()).toBe(false);
    });

    it('takes the purpose of the button before that of the form', async () => {
        server.on('GET /proof', given);
        find('#save').dataset.needsProof = 'strong';
        find('#save').insertAdjacentHTML('beforeend', '<button id="own" value="own" data-needs-proof="passkey">Own</button>');

        await press('#save button');
        await press('#own');

        expect(server.sent.map(({query}) => query)).toEqual([{purpose: 'strong'}, {purpose: 'passkey'}]);
        expect(sends).toEqual(['save:save', 'save:own']);
    });

    it('asks for the button alone that has it', async () => {
        find('#save').removeAttribute('data-needs-proof');
        find('#save').insertAdjacentHTML('beforeend', '<button id="own" value="own" data-needs-proof>Own</button>');

        find('#save button').click();
        expect(sends).toEqual(['save:save']);
        await vi.advanceTimersByTimeAsync(0);

        await openBy('#own');
        expect(proofWindow().open).toBe(true);
    });

    it('names the purpose in every request', async () => {
        find('#save').dataset.needsProof = 'strong';
        server.on('GET /proof', () => json({is_given: false, ...email(), methods: ['passkey', 'app', 'email']}))
            .on('POST /proof/passkey', () => json({message: 'Gone.'}, 422));

        await openBy('#save button');
        await press('#passkey button');
        await passkeys.use();
        await press('[data-proof-use="app"]');
        await typeCode('app', '123456');

        expect(server.routes()).toEqual(['GET /proof', 'GET /proof/passkey', 'POST /proof/passkey', 'POST /proof']);
        expect(server.sent.map(({query}) => query.purpose)).toEqual(['strong', 'strong', 'strong', 'strong']);
    });

    it('names it in the request for a mail', async () => {
        find('#save').dataset.needsProof = 'strong';
        server.on('GET /proof', () => json({is_given: false, ...email()}));

        await openBy('#save button');

        expect(server.to('POST /proof/code')[0]!.query).toEqual({purpose: 'strong'});
    });

    it('sends the newest of two', async () => {
        const first = held();
        server.on('GET /proof', first.reply);
        document.body.insertAdjacentHTML('afterbegin', FORM.replace('id="save"', 'id="other"'));

        await press('#save button');
        server.on('GET /proof', given);
        await press('#other button');

        expect(isHeld()).toBe(false);
        expect(sends).toEqual(['other:save']);

        await first.give(given());
        expect(sends).toEqual(['other:save']);
    });

    it('sends when the window left the page meanwhile', async () => {
        const state = held();
        server.on('GET /proof', state.reply);
        await press('#save button');
        const dialog = proofWindow();
        dialog.remove();

        await state.give(json({is_given: false, methods: ['app'], email: null}));

        expect(sends).toEqual(['save:save']);
        document.body.append(dialog);
    });

    it('drops a form that left the page', async () => {
        await openBy('#save button');
        find('#save').remove();

        await typeWay('123456');

        expect(sends).toEqual([]);
        expect(proofWindow().open).toBe(false);
    });

    it('sends nothing by itself once the person left the page, and asks anew on a page that comes back', async () => {
        const state = held();
        server.on('GET /proof', state.reply);
        await press('#save button');

        window.dispatchEvent(new Event('pagehide'));
        expect(isHeld()).toBe(false);
        await state.give(given());
        expect(sends).toEqual([]);

        server.on('GET /proof', () => json({is_given: false, methods: ['app'], email: null}));
        await openBy('#save button');
        window.dispatchEvent(new Event('pagehide'));
        expect([proofWindow().open, isHeld()]).toEqual([false, false]);

        await openBy('#save button');
        await typeCode('app', '123456');
        expect(sends).toEqual(['save:save']);
    });

    // Firefox and Safari fail the page's requests as soon as it is left, before pagehide.
    it('is not sent over the page that the person goes to meanwhile', async () => {
        let fail: (error: unknown) => void;
        server.on('GET /proof', () => new Promise((_resolve, reject) => {
            fail = reject;
        }));
        await press('#save button');

        window.dispatchEvent(new Event('beforeunload'));
        fail!(new TypeError('NetworkError'));
        await settle();

        expect(sends).toEqual([]);
        expect(isHeld()).toBe(false);
    });

    it('goes on after a download, which only looks like leaving', async () => {
        const state = held();
        server.on('GET /proof', state.reply);
        await press('#save button');

        window.dispatchEvent(new Event('beforeunload'));
        await state.give(given());

        expect(sends).toEqual(['save:save']);
    });

    it('asks first for a passkey that is added, then starts it', async () => {
        server.on('GET /passkeys/options', () => json(PASSKEY_OPTIONS));
        document.body.insertAdjacentHTML('beforeend', `
            <form id="add" method="POST" action="/passkeys" data-needs-proof data-passkey="add" data-passkey-options="/passkeys/options"><button>Add</button></form>`);

        await openBy('#add button');
        expect(passkeys.asked).toEqual([]);

        await typeWay('123456');

        expect(passkeys.asked).toHaveLength(1);
        expect(passkeys.asked[0]!.signal.aborted).toBe(false);
        expect(sends).toEqual([]);
        await passkeys.fail('NotAllowedError');
    });

    it('leaves a button that only closes the form\'s dialog alone', async () => {
        find('#save').insertAdjacentHTML('beforeend', '<button id="cancel" value="cancel" formmethod="dialog">Cancel</button>');

        find('#cancel').click();
        await settle();

        expect(server.sent).toEqual([]);
        expect(sends).toEqual(['save:cancel']);
    });
});

describe('withProof', () => {
    it('runs a script\'s action once the server has the proof', async () => {
        const action = vi.fn<() => void>();

        withProof('strong', action);
        await settle();
        await vi.advanceTimersByTimeAsync(500);
        expect(action).not.toHaveBeenCalled();
        expect(server.sent[0]!.query).toEqual({purpose: 'strong'});

        await typeWay('123456');
        expect(action).toHaveBeenCalledOnce();
    });

    it('runs nothing when the person closes the window', async () => {
        const action = vi.fn<() => void>();

        withProof('', action);
        await settle();
        proofWindow().close();
        server.on('GET /proof', given);
        await press('#save button');

        expect(action).not.toHaveBeenCalled();
        expect(sends).toEqual(['save:save']);
    });

    it('runs at once without a window', () => {
        proofWindow().removeAttribute('data-proof-window');
        const action = vi.fn<() => void>();

        withProof('', action);

        expect(action).toHaveBeenCalledOnce();
    });

    it('closes an open window when the proof is there meanwhile', async () => {
        const action = vi.fn<() => void>();
        await openBy('#save button');
        server.on('GET /proof', given);

        withProof('', action);
        await settle();

        expect(action).toHaveBeenCalledOnce();
        expect(proofWindow().open).toBe(false);
    });

    it('takes the place of what the open window was asked for', async () => {
        const action = vi.fn<() => void>();
        await openBy('#save button');

        withProof('', action);
        expect(isHeld()).toBe(false);
        await settle();
        await vi.advanceTimersByTimeAsync(500);
        await typeWay('123456');

        expect(action).toHaveBeenCalledOnce();
        expect(sends).toEqual([]);
    });
});

/** Confirms by the app, whichever way the window opened with. */
async function typeWay(code: string): Promise<void> {
    await press('[data-proof-use="app"]');
    await typeCode('app', code);
    expect(problemIn('app')).toBe('');
}
