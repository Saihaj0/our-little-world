/** Sign out, wipe anything the browser might have cached privately, and go to the lock screen. */
export async function logoutAndLeave(): Promise<void> {
  try {
    await fetch("/api/auth/logout", { method: "POST" });
  } finally {
    try {
      // The service worker keeps no cache by design; this is belt-and-braces for older versions and for the page itself.
      if (typeof caches !== "undefined") {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      const reg = await navigator.serviceWorker?.getRegistration();
      reg?.active?.postMessage("clear-private-caches");
    } catch { /* never block signing out */ }
    window.location.assign("/welcome");
  }
}
