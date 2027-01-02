import {expect, it} from 'vitest';
import {FakePasskeys, find} from './passkey-fixtures.js';

// Its own file: the page is read as the package is installed, once per page, so the markup and the browser come first.
it('shows what fits a browser with passkeys', async () => {
    const passkeys = new FakePasskeys();
    document.body.innerHTML = '<p id="with" data-if-passkeys="supported" hidden></p><p id="without" data-if-passkeys="unsupported" hidden></p>'
        + '<svg id="icon-with" data-if-passkeys="supported" hidden></svg><svg id="icon-without" data-if-passkeys="unsupported"></svg>';
    const {installPasskeys} = await import('../src/passkeys.js');

    expect(find('#with').hidden).toBe(true);
    installPasskeys();

    expect(find('#with').hidden).toBe(false);
    expect(find('#without').hidden).toBe(true);
    expect(find<SVGElement>('#icon-with').hasAttribute('hidden')).toBe(false);
    expect(find<SVGElement>('#icon-without').hasAttribute('hidden')).toBe(true);
    expect(passkeys.asked).toEqual([]);
});
