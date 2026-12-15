import {installCountdowns} from './countdown.js';
import {closestTo, isCheckbox, isRadio, moveFocusTo, once} from './helpers.js';
import {installOpeningPress, openByPress} from './opening-press.js';
import {notePress} from './held.js';
import {installScrollbarInsets} from './scrollbar.js';
import {installSendHold} from './send.js';
import {installSteps} from './steps.js';

export {startCountdown} from './countdown.js';

const COPY_FLASH_MS = 1500;

const COPIED = 'data-copied';
const COPY_FAILED = 'data-copy-failed';

/** closedby's light-dismiss value, polyfilled where the browser lacks it. */
const CLOSED_BY_ANY = 'any';

/** Between a field's name and its value in data-show-if: "method=paypal". */
const SHOW_IF_SEPARATOR = '=';

const DISMISS_FADE_MS = 150;

const OPEN_DROPDOWNS = 'details[data-dropdown][open]';

/** A refused field where the page opted in, on <body> or one form. */
const OPTED_IN_INVALID_FIELDS = '[data-focus-invalid] [aria-invalid="true"]';

/** A set of radios refused as one: its checked radio, else its first enabled one, takes the focus for it. */
const RADIO_GROUP = '[role="radiogroup"], fieldset';

const ENABLED_RADIOS = 'input[type="radio"]:not(:disabled)';

/** A refused field scrolls to the middle of the screen: its label above and its error line below show. */
const SCROLLED_TO_MIDDLE = {block: 'center'};

const OPEN_MODAL = 'dialog:modal';

/**
 * checkVisibility()'s checks for a field a person can see and focus: visibility: hidden takes no focus, opacity: 0
 * shows nothing.
 */
const SEEN = {visibilityProperty: true, opacityProperty: true};

/** The computed visibility values that hide an element. */
const HIDING_VISIBILITIES = new Set(['hidden', 'collapse']);

/** Laravel's layout tag for the session's CSRF token: <meta name="csrf-token" content="{{ csrf_token() }}">. */
const CSRF_TOKEN = 'meta[name="csrf-token"]';

const copyTimers = new WeakMap();

/** The dialog a press landed on outside its box: a selection dragged out of the body must not close it. */
let pressedBackdrop = null;

/** The element focused as the window lost focus: the window's return gives it focus again, its caret where it was. */
let focusedOnLeave = null;

export const installUiBehaviours = once(() => {
    installOpeningPress();
    document.addEventListener('submit', confirmSubmit);
    // After the confirm: a refused submit was never sent. It boots the page's holds too: the guard, the declared waits.
    installSendHold();
    // Right after the declared waits are taken up: it claims its cooldowns before the let-go of unclaimed ones.
    installCountdowns();
    document.addEventListener('change', checkAll);
    document.addEventListener('change', showOnChange);
    document.addEventListener('change', clearOnPick);
    // Last: the form goes as the other behaviours leave it.
    document.addEventListener('change', submitOnChange);
    window.addEventListener('blur', noteFocusedOnLeave);
    document.addEventListener('focusin', autoselectOnFocus);
    document.addEventListener('mouseup', keepAutoselection);
    document.addEventListener('click', autoselect);
    document.addEventListener('click', copyOnClick);
    document.addEventListener('click', showModal);
    document.addEventListener('click', closeModal);
    document.addEventListener('pointerdown', pressBackdrop);
    document.addEventListener('click', closeOnBackdrop);
    document.addEventListener('click', dismissBanner);
    document.addEventListener('click', closeDropdownsOutside);
    document.addEventListener('keydown', closeDropdownsOnEscape);

    // First: a stepper dialog opened on load shows its step before showModal() moves focus in.
    installSteps();
    openOnLoad();
    // After the dialogs open: a modal keeps the focus its own autofocus gave.
    focusInvalidOnLoad();
    installScrollbarInsets();
});

/**
 * X-Requested-With makes it $request->ajax(); Accept has Laravel answer a refusal (422, 419) as JSON, not a redirect;
 * the page's language serves a route with none in its URL, where the browser's own would win.
 */
export function post(url, body) {
    const headers = {'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json'};
    const token = document.querySelector(CSRF_TOKEN)?.content;
    const language = document.documentElement.lang;

    if (token) {
        headers['X-CSRF-TOKEN'] = token;
    }

    if (language) {
        headers['Accept-Language'] = language;
    }

    return fetch(url, {method: 'POST', headers, body});
}

function isField(element) {
    return element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement;
}

/** A link clicked to open elsewhere: a new tab, a new window, a download. */
function followsLink(opener, event) {
    return opener instanceof HTMLAnchorElement
        && (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);
}

function confirmSubmit(event) {
    if (event.defaultPrevented || !(event.target instanceof HTMLFormElement)) {
        return;
    }

    const message = event.submitter?.dataset.confirm ?? event.target.dataset.confirm;

    if (!message) {
        return;
    }

    if (!confirm(message)) {
        event.preventDefault();
    } else if (event.submitter) {
        // The dialog blocked the page while the visitor read it: the OK is the press its send's second counts from.
        notePress(event.submitter);
    }
}

// requestSubmit(), not submit(): the browser checks the fields, and data-confirm and the send's hold apply (with no
// submitter, the form's first submit button shows the ring and the waiting words, a second later).
function submitOnChange({target}) {
    if (target instanceof Element && target.hasAttribute('data-submit-on-change')) {
        target.form?.requestSubmit();
    }
}

function checkboxesNamed(name) {
    return [...document.getElementsByName(name)].filter((box) => isCheckbox(box) && !box.disabled);
}

function checkAll({target}) {
    if (!isCheckbox(target)) {
        return;
    }

    const group = target.dataset.checkAll;

    if (group !== undefined) {
        for (const box of checkboxesNamed(group)) {
            box.checked = target.checked;
        }

        return;
    }

    for (const header of document.querySelectorAll('input[data-check-all]')) {
        if (header.dataset.checkAll === target.name) {
            const rows = checkboxesNamed(target.name);
            const checked = rows.filter((box) => box.checked).length;

            header.checked = rows.length > 0 && checked === rows.length;
            header.indeterminate = checked > 0 && checked < rows.length;
        }
    }
}

/**
 * A radio picked, a box ticked or a select changed shows its form's data-show-if="name=value" elements while it holds
 * that value and hides them once it does not.
 */
function showOnChange({target}) {
    if (!isRadio(target) && !isCheckbox(target) && !(target instanceof HTMLSelectElement)) {
        return;
    }

    for (const element of (target.form ?? document).querySelectorAll('[data-show-if]')) {
        const condition = showIfOf(element);

        if (condition?.name === target.name && speaksFor(target, condition.value)) {
            element.hidden = !holds(target, condition.value);
        }
    }
}

/** A box speaks for its own value alone, as other boxes of its name keep theirs; a radio or select for every value. */
function speaksFor(field, value) {
    return !isCheckbox(field) || field.value === value;
}

// options, not selectedOptions: happy-dom's list goes stale after its first read, so app tests would see an old pick.
function holds(field, value) {
    return field instanceof HTMLSelectElement
        ? [...field.options].some((option) => option.selected && option.value === value)
        : field.checked && field.value === value;
}

/** A radio picked empties its form's fields marked data-clear-on="name", which belong to the value picked before. */
function clearOnPick({target}) {
    if (!isRadio(target)) {
        return;
    }

    for (const field of (target.form ?? document).querySelectorAll('[data-clear-on]')) {
        if (field.dataset.clearOn === target.name) {
            field.value = '';
        }
    }
}

function showIfOf(element) {
    const condition = element.dataset.showIf;
    const at = condition.indexOf(SHOW_IF_SEPARATOR);

    return at > 0 ? {name: condition.slice(0, at), value: condition.slice(at + 1)} : null;
}

function isAutoselect(element) {
    return isField(element) && element.matches('[data-autoselect]');
}

function noteFocusedOnLeave() {
    focusedOnLeave = document.activeElement;
}

// Script focus (showModal()'s autofocus too) only places a caret. A window coming back to a field leaves its text as it
// was, so typing goes on where it stopped.
function autoselectOnFocus(event) {
    const returning = event.target === focusedOnLeave;

    focusedOnLeave = null;

    if (!returning) {
        autoselect(event);
    }
}

// On click too: a focused field's press fires no focusin.
function autoselect({target}) {
    if (isAutoselect(target)) {
        target.select();
    }
}

// WebKit collapses a selection the press landed in to a caret on release, after the click, unless mouseup is cancelled.
function keepAutoselection(event) {
    if (isAutoselect(event.target)) {
        event.preventDefault();
    }
}

// innerText, not textContent: one line per block as laid out, so a list of recovery codes copies one a line.
function copiedTextOf(source) {
    if (source.dataset.copyValue !== undefined) {
        return source.dataset.copyValue;
    }

    if (isField(source)) {
        return source.value;
    }

    return (source.innerText ?? source.textContent).trim();
}

async function copyOnClick(event) {
    const button = closestTo(event, '[data-copy]');
    const source = button ? document.getElementById(button.dataset.copy) : null;

    if (!source || event.defaultPrevented) {
        return;
    }

    const status = button.dataset.copyStatus ? document.getElementById(button.dataset.copyStatus) : null;

    // Emptied first, so the same words said again are read out again.
    status?.replaceChildren();

    const copied = await copyText(copiedTextOf(source));

    flashCopyResult(button, copied, status);

    if (!copied) {
        selectForManualCopy(source);
    }
}

async function copyText(text) {
    try {
        await navigator.clipboard.writeText(text);

        return true;
    } catch {
        // Absent on plain http, rejects when refused.
        return false;
    }
}

function flashCopyResult(button, copied, status) {
    const said = status ? sayCopyResult(status, copied) : null;

    clearTimeout(copyTimers.get(button));
    button.toggleAttribute(COPIED, copied);
    button.toggleAttribute(COPY_FAILED, !copied);
    copyTimers.set(button, setTimeout(() => {
        button.removeAttribute(COPIED);
        button.removeAttribute(COPY_FAILED);

        // Its own words only: the page may have said something else there since.
        if (status?.textContent === said) {
            status.textContent = '';
        }
    }, COPY_FLASH_MS));
}

/** Writes the live region's words for the result, its data-copied-text or data-copy-failed-text, and returns them. */
function sayCopyResult(status, copied) {
    status.textContent = (copied ? status.dataset.copiedText : status.dataset.copyFailedText) ?? '';

    return status.textContent;
}

// select() alone may leave the field unfocused; focused, Ctrl/Cmd+C copies it by hand.
function selectForManualCopy(source) {
    if (isField(source)) {
        source.focus();
        source.select();
    } else {
        getSelection()?.selectAllChildren(source);
    }
}

// A link's href stays the fallback: a modified click, or a page without the dialog, follows it.
function showModal(event) {
    const opener = closestTo(event, '[data-show-modal]');
    const dialog = opener ? document.getElementById(opener.dataset.showModal) : null;

    if (!(dialog instanceof HTMLDialogElement) || event.defaultPrevented || followsLink(opener, event)) {
        return;
    }

    event.preventDefault();

    if (!dialog.open) {
        openByPress(dialog);
    }
}

// preventDefault(): a submit button closes without sending its form.
function closeModal(event) {
    const dialog = closestTo(event, '[data-close-modal]')?.closest('dialog');

    if (dialog && !event.defaultPrevented) {
        event.preventDefault();
        dialog.close();
    }
}

function openOnLoad() {
    for (const dialog of document.querySelectorAll('dialog[data-open-on-load]')) {
        if (!dialog.open) {
            dialog.showModal();
        }
    }
}

// A refused field inside a dialog is its autofocus's to focus. A hidden one (a textarea an editor replaced, a file
// input a button stands for) is skipped for the next one seen, as is one that takes no focus (a disabled field, a radio
// group with no enabled radio). preventScroll, then centred: the browser scrolls only as far as the caret, so a field
// at the bottom of the screen would keep its error line below the fold.
function focusInvalidOnLoad() {
    if (document.querySelector(OPEN_MODAL)) {
        return;
    }

    for (const refused of document.querySelectorAll(OPTED_IN_INVALID_FIELDS)) {
        const field = !refused.closest('dialog') && isSeen(refused) ? fieldOf(refused) : null;

        if (field && takesFocus(field)) {
            refused.scrollIntoView(SCROLLED_TO_MIDDLE);

            return;
        }
    }
}

/** The control that takes the focus for a refused element: a radio group's checked radio, else its first enabled one. */
function fieldOf(refused) {
    if (!refused.matches(RADIO_GROUP)) {
        return refused;
    }

    const radios = [...refused.querySelectorAll(ENABLED_RADIOS)];

    return radios.find((radio) => radio.checked) ?? radios[0] ?? null;
}

// focus() refuses quietly (a disabled field, a radio hidden inside a group seen): only the focus it moved counts.
function takesFocus(field) {
    field.focus({preventScroll: true});

    return document.activeElement === field;
}

// Without checkVisibility() (Safari before 17.4), a field is seen when it has a box and its visibility shows it.
function isSeen(field) {
    if ('checkVisibility' in Element.prototype) {
        return field.checkVisibility(SEEN);
    }

    return field.getClientRects().length > 0 && !HIDING_VISIBILITIES.has(getComputedStyle(field).visibility);
}

function lightDismissIsNative() {
    return 'closedBy' in HTMLDialogElement.prototype;
}

// A backdrop click lands on the dialog element itself, outside its box.
function backdropDialogOf({target, clientX, clientY}) {
    if (!(target instanceof HTMLDialogElement) || !target.open || target.getAttribute('closedby') !== CLOSED_BY_ANY) {
        return null;
    }

    const box = target.getBoundingClientRect();
    const inside = clientX >= box.left && clientX <= box.right && clientY >= box.top && clientY <= box.bottom;

    return inside ? null : target;
}

function pressBackdrop(event) {
    pressedBackdrop = lightDismissIsNative() ? null : backdropDialogOf(event);
}

function closeOnBackdrop(event) {
    const dialog = pressedBackdrop;

    pressedBackdrop = null;

    if (dialog && backdropDialogOf(event) === dialog) {
        dialog.close();
    }
}

// Focus is moved out first: focus inside a hidden element falls to <body> and loses the keyboard user's place.
function dismissBanner(event) {
    const banner = closestTo(event, '[data-dismiss]')?.parentElement;

    if (!banner || event.defaultPrevented) {
        return;
    }

    if (banner.contains(document.activeElement)) {
        moveFocusTo(document.querySelector('main'), {preventScroll: true});
    }

    fadeOut(banner);
}

// Hidden, not removed, so a page may show the banner again; inert while it fades, at once under reduced motion or
// without the Web Animations API. A cancelled fade leaves it shown: that is how a page shows it again mid-fade.
function fadeOut(banner) {
    const release = () => {
        banner.inert = false;
    };
    const hide = () => {
        banner.hidden = true;
        release();
    };

    if (typeof banner.animate !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        hide();

        return;
    }

    banner.inert = true;
    banner.animate({opacity: [1, 0]}, {duration: DISMISS_FADE_MS, easing: 'ease-in'}).finished.then(hide, release);
}

// A <details> has no light dismiss of its own, unlike a popover.
function closeDropdownsOutside({target}) {
    for (const dropdown of document.querySelectorAll(OPEN_DROPDOWNS)) {
        if (!(target instanceof Node && dropdown.contains(target))) {
            dropdown.open = false;
        }
    }
}

function closeDropdownsOnEscape({key}) {
    if (key !== 'Escape') {
        return;
    }

    for (const dropdown of document.querySelectorAll(OPEN_DROPDOWNS)) {
        dropdown.open = false;
        dropdown.querySelector(':scope > summary')?.focus();
    }
}
