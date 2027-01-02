import {expect, it} from 'vitest';
import {find} from './passkey-fixtures.js';

it('shows what fits a browser without passkeys', async () => {
    document.body.innerHTML = '<p id="with" data-if-passkeys="supported" hidden></p><p id="without" data-if-passkeys="unsupported" hidden></p>';
    const {installPasskeys} = await import('../src/passkeys.js');

    installPasskeys();

    expect(find('#with').hidden).toBe(true);
    expect(find('#without').hidden).toBe(false);
});
