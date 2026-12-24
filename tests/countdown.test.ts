import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const RESEND = 'data-wait-for="cooldown" data-countdown-words="Send again in :time"';

// The countdown starts as the behaviours are installed, once per page: each case loads a fresh copy after its markup.
async function install(markup: string): Promise<HTMLButtonElement> {
    document.body.innerHTML = `<p role="status" data-hold-status></p><form method="post">${markup}</form>`;
    const {installUiBehaviours} = await import('../src/index.js');

    installUiBehaviours();

    return document.querySelector('button')!;
}

const resend = (seconds: number | string, extra = ''): string => `<button type="submit" disabled ${RESEND} data-countdown-seconds="${seconds}"`
    + ` ${extra}>Send a new code</button>`;

const status = (): string | null => document.querySelector('[data-hold-status]')!.textContent;

beforeEach(() => {
    vi.useFakeTimers();
    vi.resetModules();
    document.documentElement.lang = 'en';
});

// Globals first: the fake timers put back the performance object they faked.
afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    document.body.innerHTML = '';
    document.documentElement.removeAttribute('data-hold-guard');
    document.documentElement.removeAttribute('lang');
});

describe('a countdown', () => {
    it('claims the cooldown and holds the button plain, its words showing the seconds left', async () => {
        const button = await install(resend(3));

        expect(button.dataset.heldBy).toBe('cooldown');
        expect(button.dataset.claimedBy).toBe('cooldown');
        expect(button.dataset.labelBy).toBe('cooldown');
        expect(button.hasAttribute('data-busy-by')).toBe(false);
        expect(button.getAttribute('aria-disabled')).toBe('true');
        expect(button.textContent).toBe('Send again in 3 seconds');
    });

    it('ticks each second and opens with its own label at zero', async () => {
        const button = await install(resend(3));

        vi.advanceTimersByTime(999);
        expect(button.textContent).toBe('Send again in 3 seconds');

        vi.advanceTimersByTime(1);
        expect(button.textContent).toBe('Send again in 2 seconds');

        vi.advanceTimersByTime(1000);
        expect(button.textContent).toBe('Send again in 1 second');
        expect(button.getAttribute('aria-disabled')).toBe('true');

        vi.advanceTimersByTime(1000);
        expect(button.hasAttribute('data-held-by')).toBe(false);
        expect(button.hasAttribute('data-label-by')).toBe(false);
        expect(button.hasAttribute('aria-disabled')).toBe(false);
        expect(button.disabled).toBe(false);
        expect(button.innerHTML).toBe('Send a new code');
    });

    it('outlives the 5 s let-go of unclaimed waits', async () => {
        const button = await install(resend(60));

        vi.advanceTimersByTime(5000);
        expect(button.dataset.heldBy).toBe('cooldown');
        expect(button.textContent).toBe('Send again in 55 seconds');

        vi.advanceTimersByTime(55_000);
        expect(button.hasAttribute('data-held-by')).toBe(false);
        expect(button.textContent).toBe('Send a new code');
    });

    it.each(['0', '-4', 'soon', ''])('opens at once for %j seconds', async (seconds) => {
        const button = await install(resend(seconds));

        expect(button.hasAttribute('data-held-by')).toBe(false);
        expect(button.hasAttribute('aria-disabled')).toBe(false);
        expect(button.textContent).toBe('Send a new code');
    });

    it('counts on from a button printed in its waiting look, then brings its idle label back', async () => {
        const button = await install(`<button type="submit" disabled ${RESEND} data-countdown-seconds="2"`
            + ' data-label-by="cooldown"><template data-idle-label>Send a new code</template>Send again in 2 seconds</button>');

        expect(button.textContent).toBe('Send again in 2 seconds');

        vi.advanceTimersByTime(1000);
        expect(button.textContent).toBe('Send again in 1 second');

        vi.advanceTimersByTime(1000);
        expect(button.innerHTML).toBe('Send a new code');
    });

    // Screen readers hear the words on the button when they reach it, not a number every second.
    it('says nothing in the status region', async () => {
        await install(resend(3));

        vi.advanceTimersByTime(3000);
        expect(status()).toBe('');
    });

    it('keeps the button shut at zero while another waiter still holds it', async () => {
        const button = await install(resend(1).replace('"cooldown"', '"cooldown captcha"'));
        const {claim} = await import('../src/hold.js');
        claim('captcha');

        vi.advanceTimersByTime(1000);
        expect(button.dataset.heldBy).toBe('captcha');
        expect(button.getAttribute('aria-disabled')).toBe('true');
        expect(button.textContent).toBe('Send a new code');
    });

    it('stops once another script lets the cooldown go', async () => {
        const button = await install(resend(3));
        const {release} = await import('../src/hold.js');

        release(button, 'cooldown');
        vi.advanceTimersByTime(1000);

        expect(button.hasAttribute('data-held-by')).toBe(false);
        expect(button.textContent).toBe('Send a new code');
    });

    // A background tab's timers run late: the words follow the clock, not the number of ticks.
    it('shows the seconds left by the clock after a late tick', async () => {
        const button = await install(resend(10));

        vi.advanceTimersByTime(999);
        // The tick due at 1 s runs 4 s late.
        vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 4001);
        vi.advanceTimersByTime(1);

        expect(button.textContent).toBe('Send again in 5 seconds');
    });

    // A slice of hardened Firefox builds has no performance (null): the countdown runs on Date.now() there. It stops
    // short of zero, whose countdown-end event happy-dom cannot make without performance.
    it('counts down without performance', async () => {
        vi.stubGlobal('performance', null);
        document.body.innerHTML = `<button type="submit" ${RESEND}>Send a new code</button>`;
        const button = document.querySelector('button')!;
        const {startCountdown} = await import('../src/index.js');

        startCountdown(button, 3);
        expect(button.textContent).toBe('Send again in 3 seconds');

        vi.advanceTimersByTime(999);
        expect(button.textContent).toBe('Send again in 3 seconds');

        vi.advanceTimersByTime(1001);
        expect(button.textContent).toBe('Send again in 1 second');
        expect(button.dataset.heldBy).toBe('cooldown');
    });

    it('leaves a cooldown without data-countdown-seconds to its own waiter', async () => {
        const button = await install(`<button type="submit" disabled data-wait-for="cooldown">Send a new code</button>`);
        const {claim} = await import('../src/hold.js');

        expect(button.hasAttribute('data-claimed-by')).toBe(false);
        expect(claim('cooldown')).toEqual([button]);
    });
});

describe('the time left in words', () => {
    // French keeps a number with its unit by a no-break space.
    const NBSP = '\u00A0';

    it.each([
        ['en', 'Send again in 2 minutes and 5 seconds', 'Send again in 2 minutes and 4 seconds'],
        ['fr', `Send again in 2 minutes et 5${NBSP}secondes`, `Send again in 2 minutes et 4${NBSP}secondes`],
        // Each extension changes the region's default digits: a tag cut at -u- would print the other ones.
        ['ar-EG-u-nu-latn', 'Send again in دقيقتان و5 ثوان', 'Send again in دقيقتان و4 ثوان'],
        ['ar-u-nu-arab', 'Send again in دقيقتان و٥ ثوان', 'Send again in دقيقتان و٤ ثوان'],
        ['es', 'Send again in 2 minutos y 5 segundos', 'Send again in 2 minutos y 4 segundos'],
    ])('writes :time out in %s, each second', async (locale, first, next) => {
        const button = await install(resend(125, `data-countdown-locale="${locale}"`));

        expect(button.textContent).toBe(first);

        vi.advanceTimersByTime(1000);
        expect(button.textContent).toBe(next);
    });

    // laravel-length-of-time's wait() table, so a tick reads like the first paint.
    it.each([
        [59, '59 seconds'],
        [61, '1 minute and 1 second'],
        [3599, '59 minutes and 59 seconds'],
        [3600, '1 hour'],
        [3661, '1 hour and 2 minutes'],
        [7230, '2 hours and 1 minute'],
        [86_399, '1 day'],
        [86_460, '1 day and 1 hour'],
        [400 * 86_400, '400 days'],
    ])('says %i seconds as a wait: %j', async (seconds, time) => {
        const button = await install(resend(seconds));

        expect(button.textContent).toBe(`Send again in ${time}`);
    });

    it('speaks the page\'s language without data-countdown-locale', async () => {
        document.documentElement.lang = 'fr';
        const button = await install(resend(3));

        expect(button.textContent).toBe(`Send again in 3${NBSP}secondes`);
    });

    it('takes the page\'s language over a locale that is no BCP 47 tag', async () => {
        document.documentElement.lang = 'es';
        const button = await install(resend(1, 'data-countdown-locale="not a tag"'));

        expect(button.textContent).toBe('Send again in 1 segundo');
    });
});

/** The page script's start: its markup in place, a fresh copy loaded, and the countdown started on its button. */
async function start(markup: string, seconds: number, {boot = false} = {}): Promise<HTMLButtonElement> {
    document.body.innerHTML = `<form method="post">${markup}</form>`;
    const {installUiBehaviours, startCountdown} = await import('../src/index.js');

    if (boot) {
        installUiBehaviours();
    }

    const button = document.querySelector('button')!;
    startCountdown(button, seconds);

    return button;
}

/** The buttons countdown-end fires on, in order. */
const ends = (): (EventTarget | null)[] => {
    const seen: (EventTarget | null)[] = [];
    document.addEventListener('ui-behaviours:countdown-end', (event) => seen.push(event.target));

    return seen;
};

describe('a countdown a page script starts', () => {
    const WORDS = 'data-countdown-words="Start again in :time" data-countdown-locale="en"';

    it('counts down on a page that installed nothing, shut natively, and opens at zero', async () => {
        const button = await start(`<button type="submit" ${WORDS}>Download</button>`, 2);

        expect(button.dataset.heldBy).toBe('cooldown');
        expect(button.dataset.claimedBy).toBe('cooldown');
        expect(button.disabled).toBe(true);
        expect(button.hasAttribute('aria-disabled')).toBe(false);
        expect(button.textContent).toBe('Start again in 2 seconds');

        vi.advanceTimersByTime(1000);
        expect(button.textContent).toBe('Start again in 1 second');

        vi.advanceTimersByTime(1000);
        expect(button.hasAttribute('data-held-by')).toBe(false);
        expect(button.disabled).toBe(false);
        expect(button.innerHTML).toBe('Download');
    });

    it('claims a declared cooldown, so the 5 s let-go leaves it shut', async () => {
        const button = await start(`<button type="submit" disabled data-wait-for="cooldown" ${WORDS}>Download</button>`,
            60, {boot: true});

        vi.advanceTimersByTime(5000);
        expect(button.dataset.heldBy).toBe('cooldown');
        expect(button.getAttribute('aria-disabled')).toBe('true');
        expect(button.textContent).toBe('Start again in 55 seconds');
    });

    it('fires countdown-end on the button, bubbling, once it is open', async () => {
        const seen = ends();
        const button = await start(`<button type="submit" ${WORDS}>Download</button>`, 2, {boot: true});
        let openAtEnd: boolean | undefined;
        button.addEventListener('ui-behaviours:countdown-end', () => openAtEnd = !button.hasAttribute('aria-disabled'));

        vi.advanceTimersByTime(1999);
        expect(seen).toEqual([]);

        vi.advanceTimersByTime(1);
        expect(seen).toEqual([button]);
        expect(openAtEnd).toBe(true);
    });

    it('fires countdown-end at once for 0 seconds', async () => {
        const seen = ends();
        const button = await start(`<button type="submit" ${WORDS}>Download</button>`, 0);

        expect(seen).toEqual([button]);
        expect(button.hasAttribute('data-held-by')).toBe(false);
    });

    it('fires no countdown-end once a script let the cooldown go', async () => {
        const seen = ends();
        const button = await start(`<button type="submit" ${WORDS}>Download</button>`, 3);
        const {release} = await import('../src/hold.js');

        release(button, 'cooldown');
        vi.advanceTimersByTime(3000);

        expect(seen).toEqual([]);
        expect(button.disabled).toBe(false);
    });

    it('replaces a countdown already running on the button', async () => {
        const seen = ends();
        const button = await start(`<button type="submit" ${WORDS}>Download</button>`, 10);
        const {startCountdown} = await import('../src/index.js');

        vi.advanceTimersByTime(500);
        startCountdown(button, 2);
        expect(button.textContent).toBe('Start again in 2 seconds');

        vi.advanceTimersByTime(1000);
        expect(button.textContent).toBe('Start again in 1 second');

        vi.advanceTimersByTime(1000);
        expect(button.hasAttribute('data-held-by')).toBe(false);

        vi.advanceTimersByTime(10_000);
        expect(seen).toEqual([button]);
        expect(button.innerHTML).toBe('Download');
    });

    // The old run reaches zero first: it must neither open the button nor end the new count.
    it('replaces a countdown already running on the button with a longer one', async () => {
        const seen = ends();
        const button = await start(`<button type="submit" ${WORDS}>Download</button>`, 2);
        const {startCountdown} = await import('../src/index.js');

        vi.advanceTimersByTime(500);
        startCountdown(button, 10);

        vi.advanceTimersByTime(2000);
        expect(button.dataset.heldBy).toBe('cooldown');
        expect(button.textContent).toBe('Start again in 8 seconds');

        vi.advanceTimersByTime(3000);
        expect(button.dataset.heldBy).toBe('cooldown');
        expect(button.textContent).toBe('Start again in 5 seconds');
        expect(seen).toEqual([]);

        vi.advanceTimersByTime(4999);
        expect(seen).toEqual([]);

        vi.advanceTimersByTime(1);
        expect(seen).toEqual([button]);
        expect(button.hasAttribute('data-held-by')).toBe(false);
    });

    // A declared cooldown taken up after the run ended would be claimed, out of the let-go's reach, and shut for good.
    it.each([1, 0])('leaves a declared button open once a %i s run ended before the boot', async (seconds) => {
        const button = await start(`<button type="submit" disabled data-wait-for="cooldown" ${WORDS}>Download</button>`,
            seconds);
        const {installUiBehaviours} = await import('../src/index.js');

        vi.advanceTimersByTime(seconds * 1000);
        expect(button.disabled).toBe(false);

        installUiBehaviours();
        vi.advanceTimersByTime(5000);

        expect(button.hasAttribute('data-held-by')).toBe(false);
        expect(button.hasAttribute('aria-disabled')).toBe(false);
        expect(button.disabled).toBe(false);
        expect(button.innerHTML).toBe('Download');
    });

    it('fires countdown-end for a printed countdown too', async () => {
        const seen = ends();
        const button = await install(resend(1));

        vi.advanceTimersByTime(1000);
        expect(seen).toEqual([button]);
    });
});
