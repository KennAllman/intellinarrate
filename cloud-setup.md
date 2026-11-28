# IntelliNarrate cloud narration activation

The original GitHub Pages site remains at https://kennallman.github.io/intellinarrate/.
Cloud narration uses the Gemini Developer API via Firebase AI Logic, not a publicly embedded Gemini API key.

1. Create or select a Firebase project on the Spark (no billing) plan.
2. Register a Web app, enable Firebase AI Logic with the Gemini Developer API backend, and configure App Check for kennallman.github.io using the supported web reCAPTCHA provider. Keep enforcement enabled; use quotas and monitor usage.
3. Replace the null export in docs/cloud-config.js with the Firebase **public Web app** configuration and the public App Check site key:

    export const cloudConfig = {
      firebase: { apiKey: "...", appId: "...", projectId: "...", authDomain: "..." },
      appCheckSiteKey: "...",
      appCheckProvider: "v3" // or "enterprise", according to registered provider
    };

Do not place a Gemini API key, service account JSON, private key, or other secret in this public repository. Do not enable paid billing without explicit approval. Consult Google's current quota and free-tier data-use terms. Cloud requests send the passage text and narration instructions to Google. The local document library is unchanged.

4. Publish from main/docs, open the original URL, select Cloud narrator, test with a short non-sensitive sample, and verify actual iOS playback, pause/resume and transitions before declaring the migration successful.

References: https://firebase.google.com/docs/ai-logic/get-started ; https://firebase.google.com/docs/ai-logic/generate-speech ; https://firebase.google.com/docs/ai-logic/app-check
