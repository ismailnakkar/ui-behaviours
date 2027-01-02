import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';

const SOURCES = [
    'passkeys', 'passkey-form', 'passkey-question', 'problem', 'needs-proof', 'proof-window', 'proof-state',
].map((name) => readFileSync(`src/${name}.ts`, 'utf8')).join('\n');

const readme = readFileSync('README.md', 'utf8');
const section = readme.slice(readme.indexOf('## Passkeys and confirming\n'), readme.indexOf('\n## API\n'));
const markup = section.slice(section.indexOf('<x-ui-behaviours::dialog id="proof"'), section.indexOf('</x-ui-behaviours::dialog>'));

const kebab = (name: string): string => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

const allOf = (text: string, pattern: RegExp): string[] => [...text.matchAll(pattern)].map(([, name]) => name!);

describe('the README', () => {
    it('names every attribute the source reads', () => {
        const attributes = new Set([
            ...allOf(SOURCES, /\b(data-[a-z]+(?:-[a-z]+)*)/g),
            ...allOf(SOURCES, /dataset\.([a-zA-Z]+)/g).map((name) => `data-${kebab(name)}`),
            ...['refused', 'unanswered', 'exists', 'cancelled'].map((kind) => `data-${kind}-text`),
        ]);

        expect(attributes).toContain('data-passkey-remember');
        expect(attributes).toContain('data-proof-step');
        expect([...attributes].filter((attribute) => !section.includes(attribute))).toEqual([]);
    });

    it('has every step in its window', () => {
        const steps = allOf(markup, /data-proof-when="([^"]+)"/g).flatMap((names) => names.split(' '));

        expect(new Set(steps)).toEqual(new Set([
            'passkey', 'app', 'recovery_code', 'email', 'unreachable', 'unsupported', 'sending', 'sent',
        ]));
    });

    it('has a whole form for every typed code in its window', () => {
        const forms = [...markup.matchAll(/<form[^>]*data-proof-code data-proof-when="(\w+)"[\s\S]*?<\/form>/g)];

        expect(forms.map(([, way]) => way)).toEqual(['app', 'recovery_code', 'email']);

        for (const [form, way] of forms) {
            const field = form.match(/<input id="([^"]+)" name="code"[^>]*>/)!;

            expect(form).toContain(`name="method" value="${way}"`);
            expect(form).toContain(`<label for="${field[1]}">`);
            expect(form).toContain(`<p id="${field[0].match(/aria-describedby="([^"]+)"/)![1]}" role="alert" data-problem`);
            // A recovery code of laravel-accounts has 21 characters, and a code may be pasted with what stood around it.
            expect(Number(field[0].match(/maxlength="(\d+)"/)![1])).toBe(64);
        }
    });

    it('shows a form for every use of a passkey', () => {
        const uses = new Set(allOf(section, /<form[^>]*?data-passkey="([^"]+)"/g));

        expect(uses).toEqual(new Set(['add', 'sign-in', 'confirm']));
    });

    it('shows a state as the server gives one', () => {
        const {methods, email} = JSON.parse(section.match(/```json\n([\s\S]*?)```/)![1]!);

        expect(email !== null).toBe(methods.includes('email'));
    });

    it('offers every way but email in its window', () => {
        expect(allOf(markup, /data-proof-use="([^"]+)"/g)).toEqual(['passkey', 'app', 'recovery_code']);
    });
});
