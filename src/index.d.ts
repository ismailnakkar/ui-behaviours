/**
 * Listens on the document for every behaviour, installs the send hold (which boots the page's holds: the guard and the
 * declared waits), counts down each `cooldown` button's data-countdown-seconds in its data-countdown-words (`:time` for
 * the time left in words) and opens it at zero, opens the data-open-on-load dialogs, shows each data-steps stepper at
 * the step it opens at, focuses and centres the first `aria-invalid="true"` field under a data-focus-invalid outside
 * any dialog, not hidden and taking the focus (a refused radio group's checked, else first enabled, radio takes it)
 * while no modal is open, and keeps each scrolling table's scrollbar insets, measured from its sticky head and foot.
 * Later calls do nothing.
 */
export function installUiBehaviours(): void;

/**
 * Counts `seconds` down on the button, as a printed countdown does: holds it plain for `cooldown`, claimed so the 5 s
 * let-go of unclaimed waits leaves it, with its data-countdown-words in place of its label (`:time` for the time left
 * in words, in its data-countdown-locale, else its closest `lang`, else the browser's language), and lets `cooldown`
 * go at zero, where it fires `ui-behaviours:countdown-end` on the button, bubbling. Seconds of 0 or less, or not a
 * number, end it at once. A second start replaces the first; `release(button, 'cooldown')` stops it without the event.
 * Needs no installUiBehaviours().
 */
export function startCountdown(button: HTMLButtonElement | HTMLInputElement, seconds: number): void;

/**
 * POSTs body to url with fetch() as a Laravel AJAX request: X-Requested-With, Accept: application/json and, when the
 * page has them, its meta csrf-token as X-CSRF-TOKEN and its <html lang> as Accept-Language. Rejects only when the
 * request fails; a refusal resolves with its status.
 */
export function post(url: string, body: FormData | URLSearchParams): Promise<Response>;
