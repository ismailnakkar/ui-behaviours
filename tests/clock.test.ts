// @vitest-environment node
// Node's own Event, whose timeStamp does not read the global performance: happy-dom's does, so a page without it
// cannot make one there.
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {eventTime, now} from '../src/clock.js';

beforeEach(() => {
    vi.useFakeTimers();
});

// Globals first: the fake timers put back the performance object they faked.
afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

describe('the clock', () => {
    it('reads the monotonic performance.now()', () => {
        vi.spyOn(performance, 'now').mockReturnValue(1234.5);

        expect(now()).toBe(1234.5);
    });

    it('reads an event\'s time from its timeStamp', () => {
        const event = new Event('keydown');

        expect(eventTime(event)).toBe(event.timeStamp);
    });
});

// As a slice of hardened Firefox builds leaves the page.
describe.each([
    ['null', null],
    ['without now()', {}],
])('the clock with a performance %s', (_, performance) => {
    beforeEach(() => {
        vi.stubGlobal('performance', performance);
    });

    it('falls back to Date.now()', () => {
        expect(now()).toBe(Date.now());

        vi.advanceTimersByTime(250);
        expect(now()).toBe(Date.now());
    });

    // An event's timeStamp counts from performance's origin, which Date.now() does not share.
    it('reads an event\'s time from Date.now(), the clock the opening of a dialog is read on', () => {
        const event = new Event('keydown');
        vi.advanceTimersByTime(250);

        expect(eventTime(event)).toBe(now());
    });
});
