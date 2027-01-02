# @ismailnakkar/ui-behaviours

Page behaviours from plain HTML attributes: copy to the clipboard and say the result to screen readers, confirm a
submit, send a form once, hold a button until the scripts it waits for are done, count a resend's wait down on its
button, send a form on a change, open, close and light-dismiss a native `<dialog>`, walk a form's steps one at a time,
focus the first refused field on load (else the page's error message), show what a radio, a checkbox or a select
chose, check every row from a header box, select a field's text on a click, dismiss a banner, show a toast that hides
by itself, and close a `<details>` menu on an outside click or Escape.
They listen on the document, so markup added later works too. A `post()` helper sends a page script's request the way
Laravel expects one.

[Passkeys and confirming](#passkeys-and-confirming) has its own entry: a form asks the browser for a passkey, or waits
until the person has confirmed in a window that it is still them.

A date range picker over [Cally](https://wicky.nillia.ms/cally/) has its own entry too, so pages without one never load
the calendar, and an optional stylesheet themed by custom properties. A second optional stylesheet draws
[scrollbars](#scrollbars) that stay in sight, a third a [busy spinner](#busy-spinner) on waiting buttons, a fourth the
one [disabled look](#disabled-look), a fifth hides the [status region](#status-region), and two more draw
[toasts](#toasts) and [notices](#notices), themed by the app's palette. Nothing else ships styles, and nothing ships
wording or icons: the app styles the
states the package sets, and every word comes from the app's markup (a countdown's time left from the browser's
`Intl`, in the page's language).

## Install

```bash
npm i @ismailnakkar/ui-behaviours
```

The behaviours have no dependencies. The [range picker](#range-picker) needs Cally, an optional peer dependency whose
range npm checks (`npm i cally`), and [passkeys and confirming](#passkeys-and-confirming) needs `@laravel/passkeys`,
another one (`npm i @laravel/passkeys`). Type declarations are included.

## Usage

Call `installUiBehaviours()` once from the layout's script, on every page, after the page is parsed (a module or a
deferred script): it also opens the page's `data-open-on-load` dialogs, shows each stepper at the step it opens at,
focuses the page's [error summary, else its first refused field](#data-focus-invalid), measures each scrolling table's sticky head and foot for the
[scrollbar insets](#scrollbars) and shows the page's [toasts](#toasts). A second call does nothing.

```js
import {installUiBehaviours} from '@ismailnakkar/ui-behaviours';

installUiBehaviours();
```

Every form's send now [holds](#holding-a-button) its submit buttons, so four things more are needed in every layout:
give the app one disabled look, shared by every button kind, on `[aria-disabled="true"]` beside `:disabled` (a
Tailwind button has neither of its own): import the [disabled look](#disabled-look)'s `disabled.css`, or write the
app's own rule; import the [busy spinner](#busy-spinner)'s `spinner.css`, whose ring the
pressed button shows while its form sends (from a second after the press); print the words it shows beside the ring on
`<html>`, translated; and print one status region, where a wait's words are said to screen readers, hidden from
sight by the [status region](#status-region)'s `status.css` or the app's own rule:

```blade
<html lang="{{ app()->getLocale() }}" data-waiting-label="{{ __('Loading') }}">
…
<p role="status" data-hold-status></p>
```

Then mark up the page:

| Attribute | On | Does |
|---|---|---|
| [`data-copy="id"`](#data-copyid) | a button | copies the element with that id |
| [`data-copy-value`](#data-copyid) | the copied element | the text to copy instead of what it shows |
| [`data-copy-status="id"`](#data-copy-statusid) | a copy button | says the result in the live region with that id |
| [`data-confirm="question"`](#data-confirmquestion) | a form or a submit button | asks before submitting |
| [`data-submit-keeps-page`](#sending-a-form) | a form or a submit button | its answer may keep the page (a download): the send's hold lets go after 5 seconds |
| [`data-waiting-label="words"`](#sending-a-form) | `<html>`, a form or a submit button | the words the pressed button shows while its form sends |
| [`data-wait-for="names"`](#waiting-for-a-script) | a button printed `disabled` | keeps it shut until the scripts named let go, 5 seconds at most for one that never comes |
| [`data-countdown-seconds="n"`](#counting-down-a-wait) | a button printed `disabled data-wait-for="cooldown"` | counts the wait down in `data-countdown-words`, then opens the button |
| [`data-countdown-locale="tag"`](#counting-down-a-wait) | a counting button | the language its `:time` is written in, in place of the page's |
| [`data-hold-status`](#holding-a-button) | the layout's `role="status"` region | where a wait's words are said |
| [`data-submit-on-change`](#data-submit-on-change) | a select, a checkbox or a radio in a form | submits the form when it changes |
| [`data-show-modal="id"`](#data-show-modalid) | a button or a link | opens the dialog with that id as a modal |
| [`data-close-modal`](#data-close-modal) | a button in a dialog | closes that dialog |
| [`closedby="any"`](#closedbyany) | a dialog | closes it on a backdrop click |
| [`data-open-on-load`](#data-open-on-load) | a dialog | opens it on install |
| [`data-steps`](#data-steps) | a dialog or any box | shows its `data-step` sections one at a time |
| [`data-focus-invalid`](#data-focus-invalid) | `<body>` or a form | focuses its error summary, else its first `aria-invalid="true"` field, on install |
| [`data-error-summary`](#data-focus-invalid) | an error summary under `data-focus-invalid` | takes the focus on install before any refused field; its links focus and centre their control |
| [`data-focus-invalid-fallback`](#data-focus-invalid) | an error message under `data-focus-invalid` | takes the focus on install when no refused field does |
| [`data-focus-proxy="id"`](#data-focus-invalid) | a control a widget hides, under `data-focus-invalid` | names the visible element that takes the focus for it, on install and from a summary's link |
| [`data-show-if="name=value"`](#data-show-ifnamevalue-and-data-clear-onname) | any element in a form | shows it only while the radio, checkbox or select `name` holds that value |
| [`data-clear-on="name"`](#data-show-ifnamevalue-and-data-clear-onname) | a field in a form | empties it when another radio `name` is picked |
| [`data-check-all="name"`](#data-check-allname) | a header checkbox | checks every row named `name` |
| [`data-autoselect`](#data-autoselect) | an input or a textarea | selects its text on focus and on a click |
| [`data-dismiss`](#data-dismiss) | a button in a banner | fades the banner out, or slides a toast out, and hides it |
| [`data-toasts`](#toasts) | the layout's toast region | holds the toasts, at the top inline end with `toast.css`, and moves into each modal dialog while it is the topmost open one, at its bottom inline end there |
| [`data-toast`](#toasts) | a toast in the region | says its message, slides it in, and hides a success or an info after 6 seconds on screen |
| [`data-toast-template="tone"`](#toasts) | a `<template>` in the region | the toast [`toast(tone, message)`](#toasts) clones for that tone |
| [`data-tone="tone"`](#toasts) | a toast or a notice | `info`, `success`, `warning` or `danger`: its accent, and whether its toast hides by itself |
| [`data-notice`](#notices) | an inline notice | its look, with `notice.css`; no script |
| [`data-notice-title`](#notices) | a heading or a paragraph in a notice's copy | the notice's title look |
| [`data-dropdown`](#data-dropdown) | a `<details>` | closes it on a click outside it or Escape |
| [`data-needs-proof="purpose"`](#data-needs-proofpurpose) | a form or a submit button | asks in the page's window whether it is still the owner, then sends |
| [`data-passkey="use"`](#data-passkeyuse) | a form | asks the browser for a passkey: `add`, `sign-in` or `confirm` |
| [`data-if-passkeys="supported"`](#data-if-passkeys) | any element printed `hidden` | shown on install where the browser has passkeys (`"unsupported"`: where it has none) |
| [`data-proof-window="url"`](#the-window) | a `<dialog>`, one per page | the window that asks; its parts have [attributes of their own](#the-window) |

The last four need [an entry of their own](#passkeys-and-confirming).

### `data-copy="id"`

On a button: a click copies the element with that id, taking the first of:

1. its `data-copy-value`, for text grouped on screen for reading, such as a setup key;
2. an input's or a textarea's current value;
3. its text as laid out (`innerText`: one line per block, so a list copies one item a line), trimmed.

```html
<input id="short-url" value="https://example.com/abcd" readonly data-autoselect>
<button type="button" data-copy="short-url"><span>Copy</span><span>Copied</span></button>

<code id="setup-key" data-copy-value="JBSWY3DPEHPK3PXP">JBSW Y3DP EHPK 3PXP</code>
<button type="button" data-copy="setup-key">Copy key</button>
```

The button gets `data-copied` when the copy worked, or `data-copy-failed` when the browser refused, for 1.5 seconds; a
second click restarts the 1.5 seconds and replaces the other mark. On a refusal the field or text is selected, a field
focused too, so the user copies it by hand. A missing source copies nothing.

To refuse a copy (asking for a missing field first), call `event.preventDefault()` in a click listener of your own on
the button or an element around it: the copy skips a cancelled click.

### `data-copy-status="id"`

On a copy button: names a live region (`role="status"`) that says the result, as the button's own marks are not read
out. The region holds the words: its `data-copied-text` for a copy that worked, its `data-copy-failed-text` for a
refusal; a result it has no words for says nothing.

```html
<input id="short-url" value="https://example.com/abcd" readonly data-autoselect>
<button type="button" data-copy="short-url" data-copy-status="short-url-status">
    <span>Copy</span><span>Copied</span>
</button>
<p id="short-url-status" role="status" class="sr-only"
   data-copied-text="Link copied" data-copy-failed-text="Copy blocked: copy the selected link by hand"></p>
```

The click empties the region, so the same words said again are read out again; the words go in once the clipboard
answers and leave with the button's marks, 1.5 seconds later, unless the page has written something else there since.
Buttons may share one region, and the page may use it for its own news too. Keep the region in place, never `hidden`:
a hidden element is out of the accessibility tree, and one that appears as it speaks is not reliably read.

### `data-confirm="question"`

On a form, or on one of its submit buttons: the browser's `confirm()` asks that question, and only a yes submits (the
send's second counts from that yes). The pressed button's question wins over the form's, so buttons sharing a form ask
their own; a button without one asks the form's. A submit the page already cancelled asks nothing.

```html
<form method="POST" action="/links/5" data-confirm="Delete this link?">…</form>

<button formaction="/admin/withdrawals/5/approve" data-confirm="Approve withdrawal #5?">Approve</button>
```

### Sending a form

Every form: the first submit goes and marks the form `data-submitting`, and every later submit of a form that does not
use GET is refused, so a double click on a payment button pays once. A GET form (a search, a filter) only loads a page,
so a newer submit by script (`data-submit-on-change`, `requestSubmit()` with no button) still goes and replaces the one
loading; its buttons are held like any other form's, so a press or Enter waits for the page. One task later, once the
browser has built the form data (the waiting words replace a submit input's `value`, which would go in its place), it
[holds](#holding-a-button) the form's submit buttons (`form="…"` ones outside it too): shut at once, with nothing said
in the status region. The pressed one (the first one when a script sent the form with no button) is busy: it keeps its
own label for a second, then shows the [busy spinner](#busy-spinner)'s ring and the waiting words together, in place
of its label, so a send answered within the second (the next page loads) never shows either; the others keep their
labels. A button the page had already disabled is left as it was. A page restored from the back-forward cache (Back
from a provider's page) drops the mark and releases the buttons, with their own labels and no ring, so its forms send
again.

The words come from the closest `data-waiting-label`: the pressed button's, then its form's (for a `form="…"` button
outside it too), then `<html>`'s. Print the general one on `<html>` and override it where a send does something
particular. With none anywhere, or an empty one (`data-waiting-label=""`, which stops the search there), the pressed
button shows the ring beside its own label: the page invents no words. An image button (`type="image"`) shows no words.
The ring is a `<button>`'s `::before`, which an `<input>` has none of: give a form that sends a `<button>`, so its words
never show without the ring.

```blade
<form method="POST" action="/upload" enctype="multipart/form-data" data-waiting-label="{{ __('Uploading') }}">
```

This is a convenience, not a guarantee: a reload, a second tab or a script that posts the form again sends again. The
server holds the single-submit guarantee for any POST whose duplicate costs money or sends mail (a one-time form token,
a unique key).

A page that runs no `installUiBehaviours()` (a closed bundle of its own, such as a link page) installs this hold alone,
with nothing else of the package; it boots the page's holds too (the [guard](#holding-a-button) and the
[declared waits](#waiting-for-a-script)):

```js
import {installSendHold} from '@ismailnakkar/ui-behaviours/send';

installSendHold();
```

A send whose answer may keep the page (a file download, a redirect to a `magnet:` or `tg://` link) would leave its
buttons held for good: mark the form, or the button, `data-submit-keeps-page`. It is held as usual, then let go 5
seconds after the press, with its own label back, and the next press sends again.

Left alone:

- a submit refused by `data-confirm`, or cancelled by a listener on the form, or by any later listener (a page script
  that sends the form itself with `post()`: the task-later check sees the cancel and lets go; that script holds its
  button with [`hold()`](#holding-a-button) while it waits);
- a dialog's own form (`method="dialog"`, or `formmethod` on the button), which only closes it;
- a send that opens another tab (`target="_blank"` on the form or `formtarget` on the button), or a press with Cmd, Ctrl
  or Shift, which Chrome answers in another tab or window;

```html
<form method="POST" action="/subscription">
    <button name="gateway" value="stripe">Pay by card</button>
    <button name="gateway" value="balance">Pay with balance</button>
</form>

<form method="POST" action="/files/42/download" data-submit-keeps-page>
    <button>Download</button>
</form>
```

### `data-submit-on-change`

On a select, a checkbox or a radio in a form: a change submits the form with `requestSubmit()`, as its submit button
would, so the browser checks the fields and `data-confirm` and the [send's hold](#sending-a-form) apply. A field in no
form sends nothing. Mark only choices whose result the label makes plain, such as a sort or a filter.

```html
<form method="GET" action="/admin/reports">
    <label for="sort">Sort by</label>
    <select id="sort" name="sort" data-submit-on-change>…</select>
    <noscript><button>Sort</button></noscript>
</form>
```

### `data-show-modal="id"`

On a button or a link: a click opens the `<dialog>` with that id with `showModal()`. On a link the `href` is the
fallback: a modified click (new tab, new window) follows it, as does any click on a page without that dialog. A click
the page cancelled opens nothing, and an open dialog stays open.

```html
<a href="/links/create" data-show-modal="shorten-dialog">Shorten a link</a>
```

The press that opens the dialog never also sends a form in it. For half a second after the opening, a submit from the
dialog (of a form in it, or by a button in it that names a form elsewhere with `form="id"`) is ignored, so a double
click or two quick Enters send nothing, however busy the page: it does not count as sent for the [send's
hold](#sending-a-form), `data-confirm` does not ask, and no listener of the form's own sees it. An Enter still held from
that press does nothing in the dialog until it is let go. A `method="dialog"` form is left alone, as is a dialog opened
any other way.

### `data-close-modal`

On a button inside a dialog: a click closes that dialog, and the native `close` event fires. On a submit button it
closes without sending the form, so a Cancel button may sit in the dialog's form.

```html
<button type="button" data-close-modal>Cancel</button>
```

Without script, `<form method="dialog">` and Escape close a dialog natively.

### `closedby="any"`

On a dialog: the native light-dismiss attribute. A click on the backdrop closes the dialog; a press inside its box
dragged out onto the backdrop (a text selection) does not. A browser that supports `closedby` does this itself;
elsewhere the package does.

```html
<dialog id="shorten-dialog" aria-labelledby="shorten-dialog-title" closedby="any">…</dialog>
```

### `data-open-on-load`

On a dialog: it opens with `showModal()` when the behaviours are installed, say to show a dialog again after a failed
submit inside it, or a one-time result.

```html
<dialog id="recovery-codes" data-open-on-load>…</dialog>
```

### `data-steps`

On a dialog or any other box: a form's fields in steps, one showing at a time, each checked before the next shows, and
the form sent from the last. Two-factor enrolment is one: scan the code, the mailed code, the app's code, all posted
by one form.

```html
<dialog id="two-factor-dialog" aria-labelledby="two-factor-title" data-steps>
    <h2 id="two-factor-title">Turn on two-factor</h2>
    <div aria-hidden="true">
        <i data-step-mark data-step-state="current"></i><i data-step-mark></i><i data-step-mark></i>
    </div>
    <p aria-live="polite" data-step-progress="Step :step of :steps"></p>

    <form id="two-factor-enable" method="POST" action="/user/two-factor-authentication">
        <section data-step="scan">
            <h3>Scan the QR code</h3>
            …
        </section>
        <section data-step="email" hidden>
            <h3>Confirm your email</h3>
            <input name="email_code" required autocomplete="one-time-code">
        </section>
        <section data-step="app" hidden>
            <h3>Enter the code from your app</h3>
            <input name="code" required aria-invalid="true" aria-describedby="code-error" autocomplete="one-time-code">
            <p id="code-error">The code is not valid.</p>
        </section>
    </form>

    <button type="button" data-step-back hidden>Back</button>
    <button type="button" data-close-modal>Cancel</button>
    <button type="button" data-step-next>Next</button>
    <button type="button" data-step-submit hidden>Turn on</button>
</dialog>
```

- **`data-step`** on each step, all inside one form: the steps go in the order they come, so none is numbered. Its
  value is a name, needed only for `data-open-at-step` to point at; `data-step` alone is fine. Only the step showing is
  not `hidden`. Its fields are the inputs, selects and textareas in it.
- **`data-step-next`**: checks the step's fields (`reportValidity()`, so the browser says what is missing), then shows
  the next step and focuses its first heading. From the last step it submits, as `data-step-submit` does. Enter in an
  input of a step does the same, so the form's own submit never skips a step's check; Enter while an input method
  composes is left alone.
- **`data-step-back`** shows the step before.
- **`data-step-submit`**: checks every step's fields; one left empty shows its step and the browser's message, else the
  form is sent (`requestSubmit()`, so `data-confirm` and the [send's hold](#sending-a-form) apply).
- **`data-step-mark`**, a progress mark, one per step in the same order: gets `data-step-state="done"` behind the step
  showing and `"current"` for it; the marks ahead have none.
- **`data-step-progress="…"`**: the stepper writes this wording as the element's text, with `:step` as the showing
  step's place from 1 and `:steps` as the count, such as "Step 2 of 3" in a live region. Laravel's `__()` given no
  replacements leaves both placeholders in, so `data-step-progress="{{ __('enrolment.progress') }}"` works in every
  locale.

The controls may sit anywhere in the stepper, in or out of the form; one that is a submit button moves the steps without
sending the form. Back is hidden on the first step, Next on the last, and Submit on every other.

On install, a stepper opens (`showModal()` on a dialog) at:

1. the earliest step with a refused or an empty field, when a field carries **`aria-invalid="true"`**: the page a
   refused submit came back as. A field the server never hands back, such as a mailed code, is empty again, so its step
   comes first. `aria-invalid="true"` is the one error mark the stepper reads: set it on each field the server refused,
   with its message.
2. else **`data-open-at-step="name"`** on the stepper, the step whose `data-step` has that name, such as the email
   step on the page after "Email me a code";
3. else nowhere: a dialog stays shut, and the stepper shows the step the server drew.

Draw the first state on the server too (the first step showing, its mark current, Back and Submit hidden): it is what
shows before the script runs. The `data-step-progress` text is written on install. A stepper added later works, but
opens at nothing.

### `data-focus-invalid`

On `<body>`, or on one form: on install, the first field under it marked `aria-invalid="true"`, in the page's order,
takes the focus and scrolls to the middle of the screen, so its label above and its error line below show (focus alone
scrolls only as far as the caret). The page a refused submit came back as needs no server-side pick of the field to
`autofocus`.

```blade
<body data-focus-invalid>
…
<input name="url" aria-invalid="true" aria-describedby="url-error">
<p id="url-error">The URL is not valid.</p>
```

A refused radio group, a `<fieldset>` or an element with `role="radiogroup"` marked `aria-invalid="true"`, gives the
focus to its checked radio, else to its first enabled one, and the group is centred, so its legend shows.

```blade
<fieldset role="radiogroup" aria-invalid="true" aria-describedby="method-error">
    <legend>Payout method</legend>
    …
</fieldset>
```

A field inside a `<dialog>` is skipped: its dialog's `autofocus` owns the focus there. A hidden field (`display: none`
on it or above it, `visibility: hidden`, `opacity: 0`), such as a textarea a code editor replaced or a file input a
button stands for, is skipped for the next one seen, as is one that takes no focus (a disabled field, a radio group
with no enabled radio), and none left moves nothing. Nothing moves while a modal dialog is open, such as a
[`data-open-on-load`](#data-open-on-load) one or a [stepper](#data-steps) opened at a refused step. A field added later
is left alone.

A control a widget hides (a rich-text or code editor's textarea, a Tom Select's select) names, in `data-focus-proxy`,
the id of the visible element that takes the focus for it: the editor's editable area, Tom Select's typing input
(`<id>-ts-control`). When that control is refused, the proxy takes the focus and is centred in its place, and a
summary's link to the control does the same. The proxy goes first even when the control could take the focus itself,
as Tom Select's select can (it is hidden from sight only). A proxy may be transparent itself (`opacity: 0`), as Tom
Select's typing input is once its one choice is made, until it has the focus: the widget shows the focus in its place.
A proxy that is missing, hidden (`display: none`, `visibility: hidden`, or inside a transparent element) or takes no
focus (disabled, `inert`) leaves the control as it would be without one: focused when seen, else skipped for the next
field.

```blade
<select id="tags" name="tags[]" multiple aria-invalid="true" data-focus-proxy="tags-ts-control">…</select>
```

An error summary under it, marked `data-error-summary` (laravel-form-fields' `<x-form-fields::error-summary>` prints
it with `tabindex="-1"`), takes the focus before any refused field, GOV.UK's
[error summary](https://design-system.service.gov.uk/components/error-summary/) pattern: the person hears how many
things to fix and reaches each by its link. The focus scrolls it into view as the browser does, only when it is out of
view. One without a `tabindex` is given `tabindex="-1"`. A hidden summary is skipped, and so is one inside a
`<dialog>`: it is the dialog's, not the page's, so the page's own summary, else its first refused field, takes the
focus. A dialog that opens on load with a summary gives it the focus by `autofocus` (`showModal()` focuses it), and
nothing on the page moves while that modal is open. Without a summary, the first refused field leads, exactly as
before.

```blade
<x-form-fields::error-summary />
{{-- <div class="ff-error-summary" data-error-summary tabindex="-1"> … <a href="#url">The URL is not valid.</a> … --}}
```

A click on a summary's link (a plain left click) focuses the control it names without the browser's jump, which would
put the control at the top of the screen with its label or legend cut off, and centres it as a refused field is on
install. A link to a refused radio group's radio (laravel-form-fields links the first) gives the focus to the group's
checked radio, else its first enabled one, and centres the group. A captcha container printed with `tabindex="-1"`
takes the focus as a field does, and a control with a [`data-focus-proxy`](#data-focus-invalid) gives it to its proxy.
A target that is missing or takes no focus (nor its proxy), a modified click, and a summary outside
`data-focus-invalid` are left to the browser.

When no summary or refused field takes the focus (none is refused, or each is skipped), the first error message under it marked
`data-focus-invalid-fallback` takes it instead: a refusal that names no field on the page, such as an expired form or
a refusal whose fields are gone. A summary or a refused field always wins over the message, so a page may print both. Print the
message with `tabindex="-1"`, which lets script focus it while Tab skips it; one without a `tabindex` is given it. A
message inside a dialog or hidden is skipped as a field is, and the focus scrolls it into view only when it is out of
view. Without the attribute, nothing moves.

```blade
<div role="alert" tabindex="-1" data-focus-invalid-fallback>{{ __('The form expired. Send it again.') }}</div>
```

### `data-show-if="name=value"` and `data-clear-on="name"`

In a form, for a choice: an element marked `data-show-if="name=value"` shows while the field named `name` holds that
value, and hides once it does not.

- **A radio**: picking one shows the elements naming its value and hides those naming another.
- **A checkbox**: ticking the box with that value shows them, unticking it hides them, and another box of the same name
  leaves them alone. A box without a `value` has the value `on`.
- **A select**: a change shows the elements naming a selected option's value and hides the rest.

Picking a radio named `name` also empties the fields marked `data-clear-on="name"`, which belonged to the value picked
before. A payout destination is one: the account depends on the method.

```html
<form method="POST" action="/withdrawals/destination">
    <label><input type="radio" name="method" value="paypal" checked> PayPal</label>
    <label><input type="radio" name="method" value="usdt_polygon"> USDT on Polygon</label>

    <input name="account" required data-clear-on="method" aria-describedby="account-hint">
    <div id="account-hint" aria-live="polite">
        <p data-show-if="method=paypal">Your PayPal email address.</p>
        <p data-show-if="method=usdt_polygon" hidden>Your USDT address on the Polygon network.</p>
    </div>
</form>
```

```html
<select name="driver">
    <option value="local" selected>Local disk</option>
    <option value="s3">S3</option>
</select>
<fieldset data-show-if="driver=s3" hidden>…</fieldset>

<label><input type="checkbox" name="report" value="1"> Report it</label>
<div data-show-if="report=1" hidden>…</div>
```

The server draws the chosen value's elements shown and the others `hidden`, a refused submit's page from the values
sent back; the script changes them on a change only. It reads within the changed field's form (the page, for a field in
no form). A hidden element's fields still submit, and a hidden `required` one blocks the submit: leave `required` off
them and let the server require each for its own value.

### `data-check-all="name"`

On a header checkbox: checking or unchecking it does the same to every enabled checkbox named `name`. When a row
changes, the header follows: checked when every row is, indeterminate when some are.

```html
<input type="checkbox" data-check-all="ids[]" aria-label="Select all">
<input type="checkbox" name="ids[]" value="5">
```

The header sets the rows without firing `change` on them, so a page counting selected rows listens to the header too.

### `data-autoselect`

On an input or a textarea: focus selects all of its text, a script's (`focus()`, or a dialog's `autofocus` field as
`showModal()` opens it) as well as Tab's, and so does a click, on a field already focused too. Typing then replaces the
text, so a password field that reopens focused on a marker value takes a new password in its place. A window or tab
the person comes back to gives the field focus again with its text as they left it, so typing goes on where it stopped.

```html
<input value="https://example.com/abcd" readonly data-autoselect>
```

A mouseup on the field is cancelled: WebKit would otherwise collapse the selection to a caret as the press is
released.

### `data-dismiss`

On a button that is a direct child of a banner (a flash message, a toast): a click fades the banner out over 150ms,
`inert` meanwhile, then sets `hidden` on it. Under reduced motion, or without the Web Animations API, it hides at once.
The banner stays in the page, so a script may show it again by clearing `hidden` (`banner.hidden = false`); during the
fade, cancel it first (`banner.getAnimations().forEach((animation) => animation.cancel())`), or it hides. A
[toast](#toasts)'s button slides it out to the inline end instead, over 200ms, and [`showToast()`](#toasts) shows it
again. When focus was inside the banner it moves first to the page's `<main>`, or to the `<dialog>` the banner is in
(an open modal leaves `<main>` inert), so a keyboard user keeps their place. A click the page cancelled dismisses
nothing.

```html
<div role="status" class="flash">
    <p>Link saved.</p>
    <button type="button" data-dismiss aria-label="Dismiss">×</button>
</div>
```

### `data-dropdown`

On a `<details>` used as a menu: a click anywhere outside an open one closes it, and Escape closes every open one and
focuses its `<summary>`, which a `<details>` does not do itself. Other `<details>` (an FAQ) are left alone.

```html
<details data-dropdown>
    <summary>English</summary>
    <form method="POST" action="/locale">…</form>
</details>
```

## Holding a button

Every wait on a button goes through one pair of calls, so two waiters on one button (a countdown and a captcha, a
form's send and a page script) never undo each other: the button opens when the last of them lets go.

```js
import {hold, release} from '@ismailnakkar/ui-behaviours/hold';

// shut at once; a second later the ring and the page's waiting words (the button's, its form's or <html>'s
// data-waiting-label), unless the answer came first
hold(button, 'request', {busy: true, waitingLabel: true, afterPress: true});
try {
    await post(form.action, new FormData(form));
} finally {
    release(button, 'request');     // open again, with its label, unless another reason still holds it
}
```

`hold(button, reason, {busy, label, waitingLabel, afterPress})` holds it for `reason`: shut, and plain by default.
`busy: true` adds the [busy spinner](#busy-spinner)'s ring, for a check the button waits on (an ad-block check, a
captcha loading) or a send after its press (a page script's request, a tracker's report). A wait on the visitor (a
captcha asking for its tick) or on a service that is down stays plain: shut, with its own label and no ring. Give words
only with the ring, so they never read as a stall; a cooldown's [countdown](#counting-down-a-wait) is the one plain wait
with words, as its time going down never reads as one. Waiting words carry no ellipsis (`Loading`, not `Loading…`): the
ring shows the wait. `waitingLabel: true` shows the page's waiting words in place of the button's label (an `<input>`'s
value): the closest `data-waiting-label`, as the [send hold](#sending-a-form) finds it; none, or an empty one, keeps the
button's label beside the ring. `label`, a non-empty string from the app's markup, shows those words instead, and wins
when both are given. A later labelled hold replaces the words, and they stay until the last labelled reason lets go,
when the button's own label comes back. An image button gets no words. Holding again for the same reason moves it
between busy and plain, and without `label` or `waitingLabel` takes its words away. The button is shut before the words
are written, so a swap that fails leaves it shut.

`afterPress: true` marks a wait the visitor's press started (a request, an upload, a report), as the send hold's is:
the button is shut at once with its own label, and the ring and the words come together one second after the press,
so an answer within that second shows neither and a quick press never flickers. The second is the press's, not each
wait's: another after-press hold on the button within it, for the same reason (a script that words its progress) or
another (a tracker's report, then the form's send), keeps it and shows its newest look when it ends; after it, the
look changes at once. The press is the visitor's click on the button, which the page's boot (`installUiBehaviours()`
or `installSendHold()`) notes, so a wait handed over after a release (a report that lets go and sends the press on)
still counts from it; a wait no noted press started (a script's submit, a page that boots nothing) counts from its
hold. A release within the second shows nothing. A wait before the press (a check, a captcha loading) leaves it out:
its ring and words show at once.

While words show, the button keeps its idle width: the first words set its inline `min-inline-size` to the width it had
with its own label, and the label's return clears it, so shorter words never move the layout (longer ones still widen
it). A page that gets narrower meanwhile (a phone turned upright) drops it, or the button would make the page wider than
the screen; the button is then as wide as your styles make it with the words. The hold owns that inline property while
words show, so give a button's own minimum width in the stylesheet, not its `style`.

`release(button, reason)` lets that reason go; a reason that does not hold the button changes nothing, and says
nothing, so a button the page disabled stays disabled. The last release opens the button before its label comes back,
so a label swap that fails leaves it open, never shut for good.

How a held button is shut depends on the page. `installUiBehaviours()` and `installSendHold()` mark it
`<html data-hold-guard>` and guard it: a held button gets `aria-disabled="true"`, keeps its focus (a screen reader still
hears it, and the reason it waits, through its `aria-describedby`), and a press on it, or a submit it makes, is stopped
in the capture phase before any listener of the page's sees it. A page without the mark (one this package does not
boot, such as a publisher's page a tracker runs on) gets native `disabled`, the one block other scripts' own listeners
respect. Never both: a release clears both.

A declared wait (`data-wait-for`, [Waiting for a script](#waiting-for-a-script)) with words says them in the page's
status region, `[data-hold-status]` (one `role="status"` element per layout, printed with the page, so it is in place
before anything is said), and clears them when it lets go, unless something else was said there since. A page without
the region says nothing. A press's own wait, the [send hold](#sending-a-form) or a hold for a reason the markup did not
declare (a tracker's report), only changes the button: the press already told the visitor what is happening.

A waiter says its own words there with `say(words)`, plain text; empty words say nothing.

`onceOpen(button, then)` runs `then` once, when the button really opens (another waiter may still hold it after its
own release): at once if no reason holds the button now, otherwise when the last one lets go, whichever copy of the
package (or hand-written script) lets it go, since it watches `data-held-by`, and never for a button that left the page
first (a wall swapped in). Like `claim()`, it first takes up the declared waits no copy has taken up yet, so a button
the server printed shut is never taken for open. Words that mean the button is ready are said through it, so a screen
reader never hears "ready" while another waiter still holds it:

```js
import {onceOpen, release, say} from '@ismailnakkar/ui-behaviours/hold';

say(counting);                                                  // said now
release(button, 'ladder');
onceOpen(button, () => say(ready));                             // said once the button is open
onceOpen(button, () => button.dataset.ladderState = 'open');    // style the waiter's own states, never another's name
```

The package writes no colour: a held button takes the app's one disabled look, on `[aria-disabled="true"]` and
`:disabled` alike, the same for every button kind and every wait ([`disabled.css`](#disabled-look), or the app's own
rule).

### Waiting for a script

A button that waits for scripts before its first press names them in its markup, and is printed shut, so it is closed
before any script runs:

```blade
<button type="submit" disabled autocomplete="off" data-wait-for="ladder captcha">{{ __('Get link') }}</button>
```

When the page boots (`installUiBehaviours()` or `installSendHold()`), every name becomes a hold, in the look the button
was printed with, and the printed `disabled` turns into the guarded block. Each waiter then claims its own name:
`claim(name)` returns the page's buttons still waiting for it, which it holds with the look it wants and releases when
it is done:

```js
import {claim, hold, release} from '@ismailnakkar/ui-behaviours/hold';

const buttons = claim('captcha');

buttons.forEach((button) => hold(button, 'captcha', {busy: true, waitingLabel: true})); // the ring and the words, at once
// … once it asks the visitor for the tick: plain, with its own label
buttons.forEach((button) => hold(button, 'captcha'));
// … once solved
buttons.forEach((button) => release(button, 'captcha'));
```

A name nobody claims within 5 seconds of the boot or claim that took the button up lets go, so a blocked or broken
script never traps the visitor, and a waiter that claims after that gets nothing: it never shuts a button the visitor
already has. The 5 seconds count from there, not from the page's start, so a bundle that loads late on a slow connection
still holds the button for the waiters it carries. Waiters run in any order and from any bundle: a claim that runs
before the page boots takes the declared waits up itself, and every step is written on the button, so each copy of the
package sees the others'. Call `claim()` once the page is parsed (a module, a deferred script, or `DOMContentLoaded`): a
button printed later is not in its answer. `autocomplete="off"` keeps Firefox from bringing the printed `disabled` back
on a reload or a Back without the cache.

A button that waits from its first paint can be printed in its waiting look, so its ready label never shows before the
script runs: the ring's mark and the words, with the idle label kept as the [hold protocol](#the-hold-protocol) keeps
it. Every name in `data-busy-by` or `data-label-by` is in `data-wait-for` too, so whoever lets it go (its waiter, or the
5-second let-go) takes the ring away and brings the label back:

```blade
<button type="submit" disabled autocomplete="off" data-wait-for="captcha" data-busy-by="captcha"
        data-label-by="captcha"><template data-idle-label>{{ __('Sign up') }}</template>{{ __('Loading') }}</button>
```

`declared(name, within)` returns the buttons whose markup declares a wait for `name`, held or not, within `within`
(default: the document): a waiter that needs its buttons after its wait let go (their form, a mark of its own) finds
them there, where `claim()` returns nothing.

After the press, the [send hold](#sending-a-form) holds the button again, by its own reason.

### Counting down a wait

A button shut for a wait the server knows the length of (a resend's cooldown, a password lockout) declares the
`cooldown` wait and carries the seconds left and the words that show them, `:time` standing for the time left written
out (`2 minutes and 5 seconds`):

```blade
<button type="submit" disabled autocomplete="off" data-wait-for="cooldown" data-countdown-seconds="{{ $secondsLeft }}"
        data-countdown-words="{{ __('Send a new code in :time') }}">{{ __('Send a new code') }}</button>
```

`installUiBehaviours()` claims it as it boots, before the 5-second let-go, and holds it plain (no ring: the visitor
waits, nothing is working) with the words in place of its label, the time going down each second. At zero it lets
`cooldown` go, and the button opens with its own label unless another waiter still holds it. Seconds of `0` or less, or
not a number, open it at once. The time left follows the clock, not a count of ticks, so a background tab's late timers
never leave it behind. The words are not said in the status region each second: a screen reader hears them on the
button.

`:time` is said as [laravel-length-of-time](https://github.com/ismailnakkar/laravel-length-of-time) says a wait, so
each second reads like the server's first paint: the largest unit and the one right after it, rounded up at that one,
days at most, a unit at zero left out (`2 minutes and 5 seconds`; 3,661 seconds are `1 hour and 2 minutes`, 3,600 are
`1 hour`). Each unit is in full words (`Intl.NumberFormat`), the two joined by the language's "and"
(`Intl.ListFormat`): `2 minutes et 5 secondes`, `دقيقتان و5 ثوان`. Its language is the button's
`data-countdown-locale`, else its closest `lang` (the page's `<html lang>`), else the browser's; any BCP 47 tag, so a
page that writes Arabic with Latin digits passes `ar-u-nu-latn`, and a tag that is not one falls to the next.

So the words show from the first paint, print the button in its waiting look as well, the
[hold protocol](#the-hold-protocol)'s way, with the time the server writes for that first second (in a Laravel app,
laravel-ui-behaviours' `<x-ui-behaviours::cooldown-button>` prints this button whole, `:time` included, by the same
rule from `^4.0.0`):

```blade
<button type="submit" disabled autocomplete="off" data-wait-for="cooldown" data-countdown-seconds="{{ $secondsLeft }}"
        data-countdown-words="{{ __('Send a new code in :time') }}" data-label-by="cooldown"><template
        data-idle-label>{{ __('Send a new code') }}</template>{{ __('Send a new code in :time', ['time' => $timeLeft]) }}</button>
```

Print it only while the wait runs. A resend held back by a cap (three codes an hour, a daily cap) is no countdown, nor
is a block with no end the visitor can wait out (a plan's cap): print the button `disabled` with the line that says why
under it, and nothing ticks. The count is display only: the server still refuses a send before the wait is over. A
`cooldown` button without `data-countdown-seconds` is left to a waiter of the page's own.

A page script starts the same countdown on a button of its own, printed without `data-countdown-seconds` (a button
that only shuts once an answer comes), with `startCountdown(button, seconds)`, on a page with or without
`installUiBehaviours()`. It takes up the page's declared waits first, as a boot does, so a button printed
`data-wait-for="cooldown"` opens at zero whenever the behaviours install. It holds the button for `cooldown`, claimed,
so the 5-second let-go leaves it, counts down in its `data-countdown-words` and lets go at zero, and returns nothing. A
second start on the button replaces the first; `release(button, 'cooldown')`, from `@ismailnakkar/ui-behaviours/hold`,
stops it with the button open.

At zero, every countdown, printed or started, fires `ui-behaviours:countdown-end` on its button, bubbling, once it let
`cooldown` go; a countdown stopped first fires nothing. Listen before the start: seconds of `0` or less fire it at once.

```js
import {startCountdown} from '@ismailnakkar/ui-behaviours';

button.addEventListener('ui-behaviours:countdown-end', () => button.replaceWith(startAgain.content.cloneNode(true)));
startCountdown(button, answer.retryAfter);
```

### The hold protocol

The protocol is frozen at 1.0: from here it only grows, and a reader ignores reasons and attributes it does not know,
so any copy of the package, and a script that writes the attributes by hand, keep working beside a newer one. A page
that prints a held button and a script that cannot import the package follow these rules; `hold()`, `release()` and
`claim()` are one way to keep them.

- `data-held-by` lists every reason holding the button, `data-busy-by` the ones of them that are working,
  `data-label-by` the ones showing waiting words, newest last; reasons are single words, one space apart, and every busy
  or labelled reason is a held one too.
- The button is shut exactly while `data-held-by` has a reason: `aria-disabled="true"` (and never `disabled`) when
  `<html>` has `data-hold-guard`, native `disabled` when it has not. Letting go of the last reason removes both.
  `data-hold-guard` is written by the page's boot, which also stops a press on a held button and a submit by one.
- Words go on while `data-label-by` has a reason, and the idle label waits in the button meanwhile. A `<button>`'s child
  nodes move into a `<template data-idle-label>` (its content) that stays its first child, and the words are a text
  node after it; a later reason's words replace that text node, never the template. Once `data-label-by` is empty, the
  template's content replaces the button's (the template and the words). An `<input>` keeps its `value` in
  `data-idle-label`, written only when `data-idle-label` is absent, so a later reason's words never replace the kept
  value, and shows the words as its `value`; once `data-label-by` is empty, `data-idle-label` goes back to `value` (an
  empty one removes `value`). An image button gets no words and no `data-label-by`. The button is shut before its words
  are written. When the idle label is put away, the button's inline `min-inline-size` takes its computed inline size
  (none if the browser computes none), and it is removed when the idle label comes back, or before that once the page
  gets narrower, with the `style` attribute if nothing else is left in it.

  ```html
  <button aria-disabled="true" data-held-by="captcha" data-busy-by="captcha"
          data-label-by="captcha"><template data-idle-label>Sign in</template>Loading</button>
  ```
- The words come from the closest `data-waiting-label`: the button's, its form's (for a `form="…"` button outside it
  too), then `<html>`'s; an empty one means none.
- `data-wait-for` (printed by the server, with `disabled`) names the waits a button has before its first press. The
  first boot or claim to find the button adds each name to `data-held-by` and marks it `data-waits-adopted` (no value,
  never removed), so no copy takes them up twice. `data-claimed-by` lists the names a waiter claimed, written when it
  claims and never removed. A name in `data-wait-for` that is not in `data-claimed-by` lets go 5 seconds after a copy
  first took the button up (by its boot or a claim), from every copy that did; a claim finds only buttons still held
  by its name. A button printed with `data-wait-for` may carry its waiting look too, `data-busy-by` and `data-label-by`
  naming only names in `data-wait-for`, with its words and idle label as above: taking it up keeps that look, and
  letting a name go clears it like any held reason's.
- `data-hold-status` marks the page's status region: a declared wait with words writes them there and clears them on
  its release if they are still the region's text. A press's own wait (the send hold, a report) never writes there.
- `data-busy-by` draws the busy spinner's ring; nothing else marks a busy button.
- Letting go of a reason that does not hold the button writes nothing.
- One reason per waiter, named after what it waits for (`captcha`, `ladder`, `request`).
- Any change beyond an addition is a major release, and Upgrading names the hand copies to update.

## Styling

The package sets attributes and the browser's own states; the app styles them:

- `[data-copied]` and `[data-copy-failed]` on a copy button: show its "Copied" or "Copy it by hand" label instead of
  "Copy". The words are the app's, in the button.
- `[data-submitting]` on a form sent once, to show the wait.
- `[aria-disabled="true"]` and `:disabled` on a [held](#holding-a-button) button: the app's one disabled look, for
  every button kind and every wait. The package writes no colour: [`disabled.css`](#disabled-look) dims the button's
  own colours, or the app writes its own rule.
- `[data-busy-by]` on a held button waiting on a check or a send (the pressed one while its form sends, from a second
  after the press): the [busy spinner](#busy-spinner)'s ring.
- `[data-label-by]` on a held button showing waiting words. It needs no look of its own: the disabled look and the
  ring cover it.
- `[hidden]` on a dismissed banner. A `display` of the app's own on the banner (a `flex` class, an inline
  `style="display: flex"`) beats the attribute: hide it with `[hidden] { display: none !important; }` (Tailwind 4's
  preflight has this rule), and show a reused banner by clearing `hidden`, not by setting `display`.
- `[hidden]` on an `<svg>` shown by `data-show-if`, `data-if-passkeys` or `data-proof-when`. The browser's own rule hides
  HTML elements only, so an icon needs the same `[hidden] { display: none !important; }`, or an element around it that
  carries the attribute.
- `details[open]` for an open `data-dropdown`.
- `[data-step-state="done"]` and `[data-step-state="current"]` on a stepper's progress marks.
- `dialog`, `dialog::backdrop`, and `dialog[open]` for an opening transition.
- `:indeterminate` on a header checkbox, if the app restyles checkboxes.

```html
<button type="button" data-copy="short-url">
    <span class="copy-label">Copy</span>
    <span class="copied-label">Copied</span>
    <span class="failed-label">Copy it by hand</span>
</button>
```

```css
.copied-label,
.failed-label,
[data-copied] > .copy-label,
[data-copy-failed] > .copy-label {
    display: none;
}

[data-copied] > .copied-label,
[data-copy-failed] > .failed-label {
    display: inline;
}
```

## Accessibility

- Dialogs are native `<dialog>` opened with `showModal()`: focus moves in, the page behind is inert, Escape closes,
  and focus goes back to the opener on close. Give each one an `aria-labelledby`.
- Put the copy state in the button's text (two spans, one hidden), so it never relies on colour alone.
- A refused copy selects and focuses the field, so the user can copy it with the keyboard.
- The copy marks change an attribute only, which screen readers do not read out: give the button a
  [`data-copy-status`](#data-copy-statusid) region with the words for both results, so the result is heard.
- A change that submits moves the page under the user, and on some desktop browsers an arrow key on a closed select
  changes it at once: keep `data-submit-on-change` to a sort or a filter that is cheap to redo, and give the form a
  submit button for a page without script.
- A [`data-focus-invalid`](#data-focus-invalid) page with an error summary starts focus on it, as GOV.UK's does: it is
  read from its heading, and its links reach each refused control. Without one, it starts focus on its first refused
  field: point the field's
  `aria-describedby` at its error line, so the error is read with it. A refused radio group's own `aria-describedby`
  is read as its radio takes the focus. With no refused field, a `data-focus-invalid-fallback` message takes the
  focus and is read itself: give it the whole sentence, not a heading alone.
- A stepper moves focus to the new step's heading, so a screen reader starts where the step does. Hide the progress
  marks (`aria-hidden="true"`) and give the `data-step-progress` element `aria-live="polite"`.
- Point a field's `aria-describedby` at its `data-show-if` hints' box, in an `aria-live="polite"` region, so a warning
  shown on a pick is read out.
- A dismissed banner hands focus to `<main>`; on a page without one, focus falls to `<body>`. Give a `data-dismiss`
  button that shows only an icon an `aria-label`.
- A heading or a `<main>` the package focuses takes no focus of its own: one without a `tabindex` gets
  `tabindex="-1"` first, so script can focus it and Tab still skips it. A `tabindex` of the page's own is kept.
- A `data-dropdown`'s `<summary>` is its button: put the menu's name in it, and a `<details>` says itself whether it is
  open.
- A [held](#holding-a-button) button on a booted page is `aria-disabled`, not `disabled`: it keeps its focus and stays
  in the Tab order, so point its `aria-describedby` at the line that says why it waits. Its waiting words are its own
  text, so its name matches what it shows, and a declared wait with words is said once in the layout's
  `[data-hold-status]` region; a [countdown](#counting-down-a-wait)'s words are not, so a number is never read out
  every second. After a press the ring and the words wait a second (`afterPress`), so a quick answer
  never flickers; the ring turns slower under reduced motion; `aria-busy` is not used, as it hides a control's content
  from some screen readers.
- A [toast](#toasts)'s message is its own live region, polite for a result (`role="status"`), an alert for a danger
  (`role="alert"`), put back after a beat so it is said even as the page loads. Focus never moves to a toast. Only a
  success or an info hides by itself, after 6 seconds on screen, paused while the pointer is on it or the focus in it;
  an error stays until closed. Under reduced motion it does not slide. While a modal dialog is open the region lives in
  it, so its toasts are said and their close buttons reached there, not left inert behind the backdrop.

## Scrollbars

On macOS a scrollbar shows only while the box moves, so a box cut short by a `max-height` reads as the whole list. The
scrollbar stylesheet draws a slim bar that stays in sight whenever a box with the `scrollbar` class overflows, in
Chrome, Edge and Safari. Firefox gets a thin bar in the same colours and keeps the system's choice of when to show it.
Import it once, from the page's script or the app's CSS:

```js
import '@ismailnakkar/ui-behaviours/scrollbar.css';
```

```css
@import '@ismailnakkar/ui-behaviours/scrollbar.css' layer(components);
```

Then give the scrolling box the class:

```html
<div class="scrollbar" style="max-height: 32rem; overflow-y: auto">…</div>
```

A Sass stylesheet can load it as a module and extend the class onto its own selectors instead of adding it to markup:

```scss
@use '@ismailnakkar/ui-behaviours/scrollbar.css';

.sidebar {
    overflow-y: auto;
    @extend .scrollbar;
}
```

Custom properties theme it: the first three set on `:root` for every bar or on a box for its own, the insets on the box
only (each `.scrollbar` box starts at `0px`):

| Property | Default | Is |
|---|---|---|
| `--scrollbar-size` | `0.5rem` | the bar's width, or height along the bottom, and its thumb's corner radius |
| `--scrollbar-thumb-color` | `#b4bac9` | the part that moves |
| `--scrollbar-track-color` | `transparent` | the groove behind it, the bar's column beside the insets, and the corner where two bars meet |
| `--scrollbar-track-inset-top` | `0px` | how far below the box's top the vertical bar's groove starts: a sticky table head's height, measured for you |
| `--scrollbar-track-inset-bottom` | `0px` | how far above the box's bottom it ends: a sticky table foot's height, measured for you |

A table that scrolls inside its box with a sticky head (and foot) keeps the bar beside its rows: `installUiBehaviours()`
sets the two insets on the box to the head's and foot's heights, and keeps them as those change (a font loading, a zoom,
a label wrapping). It finds them by their styles: a head, its first row or its first cell stuck by `top`, or a foot, its
first row or its first cell stuck by `bottom`, in a table whose nearest scroll container (overflow `hidden`, `auto` or
`scroll`) scrolls, so a box that extends `.scrollbar` in Sass qualifies as well. A table that is itself that container
(`display: block; overflow: auto` on a narrow screen) sets none: its head sticks to the table, not to a box around it.
The script reads the page as it loads, so a table added later keeps the full-height bar, and one that becomes its own
container at a breakpoint, or stops being it, keeps what it loaded with. Chrome, Edge and Safari honour the insets;
Firefox's thin bar runs the box's full height, as does every bar before the script runs. Beside the head and foot the
bar's column shows the track colour: give the box a track colour that matches them, or the column there shows the box
through a transparent one.

Set no `scrollbar-width` or `scrollbar-color` of your own on the box: Chrome 121+ draws its plain bar once either is
set, and ignores the stylesheet's.

## Busy spinner

The spinner stylesheet draws a ring that turns beside the label of any button a working reason holds
(`data-busy-by`), in the button's text colour, so it reads on any button the app styles. It marks a button waiting on
a check (an ad-block check, a captcha loading) or a send (the pressed button while its form sends); a wait on the
visitor stays plain. It shows as soon as the mark is on, beside the wait's words: a wait after a press holds the mark
and the words back together for its first second ([`afterPress`](#holding-a-button)), so a quick answer shows neither.
Waiting words carry no ellipsis (`Loading`, not `Loading…`): the ring shows the wait. A busy
[hold](#holding-a-button) (`busy: true`) writes the mark; a page may print it on a button that waits from its first
paint ([Waiting for a script](#waiting-for-a-script)). Import it once, from the page's script or the app's CSS:

```js
import '@ismailnakkar/ui-behaviours/spinner.css';
```

```css
@import '@ismailnakkar/ui-behaviours/spinner.css' layer(components);
```

```html
<button type="submit" disabled autocomplete="off" data-wait-for="ladder" data-busy-by="ladder"
        data-label-by="ladder"><template data-idle-label>Get link</template>Loading</button>
```

The ring is the button's `::before`: `1.1em` wide, `--spinner-gap` (default `0.5em`) before the label, one turn every
`0.8s`, and every `1.6s` under `prefers-reduced-motion` (slower, never still, as a ring that stops reads as a page that
froze). The button part of the selector sits in `:where()`, so any rule of the app's wins; a button that draws its own
`::before` sets `content: none` there while busy, or keeps its icon out of `::before`. A flex button with a `gap` of its
own sets `--spinner-gap: 0`, or the ring sits that gap plus `0.5em` from the label:

```css
.btn {
    display: inline-flex;
    gap: 8px;
    --spinner-gap: 0;
}
```

## Disabled look

The disabled look stylesheet gives every shut button one look: its own colours dimmed by `--disabled-opacity` (default
`0.6`), with the not-allowed cursor, the same for every button kind and every wait. It covers native `:disabled` and
`[aria-disabled="true"]`, which a [held](#holding-a-button) button gets on a booted page, on `<button>`, on an `<input>`
that is a button (`submit`, `button`, `reset`, `image`), on `role="button"`, and on any other control the app marks
`data-disabled-look` (a pager's shut arrow, printed `aria-disabled="true"`). A disabled text field, select or fieldset
keeps the app's own look. Import it once, from the page's script or the app's CSS:

```js
import '@ismailnakkar/ui-behaviours/disabled.css';
```

```css
@import '@ismailnakkar/ui-behaviours/disabled.css';

:root {
    --disabled-opacity: 0.6;
}
```

```blade
<span class="page" data-disabled-look aria-disabled="true">{{ __('Next') }}</span>
```

The whole selector sits in `:where()`, at no specificity, so an app's rule on the same property wins. A resting
`cursor: pointer` (Bootstrap's `.btn`, a framework's `[role="button"]`, an id rule) keeps the hand on a shut button:
put it behind `:not(:disabled, [aria-disabled="true"])`. A framework's own disabled rule (Bootstrap's
`--bs-btn-disabled-opacity`, `pointer-events: none`) takes over as well: drop it or point it at
`var(--disabled-opacity)`. Cascade layers come first: imported unlayered, it beats every layered rule of the app, a
utility too. In a layered app, import it into a layer after the framework's base, where a reset may set `opacity: 1`
on every button (Tailwind v4's preflight does) and outweigh its weightless rule. In Tailwind v4:
`@import '…/disabled.css' layer(components);`, so the app's utilities still win. It sets only `opacity` and `cursor`:
the pointer stays the app's to guard, so keep each `:hover`, `:focus` and `:active` rule of a button the hold can shut
behind `:not(:disabled, [aria-disabled="true"])`, and a shut button never changes under the pointer. Its colours stay
the app's too. The [range picker](#styling-the-picker)'s shut days and arrows follow `--disabled-opacity`.

## Status region

The status region stylesheet hides the layout's `[data-hold-status]` region from sight and keeps it in the
accessibility tree, so a declared wait's words ([Holding a button](#holding-a-button)) are said and never seen: clipped
to nothing and out of the flow, never `display: none` or `hidden`, which would take it from screen readers too. Import
it once, from the page's script or the app's CSS, and print the region bare, no class:

```js
import '@ismailnakkar/ui-behaviours/status.css';
```

```css
@import '@ismailnakkar/ui-behaviours/status.css';
```

```blade
<p role="status" data-hold-status></p>
```

The selector sits in `:where()`, at no specificity, so an app's rule on the same property wins: drop the import, or
override it, to show the region. In a layered app, import it into a layer after the framework's base, as the
[disabled look](#disabled-look) is.

## Toasts

The result of an action (Saved, Couldn't send) shows as a toast: a card in the layout's `data-toasts` region, fixed at
the top inline end of the window (top right, top left on a right-to-left page), under the header. `installUiBehaviours()`
says each toast the page printed, slides it in from the inline end and, for a success or an info, slides it out again
after 6 seconds on screen; a warning or a danger stays until its close button closes it. A lasting state or requirement
is a [notice](#notices), not a toast, and a refused form's errors stay in its error summary and fields.

```html
<div data-toasts>
    <div data-toast data-tone="success">
        <span data-toast-icon aria-hidden="true"><svg>…</svg></span>
        <p role="status">Link saved.</p>
        <button type="button" data-dismiss aria-label="Close"><svg>…</svg></button>
    </div>
</div>
```

- `data-tone` is `info`, `success`, `warning` or `danger`. Only a success or an info hides by itself; a toast of any
  other tone, or of none, stays until closed.
- The message is the toast's own live region, a direct child: `role="status"` (polite) for every tone but a danger,
  whose message is `role="alert"`. A screen reader says no live region's content that is there as the page loads, so
  the script takes the message's content out and puts it back 250ms later, when the toast comes in and its 6 seconds
  start.
- The 6 seconds stop while the pointer is on the toast or the focus is in it, and the time left runs on once both are
  gone.
- The close button is a [`data-dismiss`](#data-dismiss) button, a direct child, which slides the toast out. Its name
  (`aria-label`) and its icon are the app's.
- The icon is the app's too, in a `data-toast-icon` box hidden from screen readers: leave the box out for a toast with
  none.
- A toast is hidden at the end, never removed. One printed `hidden` waits for a script: `showToast(toast)` shows it, or
  one a script added, says it and times it, as on install; called again, it shows the toast again, its 6 seconds from
  the start. A toast added later is not shown without it.
- Under reduced motion it neither slides in nor out: it appears and goes. Focus never moves to a toast.
- Print the region once, in the layout, right after the header, so the close buttons come early in the Tab order. It
  takes no pointer itself: the page beside its toasts stays clickable.
- An open modal `<dialog>` leaves the rest of the page under its backdrop and inert, the region too. So while one is
  open, on load or later, the region moves into the topmost, as its last child, shown as a manual popover so it sits in
  the top layer over the dialog, whatever transform or overflow the dialog has; its toasts stay said, timed and
  closable. There `toast.css` docks it at the window's bottom inline end, `--toast-inset` from the bottom, clear of the
  dialog's title and close button; its toasts still slide in from the inline end. It moves back to its place, and to
  the top, once the last modal closes, or is taken off the page.

```js
import {showToast} from '@ismailnakkar/ui-behaviours';

showToast(document.querySelector('#link-copied'));
```

A script that has only words (an upload's result, a bulk action's count) shows a toast with `toast(tone, message)`. It
clones the region's `<template data-toast-template="tone">` for that tone, writes the message as text (never as HTML),
adds the toast to the region, under any already there, and shows it as `showToast()` does. It returns the toast, which
is removed once it hides; it throws when the region has no template for the tone. Print a template per tone the
scripts use, each a toast with an empty message, the app's icon and close button in it:

```html
<div data-toasts>
    <template data-toast-template="success">
        <div data-toast data-tone="success">
            <span data-toast-icon aria-hidden="true"><svg>…</svg></span>
            <p role="status"></p>
            <button type="button" data-dismiss aria-label="Close"><svg>…</svg></button>
        </div>
    </template>
</div>
```

```js
import {toast} from '@ismailnakkar/ui-behaviours';

toast('success', 'Uploaded 3 files.');
```

The toast stylesheet places the region and draws its toasts, stacked: at `--toast-width` on a wide screen, and across
the window but for `--toast-inset` on each side below `--toast-stretch-below`, a length in `px` that the root's font
size leaves alone (a phone layout that shrinks the root to 12px keeps it). In a modal dialog it sits `--toast-inset`
from the window's bottom in place of `--toast-top` from its top, at the same width. Import it once, from the page's
script or the app's CSS, and set the app's palette:

```js
import '@ismailnakkar/ui-behaviours/toast.css';
```

```css
@import '@ismailnakkar/ui-behaviours/toast.css' layer(components);

:root {
    --toast-top: 60px;
    --tone-success-color: #0f7b4a;
}
```

Custom properties theme it, on `:root`, or on a part of the app (an admin area's root, for a tighter look):

| Property | Default | Is |
|---|---|---|
| `--toast-top` | `1rem` | the region's distance from the window's top: the header's height and a gap; unused in a modal dialog |
| `--toast-inset` | `1rem` | its distance from the inline end, from the inline start below `--toast-stretch-below`, and from the window's bottom in a modal dialog |
| `--toast-width` | `24rem` | its width, never more than the window but for both insets |
| `--toast-stretch-below` | `640px` | the window width under which the region spans it but for both insets; a length (`0px` turns it off) |
| `--toast-gap` | `0.75rem` | the room between two stacked toasts |
| `--toast-z-index` | `1000` | its layer over the page |
| `--toast-background` | `#fff` | a toast's ground |
| `--toast-ink` | `#1c2130` | its text colour |
| `--toast-border` | `1px solid #e6e8ef` | its border |
| `--toast-radius` | `0.75rem` | its corners |
| `--toast-shadow` | `0 0.5rem 1.5rem rgb(20 24 40 / 0.12)` | its shadow |
| `--toast-padding` | `0.75rem` | the room inside it |
| `--toast-font-size` | `0.875rem` | its message's size |
| `--toast-line-height` | `1.5` | its message's line height |
| `--toast-font-weight` | `400` | its message's weight |
| `--toast-icon-size` | `2rem` | the icon's round box, the icon 60% of it |
| `--toast-close-size` | `2rem` | the close button's square, a target big enough to hit (WCAG 2.5.8 asks 24px) |
| `--toast-close-icon-size` | `1rem` | the close button's `<svg>` |
| `--toast-close-radius` | `50%` | the close button's corners |
| `--toast-close-background` | `transparent` | the close button's ground |
| `--toast-close-hover-background` | a 10% tint of its ink | its ground under the pointer |
| `--toast-close-ink` | `currentColor` (the toast's ink) | its icon's colour |
| `--tone-info-color` | `#1d4ed8` | an info's accent: its icon, on a 15% tint of it |
| `--tone-success-color` | `#15803d` | a success's accent |
| `--tone-warning-color` | `#b45309` | a warning's accent |
| `--tone-danger-color` | `#b91c1c` | a danger's accent |
| `--tone-color` | the tone's accent | set on each toast from its `data-tone`, for a rule of the app's to read: `[data-toast] > [role] { color: var(--tone-color); }` writes the message in it |

The four `--tone-*-color` are the [notices](#notices)' too, so the app sets its palette once. The region, the card and
the icon's box sit in `:where()`, at no specificity, so an app's rule on the same property wins. The parts an app's
element rules must not reach use plain attribute selectors, which outweigh a bare `p`, `button` or `svg` (Bootstrap's
paragraph margin, a global button fill): the message's margin and font, the close button's reset (its size, padding,
border, corners, ground and ink) and both icons' size. Every value they set comes from a custom property above, so the
app sets tokens, never a rule of its own against them. In a layered app, import it into a layer after the framework's
base, as the [disabled look](#disabled-look) is. A toast's `display: flex` holds only while it is not `hidden`; a
`display` of the app's own on a toast beats `hidden` (see [Styling](#styling)). Light colours only: a dark page sets its
own. The slide is the script's; the stylesheet moves nothing.

## Notices

A lasting state or requirement (verify your email, withdrawals on hold, an address mail cannot reach) is a notice
beside what it concerns, its fix a button or a link inside it. The notice stylesheet draws one: the tone's rail on the
inline start, the lead (its icon and the copy), and an action at the inline end that wraps under the lead where the two
do not fit (on a phone), where it and its controls fill the row. No script: a notice shows with the page and says
nothing of its own.

```html
<div data-notice data-tone="warning">
    <div data-notice-body>
        <div data-notice-lead>
            <span data-notice-icon aria-hidden="true"><svg>…</svg></span>
            <div data-notice-copy>
                <h3 data-notice-title>Verify your email</h3>
                <p>Verify your email address to request a withdrawal.</p>
            </div>
        </div>
        <div data-notice-action><a href="/email/verify">Send the link again</a></div>
    </div>
</div>
```

- `data-tone` is `info`, `success`, `warning` or `danger`, as a toast's.
- The icon is the app's, hidden from screen readers: the copy says it all. It sits in the lead beside the copy, on the
  copy's first line however tall the action beside them is. Leave the icon box out for a notice with no icon, and the
  action box for one with nothing to do.
- The copy holds the app's markup; its first and last child lose their outer margins, whatever the app's own `p` rule
  gives them. A title is the copy's first child, marked `data-notice-title`, in the heading level the page needs (or a
  `<p>`): it takes the copy's ink and line height, bolder, with a small gap under it, whatever the app's heading rules
  say.
- The action shrinks with the notice: on a phone it wraps under the lead, its controls (a form's button too) fill the
  row with their labels centred, and the labels wrap inside it rather than past the notice's edge.
- The rail is a strip inside the notice's 1px start edge, and the notice clips what overflows it, so the rail keeps to
  its rounded corners. A menu or a tooltip in a notice opens in the top layer (a popover or a dialog), or it is cut
  off at the notice's edge.
- A notice is no live region. One a script reveals, which is to be said, takes a `role="status"` of the app's
  (`role="alert"` for a danger).

```js
import '@ismailnakkar/ui-behaviours/notice.css';
```

| Property | Default | Is |
|---|---|---|
| `--notice-ink` | `#1c2130` | its text colour |
| `--notice-border-color` | `#e6e8ef` | every tone's border, all round, unless the tone sets its own |
| `--notice-rail-width` | `0.25rem` | the rail inside its inline start edge, in the tone's accent (`0` for none) |
| `--notice-radius` | `0.5rem` | its corners |
| `--notice-padding` | `0.875rem 1rem` | the room inside it |
| `--notice-gap` | `0.75rem` | the room between the icon, the copy and the action |
| `--notice-shadow` | `none` | its shadow, for a card look |
| `--notice-font-size` | `1rem` | its text's size |
| `--notice-line-height` | `1.5` | its text's line height |
| `--notice-icon-size` | `1.25rem` | the icon's size, in the tone's accent, centred on the copy's first line |
| `--notice-title-font-size` | `1em` | the title's size, the copy's by default |
| `--notice-title-font-weight` | `600` | the title's weight |
| `--notice-title-gap` | `0.25rem` | the room under the title |
| `--tone-info-color`, `--tone-success-color`, `--tone-warning-color`, `--tone-danger-color` | as [toasts](#toasts)' | each tone's accent |
| `--tone-info-background`, `--tone-success-background`, `--tone-warning-background`, `--tone-danger-background` | a 6% tint of the tone's accent on white | each tone's ground (`#fff` on all four for a card look) |
| `--tone-info-border`, `--tone-success-border`, `--tone-warning-border`, `--tone-danger-border` | `--notice-border-color` | each tone's border colour, all round |
| `--tone-color`, `--tone-background`, `--tone-border` | the tone's own | set on each notice from its `data-tone`, for a rule of the app's to read |

As in `toast.css`, the notice and its boxes sit in `:where()` (the rail weighs its `::before` alone), and the parts an
app's element rules must not reach use plain attribute selectors: the copy's outer margins, the title and the icon's
size, each set from a token above. A notice's `display: flex` holds only while it is not `hidden`.

## Range picker

A date range for a GET form: a button opens a native popover with the app's preset ranges beside a Cally
`<calendar-range>`, and the picks fill the form's `from` and `to` fields. Its own entry loads Cally:

```js
import {installRangePicker} from '@ismailnakkar/ui-behaviours/range-picker';

installRangePicker();
```

Call it after the page is parsed; a second call does nothing. For each picker already on the page it rewrites the
labels from the fields and moves the calendar to the end day. A picker added later works too, but keeps the server's
labels and view until its first pick.

It needs the browser's Popover API (Chrome 114, Safari 17, Firefox 125), which npm cannot check: without it the button
opens nothing and the box shows in place, where its radios and fields still submit.

### The markup

The classes are the [stylesheet](#styling-the-picker)'s, for an app that uses it.

```html
<form method="get" action="/reports">
    <div class="field">
        <button type="button" class="range-picker-button" popovertarget="report-range" data-range-state="preset">
            <svg aria-hidden="true">…</svg>
            <span data-range-name>Last 7 days</span>
            <span data-range-dates="compact">14 Nov – 20 Nov</span>
        </button>

        <div id="report-range" popover data-range-picker data-range-state="preset">
            <div class="range-picker-panel">
                <div class="range-picker-presets" role="radiogroup" aria-label="Range">
                    <label class="range-picker-preset"><input type="radio" name="range" value="today" data-range-preset="2026-11-20/2026-11-20"> Today</label>
                    <label class="range-picker-preset"><input type="radio" name="range" value="last7" data-range-preset="2026-11-14/2026-11-20" checked> Last 7 days</label>
                    <label class="range-picker-preset"><input type="radio" name="range" value="custom" data-range-custom> Custom range</label>
                </div>

                <calendar-range months="2" page-by="single" value="2026-11-14/2026-11-20" focused-date="2026-11-20"
                                min="2025-03-02" max="2026-11-20" today="2026-11-20" locale="en-GB" first-day-of-week="1">
                    <svg slot="previous" role="img" aria-label="Previous">…</svg>
                    <svg slot="next" role="img" aria-label="Next">…</svg>
                    <calendar-select-year slot="heading"><span slot="label">Year</span></calendar-select-year>
                    <div class="range-picker-months">
                        <calendar-month></calendar-month>
                        <calendar-month offset="1"></calendar-month>
                    </div>
                </calendar-range>
            </div>

            <div class="range-picker-foot">
                <p class="range-picker-summary" aria-live="polite">
                    <span class="when-preset"><b data-range-name>Last 7 days</b>, </span>
                    <span data-range-dates>14 Nov – 20 Nov 2026</span>
                    <span class="when-pending">– <span class="range-picker-pick-end">pick the end day</span></span>
                </p>
                <input type="hidden" name="from" value="2026-11-14" data-range-from>
                <input type="hidden" name="to" value="2026-11-20" data-range-to>
                <button type="button" popovertarget="report-range" popovertargetaction="hide">Set</button>
            </div>
        </div>
    </div>

    <button>Show</button>
</form>
```

Set only closes the popover, with the picks already in the fields: the form's own submit button runs it.

- **`data-range-picker`** marks the box holding the rest, a `popover` here. Its buttons are the elements whose
  `popovertarget` names its id.
- **`data-range-preset="from/to"`** on a preset's radio gives its days as `YYYY-MM-DD/YYYY-MM-DD`, the format of
  Cally's `value`; the server works them out, the package does no calendar maths. Picking it sets the calendar's
  `value` and moves its view so the two months end on the end day's, with keyboard focus on that day (this needs
  `page-by="single"`), then fills the fields and labels.
- **`data-range-custom`** on the Custom range radio: two days picked on the calendar check it and fill the fields.
  While only the start is picked, the picker shows that day alone, named as Custom range, and the radios, the fields and
  the buttons keep the range the form sends. Paging the calendar or changing its year or month only moves the view and
  keeps the pick; picking a radio, this one too, drops it.
- **`data-range-from` and `data-range-to`** on the two hidden fields the form sends, inside the picker.
- **`<calendar-range>`** is set up by the app: its months, `min`, `max`, `today`, `locale`, `page-by` and slots. The
  package sets only its `value`, `focusedDate` and `tentative`; the stylesheet styles its parts.
- **`data-range-name`**, in the picker or a button: the checked radio's label text.
- **`data-range-dates`**, in the picker or a button: each end by `Intl.DateTimeFormat` (day, short month) in the
  calendar's `locale`, else the page's `lang`, joined by a spaced en dash, with the year once when both ends share it
  ("14 Nov – 20 Nov 2026"), on both when not ("28 Dec 2025 – 3 Jan 2026"), and one day alone ("20 Nov 2026").
  `data-range-dates="compact"` leaves a shared year out ("14 Nov – 20 Nov"). Days that are no range (a field the
  server refused) keep their text.
- **`data-range-state`**: `preset` or `custom` for the checked radio, and on the picker `pending` while only the start
  is picked. The buttons show the range the form sends, so never `pending`.

Render the labels and the states on the server too: they are what shows before the script runs, and on a picker added
later until its first pick.

### Styling the picker

The stylesheet styles the button's layout and open look, the popover, the presets, Cally's parts and the state words.
Import it once, from the page's script or the app's CSS:

```js
import '@ismailnakkar/ui-behaviours/range-picker.css';
```

```css
@import '@ismailnakkar/ui-behaviours/range-picker.css' layer(components);
```

It is in no cascade layer, so it beats layered utility classes (Tailwind v4's) on the picker; the second form puts it in
the app's `components` layer, under its utilities.

It styles these, and nothing outside them:

| Selector | On |
|---|---|
| `.range-picker-button` | the button that opens the picker: the app draws the control (border, height, padding); the stylesheet lays out its icon, name and days, anchors the popover to it, and marks it while the popover is open. Put the popover after it in the same parent. |
| `[data-range-picker]` | the popover |
| `.range-picker-panel` | the presets beside the calendar |
| `.range-picker-presets`, `.range-picker-preset` | the radio group, and each preset's label around its radio |
| `.range-picker-months` | the calendar's months, inside `<calendar-range>` |
| `.range-picker-foot`, `.range-picker-summary`, `.range-picker-pick-end` | the row under the calendar, its summary line, and the "pick the end day" words in it |
| `.when-preset`, `.when-pending` | the words for each `data-range-state` |

It draws no icons: the app sizes the button's, the arrows' in Cally's `previous` and `next` slots and any in a preset,
and mirrors the arrows on a right-to-left page.

Under 56rem the presets turn into a row of chips over the calendar. From 64rem, where the browser has anchor
positioning (Chrome 129, Safari 26), the popover opens under its button toward the line's end, flipped where that runs
out of room and no taller than the room it opens into, so a short window scrolls it; under 64rem it is centred. A
second picker on the same page anchors to the last button.

Override these custom properties on `:root`, or on one picker and its button. The defaults sit in `:where(:root)`, so
any rule of yours wins; the ones defaulting to another property follow it.

| Property | Default | Styles |
|---|---|---|
| `--range-picker-text-color` | `#1c2130` | The popover's text, the days, the month and year, the summary's range name, and a custom range's days on the button |
| `--range-picker-muted-color` | `#687086` | The button's days and the summary |
| `--range-picker-preset-color` | `--range-picker-muted-color` | The presets |
| `--range-picker-preset-hover-background` | `--range-picker-hover-background` | A preset under the pointer |
| `--range-picker-arrow-color` | `--range-picker-muted-color` | Cally's previous and next buttons |
| `--range-picker-weekday-color` | `--range-picker-muted-color` | The weekday names |
| `--range-picker-background` | `#fff` | The popover, the arrows and the year select |
| `--range-picker-hover-background` | `#f4f6fb` | A day, an arrow and the year select under the pointer, and the button while the popover is open |
| `--range-picker-border-color` | `#e6e8ef` | The popover's border |
| `--range-picker-rule-color` | `--range-picker-border-color` | The rule beside the presets (under them as chips) and the one over the summary |
| `--range-picker-control-border-color` | `#cfd4df` | The arrows, the year select and the presets as chips |
| `--range-picker-accent-color` | `#3d5afe` | The picked preset's text, the range's two ends, today, the "pick the end day" words, focus rings, and the button's border while the popover is open |
| `--range-picker-accent-hover-color` | `#2f48d4` | The range's ends under the pointer: set it to the accent to keep them as they are |
| `--range-picker-on-accent-color` | `#fff` | The range's ends' text |
| `--range-picker-selected-background` | `#eef1ff` | The picked preset |
| `--range-picker-band-background` | `--range-picker-selected-background` | The days between the ends |
| `--range-picker-band-color` | `#2f48d4` | Their text |
| `--range-picker-radius` | `0.75rem` | The popover's corners |
| `--range-picker-control-radius` | `0.5rem` | The presets', the days', the arrows' and the year select's corners |
| `--range-picker-padding` | `1.25rem` | The popover's padding: set a smaller one under your phone width |

The weights and the text sizes are the stylesheet's: the popover's text is `0.875rem`, the year select's `1rem`, the
button's days `0.8125rem` and the weekday names `0.75rem`.

The colours are light; a dark page sets its own under its dark selector. The stylesheet uses no `light-dark()`:
Lightning CSS (in Vite and Tailwind v4) lowers it to variables it sets only where the same stylesheet declares
`color-scheme`.

Without the stylesheet, the app shows the words each state calls for itself:

```css
[data-range-state] .when-pending,
[data-range-state="custom"] .when-preset,
[data-range-state="pending"] .when-preset,
[data-range-state="custom"] > [data-range-name] {
    display: none;
}

[data-range-state="pending"] .when-pending {
    display: inline;
}
```

While `pending` the checked radio is still the range the form sends. To show Custom range as the one being picked,
style `[data-range-state="pending"] label:has([data-range-custom])` as checked, and the checked label as not, as the
stylesheet does.

### The picker's accessibility

- Label the radio group (`aria-label`) and the button (`aria-labelledby` on its field label and itself), and give the
  summary `aria-live="polite"`, so a pick is read out.
- Give Cally's previous and next slots an `aria-label`, and its year select a `label` slot.

## Passkeys and confirming

Before a form changes who gets into an account, or where its money goes, the server wants to know that it is still the
owner who sits there. This entry asks in a window on the page, by a passkey, an authenticator app, a recovery code or a
code by email, and then sends the form. It also adds passkeys and signs in with one. It needs
[`@laravel/passkeys`](https://www.npmjs.com/package/@laravel/passkeys), an optional peer dependency whose range npm
checks:

```bash
npm i @laravel/passkeys
```

```js
import {installUiBehaviours} from '@ismailnakkar/ui-behaviours';
import {installPasskeys} from '@ismailnakkar/ui-behaviours/passkeys';

installUiBehaviours();
installPasskeys();
```

Call both after the page is parsed, in any order; a second call does nothing. Forms and a window added later work too,
but for [`data-if-passkeys`](#data-if-passkeys), which is read on install. Load the entry only where a page has such a
form: `import()` it when `[data-needs-proof], [data-passkey]` matches.

The server decides everything: which ways an account has, whether a proof is still fresh, whether a code is right. The
script keeps no proof and no time. Without the script, without a window on the page, or when the server cannot be
asked, the form is sent as it is, and the server answers with a page of its own.

**The window is a convenience. The route itself must refuse a request without a proof**, as `curl` opens no window.

### `data-needs-proof="purpose"`

On a form, or on one of its submit buttons: the submit first asks the server whether a fresh proof is there, opens the
[window](#the-window) if not, and sends the form once the person has confirmed. The pressed button's attribute wins
over the form's. `data-confirm` asks before it, once.

```html
<form method="POST" action="/settings/address" data-needs-proof>…</form>
<form method="POST" action="/settings/payout-account" data-needs-proof="strong">…</form>
```

The value is a word of the server's, sent along as `?purpose=strong` with every request of the window, so the server can
offer fewer ways for it. It may be empty. The script reads nothing into it.

- The pressed button is [held](#holding-a-button) for `proof` until the form goes or the window is closed.
- Closing the window, by its cross, Escape, a click beside it or a script, drops what waited. What was typed in the form
  stays.
- One form waits at a time, the one sent last. Leaving the page drops it: a page back from the back-forward cache sends
  nothing by itself.
- The form is submitted twice in the page, before and after the window, so a `submit` listener of your own runs twice.
  The server gets it once.
- Not supported on a form with `method="get"` or `target="_blank"`, nor on a link: a page that needs a proof asks on a
  page of its own.

A page script that sends by itself asks with `withProof()`:

```js
import {post} from '@ismailnakkar/ui-behaviours';
import {withProof} from '@ismailnakkar/ui-behaviours/passkeys';

withProof('', () => post('/settings/api-keys', new FormData(form)));
```

### `data-passkey="use"`

On a `method="POST"` form: its submit opens the browser's own window, and sends what comes of it to the form's `action`
as JSON.

| Value | Does |
|---|---|
| `add` | makes a passkey. Its name is the form's field `name`, else `passkey` |
| `sign-in` | asks for a passkey and signs in |
| `confirm` | asks for a passkey as the proof, in the [window](#the-window) or on a page of its own |

- **`data-passkey-options="url"`**, on each of them: where the browser's question comes from.
- **`data-passkey-remember="id"`**, on a `sign-in` form: the checkbox whose tick goes along as `remember`, read after the
  browser's window.

```blade
<form method="POST" action="{{ route('passkeys.store') }}" data-needs-proof data-passkey="add"
      data-passkey-options="{{ route('passkeys.options') }}" data-if-passkeys="supported" hidden>
    @csrf
    <p role="alert" data-problem data-refused-text="{{ __('passkeys.refused') }}" data-exists-text="{{ __('passkeys.exists') }}"
       data-unanswered-text="{{ __('proof.unanswered') }}" data-cancelled-text="{{ __('passkeys.cancelled') }}"></p>
    <button>{{ __('passkeys.add') }}</button>
</form>
```

```blade
<form method="POST" action="{{ route('passkey-login.store') }}" data-passkey="sign-in"
      data-passkey-options="{{ route('passkey-login.options') }}" data-passkey-remember="remember" data-if-passkeys="supported" hidden>
    @csrf
    <p role="alert" data-problem data-refused-text="{{ __('passkeys.refused') }}" data-unanswered-text="{{ __('proof.unanswered') }}"></p>
    <button>{{ __('passkeys.sign_in') }}</button>
</form>
```

Afterwards the page follows the answer's `redirect`, else loads again; the button stays held for `passkey` until then. A
page back from the back-forward cache opens it again. One question is open at a time: another form's ends it.

A form with both attributes, as above, asks in the window first. Older Safari versions want a press right before a
passkey is made, which the window's own steps can use up: it then looks as if the person had closed the browser's
window. Print `data-cancelled-text` on an `add` form and ask for a second press, which works at once, as the proof is
fresh. Print the window on every page with such a form: only a script can add a passkey, so without the window there is no
page of the server's that takes over, and a refusal for want of a proof only loads the page again.

### `data-if-passkeys`

On any element, printed `hidden`: `data-if-passkeys="supported"` is shown on install where the browser has passkeys,
`data-if-passkeys="unsupported"` where it has none.

### `data-problem`

On an element in a form of the two kinds above or of the window: says what went wrong. Keep it in place, never
`hidden`, with `role="alert"`. It holds the app's words, and one that is missing says nothing:

| Attribute | Said when |
|---|---|
| `data-refused-text` | the passkey did not work |
| `data-unanswered-text` | no answer came, or an error of the server |
| `data-exists-text` | this device has a passkey already (`add` only) |
| `data-cancelled-text` | the person closed the browser's window; best left out, but for `add` |

A 403, a 409, a 422 and a 429 are said in the server's own words: the first of `errors`, else `message`. After a 401, a
419 or a 423 (signed out, a page too old, a second step owed), and after a 409 to a `sign-in` (signed in already, in
another tab), nothing is said and the page is loaded again. The English texts of `@laravel/passkeys` are never shown.

### The window

One per page, a native `<dialog>` outside every form and every other dialog. Its parts:

| Attribute | On | Does |
|---|---|---|
| `data-proof-window="url"` | the dialog | makes it the window; `url` answers [the state](#what-the-server-answers) |
| `data-proof-when="names"` | anything in it | shown only while one of the space-separated names holds, else `hidden` |
| `data-proof-use="way"` | a `type="button"` | changes to that way; shown only while the account has it, the browser can use it and it is not in use |
| `data-proof-address` | an element | gets the masked address as text: a `<bdi>` inside the translated sentence |
| `data-proof-code` | a form with `name="method"` and `name="code"` | sends a typed code to its `action` |
| `data-proof-mail` | a form | its `action` mails a code. Sent by the script when the window opens with `email` and no code is out |

The names for `data-proof-when` are the step, of which one holds at a time, and what became of the mail:

- `passkey`, `app`, `recovery_code`, `email`: the way in use. The window opens with the first one the browser can use.
- `unreachable`: only email is left, and the address takes no mail.
- `unsupported`: this browser can use none of the account's ways.
- `sending` or `sent`, beside `email`; neither after a mail that failed.

The dialog carries the step as `data-proof-step` too, for styles.

With the components of [`ismailnakkar/laravel-ui-behaviours`](https://github.com/ismailnakkar/laravel-ui-behaviours),
which pass the attributes through:

```blade
<x-ui-behaviours::dialog id="proof" data-proof-window="{{ route('proof.show') }}" aria-describedby="proof-text">
    <x-ui-behaviours::dialog-close aria-label="{{ __('general.close') }}">…</x-ui-behaviours::dialog-close>
    <span data-proof-when="passkey unsupported">…</span>
    <span data-proof-when="app" hidden>…</span>
    <x-ui-behaviours::dialog-title>{{ __('proof.title') }}</x-ui-behaviours::dialog-title>

    <div id="proof-text" role="status">
        <p data-proof-when="passkey">{{ __('proof.prompt.passkey') }}</p>
        <p data-proof-when="app" hidden>{{ __('proof.prompt.app') }}</p>
        <p data-proof-when="recovery_code" hidden>{{ __('proof.prompt.recovery_code') }}</p>
        <p data-proof-when="sending" hidden>{!! __('proof.sending', ['address' => '<bdi data-proof-address></bdi>']) !!}</p>
        <p data-proof-when="sent" hidden>{!! __('proof.sent', ['address' => '<bdi data-proof-address></bdi>']) !!}</p>
        <p data-proof-when="unreachable" hidden>{!! __('proof.unreachable', ['address' => '<bdi data-proof-address></bdi>']) !!}</p>
        <p data-proof-when="unsupported" hidden>{{ __('proof.unsupported') }}</p>
    </div>

    <form method="POST" action="{{ route('proof.passkey') }}" data-passkey="confirm"
          data-passkey-options="{{ route('proof.passkey.options') }}" data-proof-when="passkey">
        @csrf
        <p role="alert" data-problem data-refused-text="{{ __('proof.passkey_refused') }}" data-unanswered-text="{{ __('proof.unanswered') }}"></p>
        <button data-waiting-label="">{{ __('proof.use_passkey') }}</button>
    </form>

    <form method="POST" action="{{ route('proof.store') }}" data-proof-code data-proof-when="app" hidden>
        @csrf
        <input type="hidden" name="method" value="app">
        <label for="proof-app">{{ __('proof.label.app') }}</label>
        <input id="proof-app" name="code" required maxlength="64" inputmode="numeric" autocomplete="one-time-code" dir="ltr"
               aria-describedby="proof-app-problem">
        <p id="proof-app-problem" role="alert" data-problem data-unanswered-text="{{ __('proof.unanswered') }}"></p>
        <button data-waiting-label="">{{ __('proof.confirm') }}</button>
    </form>

    <form method="POST" action="{{ route('proof.store') }}" data-proof-code data-proof-when="recovery_code" hidden>
        @csrf
        <input type="hidden" name="method" value="recovery_code">
        <label for="proof-recovery-code">{{ __('proof.label.recovery_code') }}</label>
        <input id="proof-recovery-code" name="code" required maxlength="64" autocomplete="off" autocapitalize="none" spellcheck="false"
               dir="ltr" aria-describedby="proof-recovery-code-problem">
        <p id="proof-recovery-code-problem" role="alert" data-problem data-unanswered-text="{{ __('proof.unanswered') }}"></p>
        <button data-waiting-label="">{{ __('proof.confirm') }}</button>
    </form>

    <form method="POST" action="{{ route('proof.store') }}" data-proof-code data-proof-when="email" hidden>
        @csrf
        <input type="hidden" name="method" value="email">
        <label for="proof-email">{{ __('proof.label.email') }}</label>
        <input id="proof-email" name="code" required maxlength="64" inputmode="numeric" autocomplete="one-time-code" dir="ltr"
               aria-describedby="proof-email-problem">
        <p id="proof-email-problem" role="alert" data-problem data-unanswered-text="{{ __('proof.unanswered') }}"></p>
        <button data-waiting-label="">{{ __('proof.confirm') }}</button>
    </form>

    <form method="POST" action="{{ route('proof.code') }}" data-proof-mail data-proof-when="email" hidden>
        @csrf
        <button data-waiting-label="" data-countdown-words="{{ __('proof.send_again_in') }}">{{ __('proof.send_again') }}</button>
        <p role="alert" data-problem data-unanswered-text="{{ __('proof.unanswered') }}"></p>
    </form>

    <button type="button" data-proof-use="passkey" hidden>{{ __('proof.use.passkey') }}</button>
    <button type="button" data-proof-use="app" hidden>{{ __('proof.use.app') }}</button>
    <button type="button" data-proof-use="recovery_code" hidden>{{ __('proof.use.recovery_code') }}</button>

    <footer data-proof-when="passkey app">{{ __('proof.lost_device') }}</footer>
    <footer data-proof-when="recovery_code" hidden>{{ __('proof.no_codes_left') }}</footer>
    <footer data-proof-when="email" hidden>{{ __('proof.no_email') }}</footer>
</x-ui-behaviours::dialog>
```

Email has no `data-proof-use`: an account with another way is not offered it.

- A way without its form is not offered. So leave the passkey's out on a host where the browser has none: a passkey works
  only on the host it was made for, and below it.
- Leave room in `maxlength` for a recovery code and for what was copied around a code: what is longer is cut.
- It opens over the page or over another dialog, and the focus goes to the field, else to the main button, else to the
  window itself. For its first half second it takes no press, so the second click of a double click neither closes it
  nor presses anything in it.
- While one of its requests runs, the submit buttons of its other forms are held too. Another way can still be chosen: it
  ends the browser's question. A passkey that was already on its way to the server counts all the same.
- A wrong code empties the field, marks it `aria-invalid="true"` until the next typing and says why in the form's
  `data-problem`. A code that got no answer stays in the field.
- After a mail, its button [counts down](#counting-down-a-wait) the seconds until another one can be sent.
- Style `[hidden]` with `display: none` where a layout class would win over it, and for an `<svg>` with a
  `data-proof-when` of its own, which no browser hides by itself (see [Styling](#styling)).

A page of its own for the same question, for a browser without JavaScript, can hold the same forms. Outside the window
`data-proof-code` and `data-proof-mail` do nothing and the forms are sent as they are; `data-passkey="confirm"` follows
the answer's `redirect`.

### What the server answers

Every request is a Laravel AJAX request in the page's language, as [`post()`](#api) sends one. No answer is empty: a 204
counts as none. Every 403, 409, 422 and 429 needs a translated sentence.

| Request | Body | Answer |
|---|---|---|
| GET the window's `url` | | the state, below |
| POST a code | the form's fields: `_token`, `method`, `code` | `{"csrf_token": "…"}` |
| POST for a mail | the form's fields | `{"resend_in": 60}`, seconds |
| GET the options of a passkey | | `{"options": {…}}`, of WebAuthn |
| POST a passkey as the proof | `{"credential": {…}, "remember": false}` | `{"csrf_token": "…"}`, and `"redirect"` for a page of its own, which the window leaves alone |
| POST a passkey to add | `{"name": "…", "credential": {…}}` | `{}`, or `{"redirect": "…"}` |
| POST a passkey to sign in | `{"credential": {…}, "remember": true}` | `{"redirect": "…"}` |

```json
{
    "is_given": false,
    "methods": ["passkey", "app", "recovery_code"],
    "email": null
}
```

- **`is_given`**: a fresh proof is there, and the form goes at once. Count one that is about to end as over, or the form
  fails on its way.
- **`methods`**: the account's ways, strongest first. With none, the form goes and the server refuses it.
- **`email`**: with `"email"` among the methods
  `{"address": "j***@example.com", "is_reachable": true, "is_sent": false, "resend_in": 0}`, else `null`.
  `is_sent` says that a code is out and still works, `resend_in` the seconds until another can be sent.
- **`csrf_token`**: the token that holds after the proof. A server that starts a new session for it may have a new
  token; it is written into the page's `<meta name="csrf-token">` and every form's `_token`.

## API

| Import | Does |
|---|---|
| `installUiBehaviours()` | listens on the document for every behaviour above, opens the `data-open-on-load` dialogs, starts each [countdown](#counting-down-a-wait), shows each stepper at the step it opens at, focuses the page's [error summary](#data-focus-invalid), else its first refused field, else its `data-focus-invalid-fallback` message, moves the focus to the control a summary's link names, keeps each scrolling table's [scrollbar insets](#scrollbars), and shows the page's [toasts](#toasts), their region moved into each modal dialog while it is the topmost open one; later calls do nothing |
| `installSendHold()`, from `@ismailnakkar/ui-behaviours/send` | the [send hold](#sending-a-form) alone, with the page's hold boot (the guard, the [declared waits](#waiting-for-a-script)), for a page that runs no `installUiBehaviours()`; the entry installs nothing until called, and later calls do nothing |
| `hold(button, reason, {busy, label, waitingLabel, afterPress})`, `release(button, reason)`, `onceOpen(button, then)`, `claim(name)`, `declared(name, within)`, `say(words)`, from `@ismailnakkar/ui-behaviours/hold` | [hold a button](#holding-a-button) while something it waits for is pending and act once it really opens, [claim or find](#waiting-for-a-script) the buttons declared to wait for a script, and say a waiter's words in the status region; the entry installs nothing |
| `startCountdown(button, seconds)` | [counts](#counting-down-a-wait) `seconds` down on a button in its `data-countdown-words`, held for `cooldown` and claimed, and opens it at zero with a `ui-behaviours:countdown-end` event; returns nothing |
| `showToast(toast)` | [shows](#toasts) a toast printed `hidden` or added by a script: says its message, slides it in and hides a success or an info after 6 seconds on screen; returns nothing |
| `toast(tone, message)` | [shows](#toasts) a toast of a script's words, cloned from the region's `data-toast-template` for `tone` (`'info'`, `'success'`, `'warning'` or `'danger'`, the `ToastTone` type), its message as text; returns the toast, removed once it hides; throws when the region has no template for the tone |
| `post(url, body)` | `fetch()`es a `FormData` or `URLSearchParams` body to `url` as a POST that Laravel answers as an AJAX request; resolves to the `Response` |
| `installRangePicker()`, from `@ismailnakkar/ui-behaviours/range-picker` | listens on the document for range pickers and writes those already on the page; later calls do nothing |
| `installPasskeys()`, from `@ismailnakkar/ui-behaviours/passkeys` | listens for the forms that [ask for a passkey or wait for a proof](#passkeys-and-confirming) and for the page's window, and shows what fits the browser; needs `installUiBehaviours()`, before or after it; later calls do nothing |
| `withProof(purpose, action)`, from `@ismailnakkar/ui-behaviours/passkeys` | runs `action` once the server has a fresh [proof](#data-needs-proofpurpose) for `purpose` (`''` for none), asked for in the page's window; never when the person closes it, and at once on a page without one |
| `@ismailnakkar/ui-behaviours/range-picker.css` | the range picker's [stylesheet](#styling-the-picker) |
| `@ismailnakkar/ui-behaviours/scrollbar.css` | the `scrollbar` class's [stylesheet](#scrollbars) |
| `@ismailnakkar/ui-behaviours/spinner.css` | the [busy spinner](#busy-spinner)'s ring on `data-busy-by` |
| `@ismailnakkar/ui-behaviours/disabled.css` | the one [disabled look](#disabled-look) on a shut button |
| `@ismailnakkar/ui-behaviours/status.css` | hides the [status region](#status-region) from sight, never from screen readers |
| `@ismailnakkar/ui-behaviours/toast.css` | places the [toast](#toasts) region and draws its toasts |
| `@ismailnakkar/ui-behaviours/notice.css` | draws the [notices](#notices) |

`post()` serves a page script that sends a form itself. It sends `X-Requested-With: XMLHttpRequest` (so
`$request->ajax()` holds), `Accept: application/json` (so a refusal comes back as JSON: a 422 with the field errors, not
a redirect), the `<meta name="csrf-token" content="{{ csrf_token() }}">` token as `X-CSRF-TOKEN`, and the page's
`<html lang>` as `Accept-Language`, so a route with no language in its URL answers in the page's language. A page
without the meta tag sends the form's `@csrf` field instead; one without a `lang` sends the browser's language. Like
`fetch()`, it rejects only when the request fails: check `response.ok` or `response.status` for a refusal.

```js
import {post} from '@ismailnakkar/ui-behaviours';

const response = await post(form.action, new FormData(form));

if (response.status === 422) {
    showErrors((await response.json()).errors);
}
```

## Events

The package fires one of its own: `ui-behaviours:countdown-end`, a plain bubbling `Event` on a button whose
[countdown](#counting-down-a-wait) reached zero. A dialog's native `close` fires when a close button or the backdrop
closes it, a `data-dropdown`'s native `toggle` when it closes, the range picker's radios fire the native `change`, and a
`data-submit-on-change` field's form the native `submit`. Cally's `change` and `rangestart` do not bubble: listen to
them in the capture phase, as the package does.

## Testing

The listeners need a DOM, so run your app's tests in happy-dom or jsdom (Vitest: `environment: 'happy-dom'`). They sit
on the document and outlive a test's markup: install them once per test file (`beforeAll`).

jsdom has no `ResizeObserver`, which the [scrollbar insets](#scrollbars) use: stub one before installing
(`vi.stubGlobal('ResizeObserver', class { observe() {} })`).

happy-dom and jsdom cannot run Cally. For the range picker, mock it, and define a `calendar-range` of your own that
holds `value`, `focusedDate` and `tentative`, and dispatches Cally's events, not bubbling: `change` once `value` holds
both days, `rangestart` with the start day as a `Date` in `detail`.

```js
vi.mock('cally', () => ({}));

customElements.define('calendar-range', class extends HTMLElement {
    value = '';
    focusedDate = undefined;
    tentative = '';
});
```

For [passkeys and confirming](#passkeys-and-confirming), stub what the browser would do: `PublicKeyCredential` (a
function: its being there means support), `navigator.credentials` with a `get()` and a `create()` of your own, and
`fetch`. With fake timers, `await vi.advanceTimersByTimeAsync(…)` after a press: a stopped form waits a task before the
server is asked. The window takes no press in its first half second: advance 500ms before pressing in it, and wait as
long in a browser test. A browser test signs in with Chrome's virtual authenticator.

A dismissed banner hides once its 150ms fade ends: wait for it (`vi.waitFor`), or stub `matchMedia` to match
`(prefers-reduced-motion: reduce)` so it hides at once. A test of a script that calls `post()` stubs `fetch`
(`vi.stubGlobal('fetch', …)`).

A [toast](#toasts) on the page is said 250ms after install, or after `showToast()`, its message empty till then, and a
success or an info hides 6 seconds later: with fake timers, `vi.advanceTimersByTime(250)` before checking its message,
then `(6000)` for it to hide. It hides at once under reduced motion (stub `matchMedia` as above), else once its 200ms
slide ends, `inert` meanwhile. Dispatch `pointerenter` and `pointerleave` on it, or move the focus in and out, to pause
and resume it. A toast built by `toast()` is removed as it hides: check `isConnected`. The region follows modal dialogs
through a `MutationObserver`, after the call that opened or closed one (`await vi.advanceTimersByTimeAsync(0)`).
happy-dom matches no `:modal` and has no popovers, so there the region stays in its place unless the test makes a
dialog match `:modal`.

A test that opens a dialog by its [`data-show-modal`](#data-show-modalid) button and then sends a form in it waits half
a second between the two, in a browser test as well, or moves the clock (`vi.useFakeTimers()` before it opens the
dialog, then `vi.advanceTimersByTime(500)`).

The send hold holds a form's buttons one task after the submit, and lets a `data-submit-keeps-page` send go 5 seconds
later: with fake timers, send the form (`requestSubmit(button)`, or dispatch a bubbling `SubmitEvent` with its
`submitter`), then `await vi.advanceTimersByTimeAsync(0)` before checking that the buttons are shut, `(1000)` more
before checking the pressed one's ring and words, and `(5000)` for the let-go. A page script's `afterPress` hold takes
the same `(1000)`. A happy-dom or jsdom click, and any `element.click()`, is not the visitor's (only a browser makes a
trusted one), so there the second counts from the first after-press hold; a browser-mode test's click is trusted and
counts from the click. Check `aria-disabled="true"` (native `disabled` where the test installed nothing), the reasons in
`data-held-by`, `data-busy-by` and `data-label-by`, and the pressed button's text (the waiting words, with
`data-waiting-label` on the test's `<html>`, form or button), not a style.

The [declared waits](#waiting-for-a-script) are taken up when the page boots, or by the first `claim()`, and the
unclaimed ones let go 5 seconds later: with fake timers, `vi.advanceTimersByTime(5000)` for the let-go. Put the markup
in place before installing. happy-dom keeps image buttons in `form.elements` and does not apply a disabled `<fieldset>`
to `:disabled`, as a browser would; the package does not rely on either.

A [countdown](#counting-down-a-wait) starts as the page boots and ticks on the timers: with fake timers (which fake
`performance.now()` too), put its markup in place, install, then `vi.advanceTimersByTime(1000)` a tick, and its
seconds for the button to open. `startCountdown()` ticks the same way. `:time` is written by the test runner's `Intl`:
French keeps a number with its unit by a no-break space (`5\u00A0secondes`).

A stepper needs nothing more: happy-dom and jsdom check `required` fields and send a form with `requestSubmit()`. To
test one opening on load, put its markup in place before installing, in a test file of its own or after
`vi.resetModules()` with a fresh `import()`.

A [refused field](#data-focus-invalid) is focused on install, the same way: markup first. happy-dom matches no
`:modal`, so there an open modal does not keep the field from the focus. Its `checkVisibility()` reads `display`,
`visibility` and `opacity` but not a browser's `[hidden]` rule, so hide a field in a test with `style="display: none"`.
A `data-error-summary`, and a `data-focus-invalid-fallback` message when no summary or refused field takes the focus,
are focused the same way: check `document.activeElement`.

Run this package's suite with `npm test`: oxlint, the type check, then Vitest. The package is written in TypeScript and
`npm run build` compiles it, with its declarations, into `dist/`, the only folder it publishes.

## Upgrading

### From 5.7

- New and opt-in: [passkeys and confirming](#passkeys-and-confirming), `@ismailnakkar/ui-behaviours/passkeys`. Nothing
  to change on a page without it.
- It needs `@laravel/passkeys` `^0.4.2`, an optional peer: install it only for this entry.
- Call `installPasskeys()` beside `installUiBehaviours()`, and print the window once per page, outside forms and dialogs.
- A form that waits for a proof is submitted twice in the page: listeners of its own run twice. The server gets it once.
- A fix: a button showing waiting words kept its idle width in pixels when a phone was turned upright meanwhile, and
  made the page wider than the screen until the wait was over. The width is now dropped once the page gets narrower.
  Nothing to change; a hand-written copy of [the hold protocol](#the-hold-protocol) should drop it too.
- A fix: [`data-show-if`](#data-show-ifnamevalue-and-data-clear-onname) sets the `hidden` attribute on an `<svg>` too,
  where it did nothing before. The page needs a rule that hides one (see [Styling](#styling)).
- Require `^5.8.0` to rely on them.

### From 5.6

- [Notices](#notices): the icon and the copy now sit together in a `data-notice-lead` inside `data-notice-body`, so
  the icon stays on the copy's first line beside a taller action, where it sat above it before. Wrap them in
  `<div data-notice-lead>`, as the README's markup shows; `ismailnakkar/laravel-ui-behaviours` `^5.0.0` prints it in
  `<x-ui-behaviours::notice>`. Markup without one keeps the icon beside the body, as before.
- The rail is now drawn inside the box: a straight strip in the tone's accent inside a 1px start edge in the tone's
  border colour, clipped by the notice's rounded corners, rather than a thick start border bent round them. The
  content keeps its inset. The notice clips what overflows it (`overflow: clip`): a menu or a tooltip in one opens in
  the top layer.
- On a row of its own (a phone) the action and its controls fill the row, a button in a form among them, their labels
  centred, where they stopped at their own width.
- A fix: on a page without `performance` (null in a slice of hardened Firefox builds), every behaviour that times by
  it threw: a form's pressed button stayed open to a second press, the press that opened a dialog could send its
  form, a printed countdown stopped `installUiBehaviours()` before the behaviours after it, and a success or an info
  toast never hid. They now time by `Date.now()` there, and by the monotonic `performance.now()` wherever it
  exists, as before. Nothing to change.
- Require `^5.7.0` to rely on the notice's lead and rail, `^5.6.1` for the fix.

### From 5.5

- [Toasts](#toasts), new and opt-in: `data-toast` cards in a `data-toasts` region, said and slid in on install, a
  success or an info hidden after 6 seconds on screen (paused on hover and focus), with `showToast()` for a toast a
  script shows, `toast(tone, message)` for one of a script's words cloned from the region's `data-toast-template`, and
  `toast.css` to place and draw them, across a phone's width below `--toast-stretch-below`. While a modal dialog is
  open the region lives in it, over it in the top layer, at the window's bottom inline end, clear of the dialog's title
  and close button. A `data-dismiss` button in a toast slides it out; every other
  banner still fades. Nothing changes on a page without one.
- [Notices](#notices), new: `notice.css` draws a `data-notice`, a `data-notice-title` in its copy, and per-tone
  grounds and borders (`--tone-*-background`, `--tone-*-border`). No script.
- Both stylesheets theme every part by custom properties, so an app sets tokens and writes no rule against them: the
  toast's message and close button and the notice's copy margins and title outweigh an app's bare `p`, `h3`, `button`
  or `svg` rule.
- A fix: a [`data-focus-proxy`](#data-focus-invalid) element that is transparent itself (`opacity: 0`) takes the focus,
  on install and from a summary's link, where 5.5.0 skipped it: a Tom Select with its one choice made keeps its typing
  input so until it has the focus. A proxy that is hidden, inside a transparent element, disabled or `inert` is still
  skipped, as is a transparent refused field with no proxy. Nothing to change in markup; drop a style that kept the
  proxy opaque for this, such as `.input-hidden .ts-control > input { opacity: 1; }`.
- Require `^5.6.0` to rely on the toasts and notices, `^5.5.1` for the fix.

### From 5.4

- [`data-focus-proxy="id"`](#data-focus-invalid), new and opt-in: on a control a widget hides (a rich-text or code
  editor's textarea, a Tom Select's select) under `data-focus-invalid`, it names the visible element that takes the
  focus for it, when the control is the first refused field on install and when a summary's link names it; the proxy
  is centred. A missing, hidden or unfocusable proxy leaves the control as before. Nothing to change on a page without
  it.
- Require `^5.5.0` to rely on the proxy.

### From 5.3

- [`data-error-summary`](#data-focus-invalid), new: under `data-focus-invalid`, an error summary (laravel-form-fields'
  `<x-form-fields::error-summary>`) takes the focus on install before the first refused field, GOV.UK's pattern, and a
  click on one of its links focuses and centres the control it names (a refused radio group's checked, else first
  enabled, radio; the group centred). A summary inside a `<dialog>` is the dialog's: give it `autofocus`. Nothing to change on a
  page without a summary: the first refused field, else `data-focus-invalid-fallback`, still takes the focus.
- Require `^5.4.0` to rely on the summary.

### From 5.2

- [`data-focus-invalid-fallback`](#data-focus-invalid), new and opt-in: on an error message under
  `data-focus-invalid`, it takes the focus on install when no refused field does (none is refused, or none takes the
  focus), given `tabindex="-1"` if it has none. A refused field still always wins. Nothing to change unless you want
  the fallback: mark the page's field-less error message.
- The package is written in TypeScript and published compiled, in `dist/`, with generated declarations: the entries
  (`.`, `./hold`, `./send`, `./range-picker` and the five stylesheets) and their types are unchanged. Nothing to change.
- A fix: [`data-focus-invalid`](#data-focus-invalid) skips a hidden refused field (one a code or rich-text editor
  replaced, a hidden file input) for the next one seen, where 5.2.0 stopped at it and focused nothing a person could
  see. Nothing to change in markup.
- A fix: a refused radio group (a `<fieldset>` or `role="radiogroup"`) gives the focus to its checked radio, else its
  first enabled one, where 5.2.0 focused the group, which takes no focus; a refused field that takes no focus (a
  disabled one, a group with no enabled radio) is skipped for the next. Nothing to change in markup.
- Require `^5.3.0` to rely on the fallback, `^5.2.1` for the fixes.

### From 5.1

- [`data-focus-invalid`](#data-focus-invalid), new and opt-in: on `<body>` or a form, the first `aria-invalid="true"`
  field outside a dialog takes the focus on install, centred. It replaces an app's own pick of the refused field to
  `autofocus`: drop that `autofocus` where the attribute is set. Nothing changes without it.
- Require `^5.2.0` to rely on it.

### From 5.0

- [`data-autoselect`](#data-autoselect) selects its field's text on any focus, a script's included, not on a click
  alone: a dialog that reopens on a refused save with the field focused has its text selected, so typing replaces it.
  A window or tab coming back to the field leaves its text as it was. Its mouseup is cancelled. Nothing to change in
  markup.
- Require `^5.1.0` to rely on it.

### From 4.0

- A [countdown](#counting-down-a-wait)'s `:time` is said as laravel-length-of-time says a wait, as the first paint
  laravel-ui-behaviours `^4.0.0` prints is: its two largest units joined by the language's "and"
  (`1 minute and 58 seconds`, where 4.0 wrote `1 minute, 58 seconds`), rounded up at the second unit (3,661 seconds
  are `1 hour and 2 minutes`, where 4.0 wrote `1 hour, 1 minute, 1 second`), in days at most, and in words in every
  browser (4.0 wrote digits, `1:01:01`, without `Intl.DurationFormat`). Nothing to change in markup; update a test that
  pins the old words.
- Waiting words carry no ellipsis (`Loading`, not `Loading…`), as [Holding a button](#holding-a-button) now says: the
  ring shows the wait. Drop the `…` from the app's `data-waiting-label` words and from the words printed for the first
  paint. The package writes no words, so nothing else changes.
- An app on `@ismailnakkar/visit-ladder` or laravel-captcha's widget needs visit-ladder `^0.12.0` and laravel-captcha
  `^0.12.3` first: their earlier releases peer on `^4.0.0` at most, and npm refuses the install.
- Require `^5.0.0`.

### From 3.1

- A [countdown](#counting-down-a-wait)'s words take `:time` alone, the time left written out in the page's language
  (`data-countdown-locale` for another): `:seconds` is no longer filled, and shows as written. Move every translation
  of the words, and of the label printed for the first paint (laravel-ui-behaviours `^3.0.0` fills `:time` there), from
  `:seconds` to `:time`, and drop the app's own minutes-and-seconds wording:
  `'Resend in :seconds s'` becomes `'Resend in :time'`.
- New: `startCountdown(button, seconds)` starts a countdown from a page script, and every countdown fires
  `ui-behaviours:countdown-end` on its button at zero: a page script that counts a wait down itself can move to them.
- An app on `@ismailnakkar/visit-ladder` or laravel-captcha's widget needs visit-ladder `^0.9.2` and laravel-captcha
  `^0.12.1` first: their earlier releases peer on `^2.0.0 || ^3.0.0` only, and npm refuses the install.
- Require `^4.0.0`.

### From 3.0

- New: [`status.css`](#status-region) hides the `[data-hold-status]` region from sight. Nothing to change; an app that
  hides the region with its own class or rule may import it, print the region bare and drop its own.
- The [range picker](#range-picker) accepts Cally 0.10.1 or a later 0.10 release beside 0.9.
- Require `^3.1.0` to use either.

### From 2.1

- `copyText()` is no longer exported: copy through a `data-copy` button, or call `navigator.clipboard.writeText()`
  in the page's own script.
- `release()` takes no `{say}` option: `release(button, reason, {say: words})` becomes `release(button, reason)`
  then `onceOpen(button, () => say(words))`, from the same `@ismailnakkar/ui-behaviours/hold`; unlike `{say}`, that
  speaks even when `reason` did not hold the button.
- The [range picker](#styling-the-picker)'s shut days and arrows read `--disabled-opacity` directly:
  `--range-picker-disabled-opacity` is gone; an app that set it dims through `--disabled-opacity`, the one disabled
  value.
- An app on `@ismailnakkar/visit-ladder` or laravel-captcha's widget needs visit-ladder `^0.9.0` and laravel-captcha
  `^0.11.0` first: their earlier releases peer on `^2.0.0` only, and npm refuses the install.
- Require `^3.0.0`.

### From 2.0

- New: the [countdown](#counting-down-a-wait). A button printed `disabled data-wait-for="cooldown"` with
  `data-countdown-seconds` and `data-countdown-words` counts its wait down and opens at zero; delete the app's own
  countdown script and move its seconds and words to these attributes. A `cooldown` button without
  `data-countdown-seconds` is untouched.
- Require `^2.1.0` to use it.

### From 1.1

- `hold()`'s `words` option is renamed `waitingLabel`, after the `data-waiting-label` it shows: `{words: true}`
  becomes `{waitingLabel: true}`.
- The [send hold](#sending-a-form) marks the pressed button busy (`data-busy-by="sending"`): it is shut at once with
  its own label, and a second later shows the [busy spinner](#busy-spinner)'s ring and its waiting words together, so
  a send answered within the second shows neither; the other submit buttons are only shut, as before. Import
  `spinner.css` in every layout that sends a form. A rule of the app's on `[data-busy-by]` written for a check before
  the first press now applies to a pressed button too: review it. A page or form with no waiting words, or an empty
  `data-waiting-label=""` (no longer a way to keep a button's own waiting look), shows the ring beside the pressed
  button's own label. A form whose button is an `<input>` shows its words without the ring (an `<input>` has no
  `::before`): make it a `<button>`.
- New: `hold()` takes `afterPress: true` for a wait a press started (a request, an upload, a report): shut at once with
  its own label, the ring and the words a second after the press. Pass it with `busy: true` and the words in every page
  script's hold after a press, so the words never show without the ring and a quick answer never flickers. The second
  is counted once per press, from the visitor's click the page's boot notes, so a wait handed over within one press (a
  tracker's report, then the send) never starts it again. A `data-confirm` send counts it from the confirm's OK.
- New: [`disabled.css`](#disabled-look), the one disabled look (the button's own colours dimmed by `--disabled-opacity`,
  default `0.6`, and the not-allowed cursor) on `:disabled` and `[aria-disabled="true"]`. Optional: import it and
  delete the app's own opacity and cursor lines, mark any other control that takes the look `data-disabled-look`, keep
  the app's hover guards, and guard any resting `cursor: pointer` (see [Disabled look](#disabled-look)).
- The ring no longer waits a second of its own: a check before the press (a captcha loading, an ad-block check) rings
  at once beside its words. The only wait left is a press's second, in the hold (`afterPress`).
- The last release opens the button before its label comes back, so a label swap that throws leaves it open.
- A button that waits from its first paint may be printed in its waiting look (`data-busy-by`, `data-label-by`, the
  words and `<template data-idle-label>`; see [Waiting for a script](#waiting-for-a-script)): this was already the
  protocol, now spelled out and conformance-tested.
- The [range picker](#styling-the-picker)'s shut days and arrows take the app's one disabled look: their own colours
  dimmed by `--range-picker-disabled-opacity` (default: the app's `--disabled-opacity`, else `0.6`), a not-allowed
  cursor, no hover. Remove `--range-picker-disabled-color`, `--range-picker-disabled-band-background`,
  `--range-picker-disabled-band-color`, `--range-picker-disabled-end-background` and
  `--range-picker-disabled-end-color`.
- The [hold protocol](#the-hold-protocol) only grew (the printed look above): a hand-written copy needs no update.
- Require `^2.0.0`.

### From 1.0

- New in `@ismailnakkar/ui-behaviours/hold`: `say(words)` says a waiter's words in the `data-hold-status` region,
  `release(button, reason, {say})` says them once the button is open, `onceOpen(button, then)` runs `then` once it is,
  and `declared(name, within)` finds the buttons declared to wait for `name`, held or not. A script that wrote the
  region itself, watched `data-held-by` for the button to open, or looked its buttons up by a `data-wait-for` selector
  can call these instead.
- A hold that shows words keeps the button's idle width: an inline `min-inline-size` while the words show, cleared when
  its label comes back. Drop any width CSS you wrote so the words would not shift the layout, and move a button's own
  inline `min-inline-size` into the stylesheet. A hand-written copy of the protocol sets and clears it the same way.
- Require `^1.1.0` where you use them.

### From 0.16

1.0 freezes the [hold protocol](#the-hold-protocol): from here it only grows.

- A held button on a page that runs `installUiBehaviours()` or `installSendHold()` is shut by `aria-disabled="true"` and
  the guard, no longer by `disabled`: style `[aria-disabled="true"]` beside `:disabled`, at a readable contrast, and
  change any selector or test that looks for a held button's `:disabled` or `.disabled`. A page that installs neither
  keeps native `disabled`.
- The ring is drawn from `data-busy-by`, a second after it appears; `aria-busy` is no longer written. Drop
  `aria-busy="true"` from printed buttons and from any rule of your own that reads it.
- `waitsToOpen()` and the `data-opened` mark are gone. A button that waits for a script before its first press is
  printed `disabled autocomplete="off" data-wait-for="name …"`, and the script takes it with `claim(name)` (see
  [Waiting for a script](#waiting-for-a-script)) in place of its own lookup and `waitsToOpen()`; a name it never claims
  lets go 5 seconds after the page's boot. Replace a printed `data-held-by="name"` with `data-wait-for="name"` where
  the name's script claims it.
- A held button keeps its focus, so the focus return on release is gone, and `hold()` no longer writes
  `autocomplete="off"`: print it with a server-printed `disabled`.
- `data-submit-once`, ignored since 0.12, is no longer documented: remove it from your forms.
- New: a declared wait with words says them in the layout's `role="status"` `data-hold-status` region; print one in
  every layout. A press's own wait (the send hold, a report) says nothing there.
- A script that writes the protocol by hand, or bundles an older `hold()`, follows the new rules: the block by
  `data-hold-guard`, the ring by `data-busy-by` alone, no `data-opened`.
- Require `^1.0.0`.

### From 0.15

- `heldBy()` is gone from `@ismailnakkar/ui-behaviours/hold`. A script that read the reasons to decide whether to join a
  wait calls `waitsToOpen(button)` instead (held, and not open since the page loaded); one that needs the reasons reads
  `data-held-by`.
- New: `hold(button, reason, {words: true})` shows the page's waiting words (the closest `data-waiting-label`), so a
  script drops its own lookup; and the hold protocol's `data-opened` mark, read by `waitsToOpen()`. A script that writes
  the protocol by hand, or bundles an older `hold()`, writes `data-opened` by the protocol's rule; until it does, a
  button only it opened and holds again reads as still in its first wait.
- Switch a script to `waitsToOpen()` last. A button an older `hold()` opened and held again after its press reads as a
  first wait, so the script would join that hold and close the button the press is waiting to click again. Move every
  other waiter on its pages to `^0.16.0` first (a script that bundles `hold()`, the app's own bundle for the send hold),
  deploy them, and let cached copies of them expire.
- Require `^0.16.0` where you pass `words` or call `waitsToOpen()`.

### From 0.14

- Nothing breaks. New: `heldBy(button)` from `@ismailnakkar/ui-behaviours/hold` returns the reasons holding a button;
  a script that read `data-held-by` by hand to ask that can call it instead.
- Require `^0.15.0` where you call `heldBy()`.

### From 0.13

- `hold()` is quiet by default: no ring unless `{busy: true}`. Pass `busy: true` where a button waits on a check
  before its first press (an ad-block check, a captcha loading); a hold that relied on the old default ring now
  disables quietly.
- The send hold rings no more: every submit button is held quietly, and the pressed one (the first, for a send with no
  button) shows the closest `data-waiting-label`'s words in place of its label until the send lets go. Print
  `data-waiting-label="{{ __('Loading') }}"` on `<html>` in every layout, and on a form or button whose send says
  something particular; without one, the button keeps its label. Drop the app's own waiting look on a sending button
  (a label swapped on `[data-held-by~="sending"]`, which the words now replace; a cursor or gap kept for its ring), and
  `spinner.css` where no button rings any more.
- New: `hold(button, reason, {label})` shows waiting words, and the [hold protocol](#the-hold-protocol) grows
  `data-label-by`, `<template data-idle-label>` and an input's `data-idle-label`. A script that writes the protocol by
  hand follows those rules for its words, so its idle label and another waiter's never overwrite each other.
- Require `^0.14.0`.

### From 0.12

- `hold()` and `release()` come only from `@ismailnakkar/ui-behaviours/hold`: change an import from the root.
- `isHeld()` is no longer exported: nothing outside the package used it. A script of yours that asked it reads
  `data-held-by` instead.
- `data-no-submit-hold` is gone: mark a send whose answer may keep the page (a download) with the new
  `data-submit-keeps-page`, which holds it as usual and lets go after 5 seconds. A script that sends a form itself
  cancels the submit and is let go by itself. visit-ladder 0.5 no longer holds its form's send, so print the attribute
  on a ladder form whose last press may keep the page.
- A form a script sends with no button now rings its first submit button, where all were held quietly.
- New: `installSendHold()` from `@ismailnakkar/ui-behaviours/send`, the send hold alone for a page with a bundle of its
  own (a link page running the visit ladder).
- Fixed: a field named `method` or `target` no longer hides what the form does from the send's hold; a Cmd, Ctrl or
  Shift press on a button's icon or label is left alone like one on the button.
- Require `^0.13.0`.

### From 0.11

- Every form now gets what `data-submit-once` gave (a second submit refused, GET forms excepted), and more: one task
  after the submit its submit buttons are disabled (the pressed one with the ring), and enabled again on a
  back-forward-cache return. Give every submit button a visible `:disabled` style. Mark `data-no-submit-hold` on a form
  whose answer keeps the page (a file download), or it stays held until a reload, and on a form a script of yours holds
  itself. A form a script sends with `post()` after cancelling the submit is let go by itself. `data-submit-once` can
  go; it changes nothing.
- A `[data-step-submit]` button of type `submit` (`form="…"` when outside the form) is now the stepper's submitter, so
  it gets the ring.
- New: [`hold()` and `release()`](#holding-a-button). Move every script that writes `disabled` and `aria-busy` on a
  waiting button to them. Require `^0.12.0`.

### From 0.10

- Nothing breaks. `data-submit-once` now also marks the pressed button `aria-busy="true"` while its form sends, so a
  rule of the app's on `[aria-busy]` (a fade, a cursor) now applies to it too: check those. Import the new
  [busy spinner](#busy-spinner) stylesheet for the ring, and drop the app's own `[data-submitting]` button styles.
  Require `^0.11.0`.
- From 0.10.1 or older: [`data-show-modal`](#data-show-modalid) now keeps the press that opens a dialog from also
  sending a form in it: a script of your own that did this can go, with its markup. A test that opens a dialog by its
  button and sends its form at once waits half a second first.

### From 0.9

0.10.0 was tagged but never published: go straight to 0.10.1, which this describes.

`installUiBehaviours()` now sets `--scrollbar-track-inset-top` and `--scrollbar-track-inset-bottom` itself, inline on
the box of each table whose head or foot sticks, from their measured heights: delete the heights your stylesheet set.
Its inline values win over a stylesheet's.

Each `.scrollbar` box starts both insets at `0px`: set any of your own on the scrolling box itself, as nothing on an
ancestor or `:root` reaches a bar any more.

jsdom has no `ResizeObserver`, which the measuring uses: a test that installs under jsdom stubs one first
(`vi.stubGlobal('ResizeObserver', class { observe() {} })`).

From 0.9.0: nothing changes for a page whose track is `transparent`, the default. With a track colour set, the bar's
column beside a sticky head or foot shows it too, instead of the box's background (0.9.1).

### From 0.8

Nothing changes for a page on 0.8. The scrollbar stylesheet reads two new properties, `--scrollbar-track-inset-top` and
`--scrollbar-track-inset-bottom` (both `0px`), to keep a sticky table head and foot clear of the bar.

### From 0.7

Nothing changes for a page on 0.7. The new [scrollbar stylesheet](#scrollbars) is opt-in: a page that never imports it
looks the same.

From 0.7.0: nothing changes either. `<main>` and a stepper's headings no longer need `tabindex="-1"` in the markup
for the package to focus them: it sets one where there is none. A page may delete its own; leaving it changes nothing.

### From 0.6

The package now acts on `data-dismiss` and `details[data-dropdown]`. A page without either works as before; one with
them:

- Remove any script of your own for either attribute, or both run (a banner faded twice).
- A `data-dismiss` that another script reads, such as Bootstrap 4's `data-dismiss="modal"`, now also hides its button's
  parent: give that script an attribute of its own (Bootstrap 5's `data-bs-dismiss`).
- A dismissed banner is `hidden`, not removed: a test that checked it was gone checks `hidden`, and a `display` of
  your own on the banner needs `[hidden] { display: none !important; }` to lose to it (see [Styling](#styling)).

### From 0.5

Steppers go by order and name, never by number:

- `data-step="1"`, `"2"`, … become `data-step`, or `data-step="name"` for a step that `data-open-at-step` points at.
- `data-open-at-step` takes that name: `data-open-at-step="2"` opens nothing now.
- `data-step-mark="n"` becomes `data-step-mark`, one per step in the same order.
- `data-step-label="n"` is gone: one `data-step-progress="Step :step of :steps"` element replaces the labels.

### From 0.4

- The stylesheet no longer reads `--range-picker-shadow`, `--range-picker-font-size`, `--range-picker-window-gap`,
  `--range-picker-offset`, `--range-picker-anchored-max-height`, `--range-picker-position-try-order`,
  `--range-picker-day-size`, `--range-picker-preset-height`, `--range-picker-chip-height`,
  `--range-picker-preset-hover-color` or `--range-picker-arrow-hover-color`: it draws their old defaults. A page that
  set one gets the default instead.

### From 0.3

Nothing changes for a page on 0.3: copy buttons without `data-copy-status` and radios work as before, a select or a
checkbox changes nothing unless a `data-show-if` names its field, and only a field marked `data-submit-on-change`
submits.

### From 0.2

Nothing changes for a page on 0.2: the stepper, `data-show-if` and `data-clear-on` read only attributes of their own,
and the stylesheet loads only when imported.

### From 0.1

- A preset radio gives its days in one attribute, `data-range-preset="from/to"`, in place of `data-from` and `data-to`:
  `data-from="2026-11-14" data-to="2026-11-20"` becomes `data-range-preset="2026-11-14/2026-11-20"`. The old pair is
  no longer read: picking a radio marked with it fills nothing, and checked it shows as `custom`.
