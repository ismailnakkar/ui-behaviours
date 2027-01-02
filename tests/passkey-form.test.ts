import {afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest';
import {installUiBehaviours} from '../src/index.js';
import {installPasskeys} from '../src/passkeys.js';
import {
    FakePasskeys, FakeServer, find, held, html, json, offline, PASSKEY_OPTIONS, press, redirectedTo, settle, WORDS,
} from './passkey-fixtures.js';

const ADD = `
    <form id="add" method="POST" action="/passkeys" data-passkey="add" data-passkey-options="/passkeys/options">
        <p role="alert" data-problem ${WORDS}></p>
        <button data-waiting-label="">Add a passkey</button>
    </form>`;

const SIGN_IN = `
    <input type="checkbox" id="remember">
    <form id="sign-in" method="POST" action="/login/passkey" data-passkey="sign-in"
          data-passkey-options="/login/passkey/options" data-passkey-remember="remember">
        <p role="alert" data-problem ${WORDS}></p>
        <button>Sign in with a passkey</button>
    </form>`;

let server: FakeServer;
let passkeys: FakePasskeys;
const reload = vi.fn<() => void>();
const assign = vi.fn<(url: string | URL) => void>();

// The listeners sit on the document and outlive each test's markup: install once.
beforeAll(() => {
    vi.useFakeTimers();
    document.documentElement.lang = 'fr';
    installUiBehaviours();
    installPasskeys();
});

afterAll(() => {
    vi.useRealTimers();
});

beforeEach(() => {
    reload.mockReset();
    assign.mockReset();
    vi.spyOn(location, 'reload').mockImplementation(reload);
    vi.spyOn(location, 'assign').mockImplementation(assign);
    passkeys = new FakePasskeys();
    server = new FakeServer()
        .on('GET /passkeys/options', () => json(PASSKEY_OPTIONS))
        .on('POST /passkeys', () => json({id: 1}))
        .on('GET /login/passkey/options', () => json(PASSKEY_OPTIONS))
        .on('POST /login/passkey', () => json({redirect: '/home'}));
});

afterEach(async () => {
    // Ends the question a case left open.
    await passkeys.fail('NotAllowedError').catch(() => undefined);
    document.body.innerHTML = '';
});

const problem = (): string => find('[data-problem]').textContent ?? '';
const isShut = (): boolean => find('form button').getAttribute('aria-disabled') === 'true';

describe('data-passkey', () => {
    it('adds a passkey and loads the page again, its button shut until then', async () => {
        document.body.innerHTML = ADD;

        await press('#add button');

        expect(isShut()).toBe(true);
        expect(find('#add button').hasAttribute('data-busy-by')).toBe(false);
        await vi.advanceTimersByTimeAsync(1000);
        expect(find('#add button').dataset.busyBy).toBe('passkey');

        await passkeys.use();

        expect(server.routes()).toEqual(['GET /passkeys/options', 'POST /passkeys']);
        expect(server.sent[1]!.body).toMatchObject({name: 'passkey', credential: {id: 'AQID'}});
        expect(reload).toHaveBeenCalledOnce();
        expect(assign).not.toHaveBeenCalled();
        expect(isShut()).toBe(true);
    });

    it('sends the headers of a Laravel request, and no purpose', async () => {
        document.body.innerHTML = ADD;

        await press('#add button');
        await passkeys.use();

        for (const {headers, query} of server.sent) {
            expect(headers).toMatchObject({'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json', 'Accept-Language': 'fr'});
            expect(query).toEqual({});
        }
    });

    it('names the passkey as the form does', async () => {
        document.body.innerHTML = ADD.replace('<p', '<input name="name" value="My phone"><p');

        await press('#add button');
        await passkeys.use();

        expect(server.sent[1]!.body).toMatchObject({name: 'My phone'});
    });

    it('follows the redirect', async () => {
        server.on('POST /passkeys', () => json({redirect: '/settings'}));
        document.body.innerHTML = ADD;

        await press('#add button');
        await passkeys.use();

        expect(assign).toHaveBeenCalledExactlyOnceWith('/settings');
        expect(reload).not.toHaveBeenCalled();
    });

    it('signs in and sends the tick as it is after the question', async () => {
        document.body.innerHTML = SIGN_IN;

        await press('#sign-in button');
        find<HTMLInputElement>('#remember').checked = true;
        await passkeys.use();

        expect(server.sent[1]).toMatchObject({route: 'POST /login/passkey', body: {remember: true, credential: {id: 'AQID'}}});
        expect(assign).toHaveBeenCalledExactlyOnceWith('/home');
    });

    it('goes on when signed in in another tab', async () => {
        server.on('GET /login/passkey/options', () => redirectedTo('https://app.test/home'));
        document.body.innerHTML = SIGN_IN;

        await press('#sign-in button');

        expect(assign).toHaveBeenCalledExactlyOnceWith('https://app.test/home');
        expect(problem()).toBe('');
    });

    // laravel-accounts answers so to who is signed in, also from a sign-in page that the browser kept.
    it('loads the page again when the server says that somebody is signed in already', async () => {
        server.on('GET /login/passkey/options', () => json({message: 'You are already signed in. Reload the page.'}, 409));
        document.body.innerHTML = SIGN_IN;

        await press('#sign-in button');

        expect(reload).toHaveBeenCalledOnce();
        expect(problem()).toBe('');
    });

    it('follows no such redirect while adding one', async () => {
        server.on('GET /passkeys/options', () => redirectedTo('https://app.test/home'));
        document.body.innerHTML = ADD;

        await press('#add button');

        expect(assign).not.toHaveBeenCalled();
        expect(problem()).toBe('Unanswered');
    });

    it('confirms on a page of its own and goes where that leads', async () => {
        server.on('GET /proof/passkey', () => json(PASSKEY_OPTIONS)).on('POST /proof/passkey', () => json({csrf_token: 'new', redirect: '/intended'}));
        document.body.innerHTML = '<form method="POST" action="/proof/passkey" data-passkey="confirm" data-passkey-options="/proof/passkey"><button>Use passkey</button></form>';

        await press('form button');
        await passkeys.use();

        expect(assign).toHaveBeenCalledExactlyOnceWith('/intended');
    });

    it.each([
        ['a refusal in the server\'s words', () => json({message: 'Too many passkeys.'}, 422), 'Too many passkeys.'],
        ['a forbidden step in the server\'s words', () => json({message: 'You only look.'}, 403), 'You only look.'],
        ['a change by another session in the server\'s words', () => json({message: 'Your account changed.'}, 409), 'Your account changed.'],
        ['too many requests in the server\'s words', () => json({message: 'Wait a minute.'}, 429), 'Wait a minute.'],
        ['a refusal without words', () => json({}, 422), 'Unanswered'],
        ['an error of the server', () => json({message: 'Server Error'}, 500), 'Unanswered'],
        ['an answer that is no JSON', () => html(), 'Unanswered'],
        ['no connection', offline, 'Unanswered'],
    ])('says %s', async (_what, reply, words) => {
        server.on('POST /passkeys', reply);
        document.body.innerHTML = ADD;

        await press('#add button');
        await passkeys.use();

        expect(problem()).toBe(words);
        expect(isShut()).toBe(false);
        expect(reload).not.toHaveBeenCalled();
    });

    it.each([401, 419, 423])('loads the page again on a %i, and says nothing', async (status) => {
        server.on('GET /passkeys/options', () => json({message: 'Unauthenticated.'}, status));
        document.body.innerHTML = ADD;

        await press('#add button');

        expect(reload).toHaveBeenCalledOnce();
        expect(problem()).toBe('');
    });

    // Never the library's texts.
    it.each([
        ['InvalidStateError', 'Exists'],
        ['SecurityError', 'Refused'],
        ['NotSupportedError', 'Refused'],
        ['NotAllowedError', ''],
    ])('says a %s of the browser in the app\'s words', async (name, words) => {
        document.body.innerHTML = ADD;

        await press('#add button');
        await passkeys.fail(name);

        expect(problem()).toBe(words);
        expect(isShut()).toBe(false);
    });

    it('says that the browser\'s window was closed where the app has a word for it', async () => {
        document.body.innerHTML = ADD.replace('data-problem', 'data-problem data-cancelled-text="Press again"');

        await press('#add button');
        await passkeys.fail('NotAllowedError');

        expect(problem()).toBe('Press again');

        await press('#add button');
        expect(problem()).toBe('');
    });

    it('says nothing where the app has no word', async () => {
        server.on('GET /passkeys/options', offline);
        document.body.innerHTML = ADD.replace(WORDS, '');

        await press('#add button');

        expect(problem()).toBe('');
    });

    it('asks once after two presses', async () => {
        document.body.innerHTML = ADD;

        await press('#add button');
        await press('#add button');

        expect(server.routes()).toEqual(['GET /passkeys/options']);
        expect(passkeys.asked).toHaveLength(1);
    });

    it('gives the question of one form up for that of another, without a word', async () => {
        document.body.innerHTML = ADD + SIGN_IN;

        await press('#add button');
        await press('#sign-in button');

        expect(passkeys.asked.map(({signal}) => signal.aborted)).toEqual([true, false]);
        expect(problem()).toBe('');
        expect(isShut()).toBe(false);

        await passkeys.use();
        expect(assign).toHaveBeenCalledExactlyOnceWith('/home');
    });

    it('asks only for the newest of three', async () => {
        const options = held();
        server.on('GET /passkeys/options', options.reply);
        document.body.innerHTML = ADD + SIGN_IN + SIGN_IN.replaceAll('sign-in"', 'again"').replace('data-passkey="again"', 'data-passkey="sign-in"');

        await press('#add button');
        await press('#sign-in button');
        await press('#again button');
        await options.give(json(PASSKEY_OPTIONS));
        await vi.advanceTimersByTimeAsync(50);
        await settle();

        expect(server.to('GET /login/passkey/options')).toHaveLength(1);
        expect(passkeys.asked.map(({signal}) => signal.aborted)).toEqual([true, false]);
    });

    it('opens its button again on a page that comes back', async () => {
        document.body.innerHTML = SIGN_IN;
        await press('#sign-in button');
        await passkeys.use();

        window.dispatchEvent(Object.assign(new Event('pageshow'), {persisted: false}));
        expect(isShut()).toBe(true);
        window.dispatchEvent(Object.assign(new Event('pageshow'), {persisted: true}));
        expect(isShut()).toBe(false);
    });

    it('leaves a submit that the page stopped alone, and a button that only closes the form\'s dialog', async () => {
        document.body.innerHTML = ADD.replace('<button', '<button id="cancel" formmethod="dialog">Cancel</button><button id="send"');

        await press('#cancel');
        document.body.addEventListener('submit', (event) => event.preventDefault(), {once: true});
        await press('#send');

        expect(server.sent).toEqual([]);
    });
});
