/** Laravel's layout tag for the session's CSRF token: <meta name="csrf-token" content="{{ csrf_token() }}">. */
const CSRF_TOKEN = 'meta[name="csrf-token"]';

/**
 * POSTs body to url with fetch() as a Laravel AJAX request: X-Requested-With, Accept: application/json and, when the
 * page has them, its meta csrf-token as X-CSRF-TOKEN and its <html lang> as Accept-Language. Rejects only when the
 * request fails; a refusal resolves with its status.
 */
export function post(url: string, body: FormData | URLSearchParams): Promise<Response> {
    // X-Requested-With makes it $request->ajax(); Accept has Laravel answer a refusal (422, 419) as JSON, not a
    // redirect; the page's language serves a route with none in its URL, where the browser's own would win.
    const headers: Record<string, string> = {'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json'};
    const token = document.querySelector<HTMLMetaElement>(CSRF_TOKEN)?.content;
    const language = document.documentElement.lang;

    if (token) {
        headers['X-CSRF-TOKEN'] = token;
    }

    if (language) {
        headers['Accept-Language'] = language;
    }

    return fetch(url, {method: 'POST', headers, body});
}
