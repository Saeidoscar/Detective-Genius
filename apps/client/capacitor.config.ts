import type { CapacitorConfig } from '@capacitor/cli'

/**
 * The native shell (M5).
 *
 * `appId` is deliberately NOT `com.detectivegenius`: V1 keeps that package
 * forever, and the brief forbids reusing it. The suffix matches the V2 plan.
 *
 * The shell exists because browser policy forbids what the product needs to do:
 * an HTTPS page cannot reach a plain-HTTP LAN host (ADR-0009). Native HTTP is
 * not subject to mixed-content or Private-Network-Access rules.
 */
const config: CapacitorConfig = {
  appId: 'com.detectivegenius.online',
  appName: 'Detective Genius',
  webDir: 'dist',
  android: {
    // Keep the WebView strict; solve mixed content at the origin instead.
    allowMixedContent: false,
  },
  server: {
    /*
     * Deliberately 'http', not the Capacitor 6 default of 'https'.
     *
     * With an https origin, the WebView's own mixed-content rule blocks the
     * app's one job: fetching http://<lan-ip>:8099 (ADR-0009). The alternative
     * — allowMixedContent: true — would relax the rule for every request in the
     * app. An http origin removes the mismatch entirely, and http://localhost
     * is still a *secure context* per spec, so secure-context APIs keep working.
     */
    androidScheme: 'http',
  },
}

export default config
