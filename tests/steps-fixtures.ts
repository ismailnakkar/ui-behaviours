/**
 * The two-factor enrolment dialog: scan the code, the mailed code, the app's code. `dialog` lands on the dialog,
 * `email` and `code` on the two fields.
 */
export function enrolment({dialog = '', email = '', code = ''} = {}): string {
    return `
        <dialog id="two-factor-dialog" data-steps ${dialog}>
            <i data-step-mark data-step-state="current"></i><i data-step-mark></i><i data-step-mark></i>
            <p aria-live="polite" data-step-progress="Step :step of :steps"></p>
            <form id="two-factor-enable" method="POST" action="/user/two-factor-authentication">
                <input type="hidden" name="_token" value="csrf">
                <section data-step="scan"><h3>Scan the QR code</h3></section>
                <section data-step="email" hidden>
                    <h3>Confirm your email</h3>
                    <input id="email_code" name="email_code" required ${email}>
                </section>
                <section data-step="app" hidden>
                    <h3>Enter the code from your app</h3>
                    <input id="code" name="code" required ${code}>
                </section>
            </form>
            <footer>
                <button type="button" data-step-back hidden>Back</button>
                <button type="button" data-close-modal>Cancel</button>
                <button type="button" data-step-next>Next</button>
                <button type="button" data-step-submit hidden>Turn on</button>
            </footer>
        </dialog>`;
}

/** The element the markup holds for the selector, typed by its tag or by the caller. */
export function $<K extends keyof HTMLElementTagNameMap>(selector: K): HTMLElementTagNameMap[K];
export function $<E extends Element = HTMLElement>(selector: string): E;
export function $(selector: string): Element {
    return document.querySelector(selector)!;
}

/** The steps showing, by name. */
export const shown = (): (string | undefined)[] => [...document.querySelectorAll<HTMLElement>('[data-step]')].filter((step) => !step.hidden).map((step) => step.dataset.step);

export const marks = (): (string | null)[] => [...document.querySelectorAll('[data-step-mark]')].map((mark) => mark.getAttribute('data-step-state'));

export const progress = (): string | null => $('[data-step-progress]').textContent;

export const buttons = (): (string | null)[] => [...document.querySelectorAll<HTMLButtonElement>('footer > button')].filter((button) => !button.hidden).map((button) => button.textContent);
