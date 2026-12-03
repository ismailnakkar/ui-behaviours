/**
 * Installs the send hold alone (installUiBehaviours() includes it): every form refuses a second submit and holds its
 * submit buttons while it sends, the pressed one showing the closest data-waiting-label's words. Later calls do
 * nothing.
 */
export function installSendHold(): void;
