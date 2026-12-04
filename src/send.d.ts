/**
 * Installs the send hold alone (installUiBehaviours() includes it): every form refuses a second submit and holds its
 * submit buttons while it sends: all shut at once, the pressed one (the first, for a send with no button) showing the
 * busy ring beside the closest data-waiting-label's words a second later, so a send answered sooner shows neither. It
 * also boots the page's holds: writes `<html data-hold-guard>`, guards held buttons (aria-disabled, a press or submit
 * stopped), and turns the declared waits (`data-wait-for`) into holds, letting go of any nobody claims 5 s later.
 * Later calls do nothing.
 */
export function installSendHold(): void;
