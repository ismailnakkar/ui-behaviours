import {autoselect, autoselectOnFocus, keepAutoselection, noteFocusedOnLeave} from './autoselect.js';
import {checkAll} from './check-all.js';
import {clearOnPick} from './clear-on.js';
import {confirmSubmit} from './confirm.js';
import {copyOnClick} from './copy.js';
import {installCountdowns} from './countdown.js';
import {closeModal, closeOnBackdrop, openOnLoad, pressBackdrop, showModal} from './dialogs.js';
import {dismissBanner} from './dismiss.js';
import {closeDropdownsOnEscape, closeDropdownsOutside} from './dropdown.js';
import {focusInvalidOnLoad, focusSummaryTarget} from './focus-invalid.js';
import {once} from './helpers.js';
import {installOpeningPress} from './opening-press.js';
import {installScrollbarInsets} from './scrollbar.js';
import {installSendHold} from './send.js';
import {showOnChange} from './show-if.js';
import {installSteps} from './steps.js';
import {submitOnChange} from './submit-on-change.js';
import {installToasts} from './toast.js';

export {startCountdown} from './countdown.js';
export {post} from './post.js';
export {showToast} from './toast.js';
export {toast} from './toast-template.js';
export type {ToastTone} from './toast-template.js';

/**
 * Listens on the document for every behaviour, installs the send hold (which boots the page's holds: the guard and the
 * declared waits), counts down each `cooldown` button's data-countdown-seconds in its data-countdown-words (`:time` for
 * the time left in words) and opens it at zero, opens the data-open-on-load dialogs, shows each data-steps stepper at
 * the step it opens at, focuses the page's data-error-summary under a data-focus-invalid while no modal is open, else
 * focuses and centres the first `aria-invalid="true"` field under it outside any dialog, not hidden and taking the focus
 * (a refused radio group's checked, else first enabled, radio takes it), else focuses the page's
 * data-focus-invalid-fallback message, moves the focus to the control a summary's link names, and keeps each scrolling
 * table's scrollbar insets, measured from its sticky head and foot, and shows the page's toasts: each message said,
 * a success or an info hidden after 6 seconds on screen, the region moved into each modal dialog while it is the
 * topmost open one. Later calls do nothing.
 */
export const installUiBehaviours: () => void = once(() => {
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
    document.addEventListener('click', focusSummaryTarget);
    document.addEventListener('click', closeDropdownsOutside);
    document.addEventListener('keydown', closeDropdownsOnEscape);

    // First: a stepper dialog opened on load shows its step before showModal() moves focus in.
    installSteps();
    openOnLoad();
    // After the dialogs open: a modal keeps the focus its own autofocus gave.
    focusInvalidOnLoad();
    installScrollbarInsets();
    installToasts();
});
