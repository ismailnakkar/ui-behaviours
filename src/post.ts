import {laravelHeaders, tokenHeader} from './laravel-request.js';

/**
 * POSTs body to url with fetch() as a Laravel AJAX request: X-Requested-With, Accept: application/json and, when the
 * page has them, its meta csrf-token as X-CSRF-TOKEN and its <html lang> as Accept-Language. Rejects only when the
 * request fails; a refusal resolves with its status.
 */
export function post(url: string, body: FormData | URLSearchParams): Promise<Response> {
    return fetch(url, {method: 'POST', headers: {...laravelHeaders(), ...tokenHeader()}, body});
}
