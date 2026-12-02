import { APP_KEYS, loadValue } from "@/lib/app-storage";
import { isBackendEnabled } from "@/lib/backend";

/**
 * Whether the visitor is signed in, so Ask Gary can show a sign-in prompt
 * instead of the chat. With the live backend this is the Auth.js session (the
 * API route checks the same session, so the gate is enforced server-side). In
 * seed mode sign-in is the demo's own local session, which only the browser knows.
 */
export async function checkSignedIn(): Promise<boolean> {
  if (isBackendEnabled()) {
    try {
      const response = await fetch("/api/auth/session", { cache: "no-store" });
      const session = (await response.json()) as { user?: unknown } | null;
      return Boolean(session?.user);
    } catch {
      return false;
    }
  }
  const stored = loadValue<{ role?: unknown } | null>(APP_KEYS.session, null);
  return stored?.role === "member" || stored?.role === "admin";
}
