import {afterEach, describe, expect, it, vi} from 'vitest';
import {answerTo, get, refreshToken} from '../src/laravel-request.js';
import {FakeServer, find, html, json, offline} from './passkey-fixtures.js';

const tokens = (): string[] => [...document.querySelectorAll<HTMLInputElement>('input')].map(({value}) => value);

afterEach(() => {
    vi.useRealTimers();
    document.head.innerHTML = '';
    document.body.innerHTML = '';
    document.documentElement.lang = '';
});

describe('a request of the package', () => {
    it('sends what post() sends, but for the token a GET needs none of', async () => {
        document.head.innerHTML = '<meta name="csrf-token" content="token-123">';
        document.documentElement.lang = 'fr';
        const server = new FakeServer().on('GET /proof', () => json({is_given: true}));

        expect(await answerTo(get('/proof'))).toEqual({kind: 'answered', fields: {is_given: true}});
        expect(server.sent[0]!.headers).toEqual({
            'X-Requested-With': 'XMLHttpRequest',
            Accept: 'application/json',
            'Accept-Language': 'fr',
        });
    });
});

describe('answerTo', () => {
    it.each([
        ['the first error of a refusal', () => json({message: 'Wrong. (and 1 more error)', errors: {code: ['Wrong.', 'Short.'], method: ['Gone.']}}, 422), {kind: 'worded', sentence: 'Wrong.'}],
        ['its message without errors', () => json({message: 'Too many codes.'}, 429), {kind: 'worded', sentence: 'Too many codes.'}],
        ['its message beside errors of another form', () => json({message: 'Not yours.', errors: []}, 403), {kind: 'worded', sentence: 'Not yours.'}],
        ['why another session was faster', () => json({message: 'Your account changed in the meantime.'}, 409), {kind: 'worded', sentence: 'Your account changed in the meantime.'}],
        ['no answer in a refusal without words', () => json(null, 422), {kind: 'unanswered'}],
        ['no answer in an error of the server', () => json({message: 'Server Error'}, 500), {kind: 'unanswered'}],
        ['no answer in an unknown address', () => json({message: 'Not Found'}, 404), {kind: 'unanswered'}],
        ['no answer in a page', () => html(), {kind: 'unanswered'}],
        ['no answer without a connection', offline, {kind: 'unanswered'}],
        ['a page that is over when signed out', () => json({message: 'Unauthenticated.'}, 401), {kind: 'over'}],
        ['a page that is over when it is too old', () => html(419), {kind: 'over'}],
        ['a page that is over when a second step is owed', () => json({message: 'Locked.'}, 423), {kind: 'over'}],
    ])('tells %s', async (_what, reply, answer) => {
        new FakeServer().on('GET /proof', reply);

        expect(await answerTo(get('/proof'))).toEqual(answer);
    });
});

describe('refreshToken', () => {
    const PAGE = '<form><input type="hidden" name="_token" value="old"></form><form><input type="hidden" name="_token" value="old"><input name="other" value="old"></form>';

    it('writes a new token into the meta tag and every form', () => {
        document.head.innerHTML = '<meta name="csrf-token" content="old">';
        document.body.innerHTML = PAGE;

        refreshToken({csrf_token: 'new'});

        expect(find<HTMLMetaElement>('meta').content).toBe('new');
        expect(tokens()).toEqual(['new', 'new', 'old']);
    });

    it.each([[{}], [{csrf_token: ''}], [{csrf_token: 5}]])('leaves the page alone without one: %j', (fields) => {
        document.head.innerHTML = '<meta name="csrf-token" content="old">';
        document.body.innerHTML = PAGE;

        refreshToken(fields);

        expect(find<HTMLMetaElement>('meta').content).toBe('old');
        expect(tokens()).toEqual(['old', 'old', 'old']);
    });
});
