import {afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest';
import {installUiBehaviours} from '../src/index.js';
import {installPasskeys} from '../src/passkeys.js';
import {type FakeServer, find, held, json, offline, press} from './passkey-fixtures.js';
import {ADDRESS, email, FORM, openBy, problemIn, proofServer, proofWindow, shownForms, shownText, typeCode, watchSends, WINDOW} from './proof-fixtures.js';

const MINUTE_MS = 60_000;

let server: FakeServer;

beforeAll(() => {
    vi.useFakeTimers();
    document.documentElement.lang = 'en';
    installUiBehaviours();
    installPasskeys();
    watchSends();
});

afterAll(() => {
    vi.useRealTimers();
});

beforeEach(() => {
    server = proofServer(email());
    document.body.innerHTML = FORM + WINDOW;
});

afterEach(async () => {
    proofWindow().close();
    await vi.advanceTimersByTimeAsync(MINUTE_MS);
});

const again = (): HTMLElement => find('#mail button');
const field = (): HTMLInputElement => find<HTMLInputElement>('#email [name="code"]');

describe('a code by email', () => {
    it('is sent when the window opens, and its seconds count', async () => {
        const mail = held();
        server.on('POST /proof/code', mail.reply);

        await openBy('#save button');

        expect([shownText(), shownForms()]).toEqual([`Sending to ${ADDRESS}`, ['email', 'mail']]);
        expect(document.activeElement).toBe(field());
        expect(find('#email button').getAttribute('aria-disabled')).toBe('true');
        // Nobody pressed it.
        await vi.advanceTimersByTimeAsync(1000);
        expect(again().hasAttribute('data-busy-by')).toBe(false);

        await mail.give(json({resend_in: 60}));

        expect(shownText()).toBe(`Sent to ${ADDRESS}`);
        expect(again().textContent).toBe('Send again in 1 minute');
        expect(find('#email button').hasAttribute('aria-disabled')).toBe(false);
        expect(server.to('POST /proof/code')).toHaveLength(1);

        await vi.advanceTimersByTimeAsync(MINUTE_MS);
        expect([again().textContent, again().hasAttribute('aria-disabled')]).toEqual(['Send again', false]);
    });

    it('counts on when one is out', async () => {
        server = proofServer(email({is_sent: true, resend_in: 40}));

        await openBy('#save button');

        expect(server.to('POST /proof/code')).toEqual([]);
        expect(shownText()).toBe(`Sent to ${ADDRESS}`);
        expect(again().textContent).toBe('Send again in 40 seconds');
    });

    it('is not sent twice when the window is closed and opened meanwhile', async () => {
        const mail = held();
        server.on('POST /proof/code', mail.reply);
        await openBy('#save button');
        proofWindow().close();

        await openBy('#save button');
        expect(proofWindow().open).toBe(false);

        server.on('GET /proof', () => json({is_given: false, ...email({is_sent: true, resend_in: 60})}));
        await mail.give(json({resend_in: 60}));

        expect(proofWindow().open).toBe(true);
        expect(server.to('POST /proof/code')).toHaveLength(1);
        expect(shownText()).toBe(`Sent to ${ADDRESS}`);
    });

    it.each([
        ['a mail', () => json({resend_in: 60})],
        ['a refusal', () => json({message: 'Too many codes today.'}, 429)],
    ])('says nothing of %s that comes after closing', async (_what, reply) => {
        const mail = held();
        server.on('POST /proof/code', mail.reply);
        await openBy('#save button');
        proofWindow().close();

        await mail.give(reply());

        expect([problemIn('mail'), again().hasAttribute('data-held-by')]).toEqual(['', false]);
    });

    it('can be asked for again at once where an earlier one ended', async () => {
        await openBy('#save button');
        expect(again().dataset.heldBy).toBe('cooldown');
        proofWindow().close();
        server.on('POST /proof/code', offline);

        await openBy('#save button');

        expect(problemIn('mail')).toBe('Unanswered');
        expect(again().hasAttribute('aria-disabled')).toBe(false);
    });

    it.each([
        ['in the server\'s words', () => json({message: 'Too many codes today.'}, 429), 'Too many codes today.'],
        ['when no answer came', offline, 'Unanswered'],
    ])('says why none was sent, %s', async (_what, reply, words) => {
        server.on('POST /proof/code', reply);

        await openBy('#save button');

        expect([problemIn('mail'), shownText()]).toEqual([words, '']);
        expect(shownForms()).toEqual(['email', 'mail']);
    });

    it('is not asked for where the address takes no mail', async () => {
        server = proofServer(email({is_reachable: false}));

        await openBy('#save button');

        expect(server.routes()).toEqual(['GET /proof']);
        expect([proofWindow().dataset.proofStep, shownText(), shownForms()]).toEqual(['unreachable', `No mail reaches ${ADDRESS}`, []]);
        expect(document.activeElement).toBe(proofWindow());
    });

    it('moves the focus to the field when it is sent again, and ends the code typed so far', async () => {
        server = proofServer(email({is_sent: true}));
        await openBy('#save button');
        field().value = '123';
        again().focus();
        const mail = held();
        server.on('POST /proof/code', mail.reply);

        await press('#mail button');
        expect([document.activeElement, field().value, shownText()]).toEqual([again(), '', `Sending to ${ADDRESS}`]);
        await vi.advanceTimersByTimeAsync(1000);
        expect(again().dataset.busyBy).toBe('proof');

        await mail.give(json({resend_in: 60}));
        expect(document.activeElement).toBe(field());
        expect(again().dataset.heldBy).toBe('cooldown');
    });

    it('leaves the focus where it is otherwise', async () => {
        const mail = held();
        server.on('POST /proof/code', mail.reply);
        await openBy('#save button');
        find('#cross').focus();

        await mail.give(json({resend_in: 60}));

        expect(document.activeElement).toBe(find('#cross'));
    });

    it('takes the code', async () => {
        await openBy('#save button');

        await typeCode('email', '123456');

        expect(server.to('POST /proof')[0]!.body).toMatchObject({method: 'email', code: '123456'});
        expect(proofWindow().open).toBe(false);
    });
});
