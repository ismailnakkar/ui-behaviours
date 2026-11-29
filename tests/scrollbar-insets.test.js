import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

/** The callback and the targets of the one ResizeObserver the behaviour makes: a case resizes a section by hand. */
let observed;

class FakeResizeObserver {
    constructor(callback) {
        observed = {callback, targets: []};
    }

    observe(target) {
        observed.targets.push(target);
    }
}

function resize(selector, blockSize) {
    const target = document.querySelector(selector);

    observed.callback([{target, borderBoxSize: [{blockSize, inlineSize: 600}]}]);
}

function table({head = 'position: sticky; top: 0', foot = '', box = 'overflow-y: auto'} = {}) {
    return `<div class="box" style="${box}"><table>
        <thead><tr><th style="${head}">Date</th></tr></thead>
        <tbody><tr><td>Nov 1</td></tr></tbody>
        <tfoot><tr><td style="${foot}">Total</td></tr></tfoot>
    </table></div>`;
}

const inset = (edge) => document.querySelector('.box').style.getPropertyValue(`--scrollbar-track-inset-${edge}`);

// Install measures the page as it is, once: each case loads a fresh copy after its markup.
async function install(markup) {
    document.body.innerHTML = markup;
    const {installUiBehaviours} = await import('../src/index.js');

    installUiBehaviours();
}

beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
});

afterEach(() => {
    document.body.innerHTML = '';
});

describe('the scrollbar insets', () => {
    it('start the groove below a sticky head, at its measured height', async () => {
        await install(table());
        resize('thead', 41.5);

        expect(inset('top')).toBe('41.5px');
        expect(inset('bottom')).toBe('');
    });

    it('end it above a sticky foot', async () => {
        await install(table({foot: 'position: sticky; bottom: 0'}));
        resize('tfoot', 42);

        expect(inset('bottom')).toBe('42px');
    });

    it('follow the head as it resizes', async () => {
        await install(table());
        resize('thead', 40);
        resize('thead', 64);

        expect(inset('top')).toBe('64px');
    });

    it('read a head that sticks as a whole, not by its cells', async () => {
        await install(table({head: ''}).replace('<thead>', '<thead style="position: sticky; top: 0">'));

        expect(observed.targets.map((target) => target.localName)).toEqual(['thead']);
    });

    it('leave a head and foot alone that do not stick', async () => {
        await install(table({head: ''}));

        expect(observed.targets).toEqual([]);
    });

    // A frozen first column sticks by its left edge: neither the head nor the foot is pinned.
    it('leave a table alone whose first column sticks', async () => {
        await install(table({head: 'position: sticky; left: 0', foot: 'position: sticky; left: 0'}));

        expect(observed.targets).toEqual([]);
    });

    // A rounded card clips it: the head sticks to the card, which has no bar, not to the box around it.
    it('leave a table alone that a clipping box holds inside a scrolling one', async () => {
        await install(`<div style="overflow-y: auto">${table({box: 'overflow-y: hidden'})}</div>`);

        expect(observed.targets).toEqual([]);
    });

    // The page scrolls it: there is no box whose bar runs beside the head.
    it('leave a sticky table alone that no box scrolls', async () => {
        await install(table({box: ''}));

        expect(observed.targets).toEqual([]);
    });

    it('set the nearest scrolling box, the one the head sticks to', async () => {
        await install(`<div style="overflow-y: scroll">${table()}</div>`);
        resize('thead', 40);

        expect(inset('top')).toBe('40px');
    });
});
