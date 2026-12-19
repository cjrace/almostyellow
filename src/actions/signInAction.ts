"use server";

import { cookies, headers } from "next/headers";
import {
  createSessionCookie,
  SESSION_COOKIE,
  SESSION_DURATION_MS,
} from "@/auth";

// Return only to the admin area or these game pages. The login page
// already filters callbackUrl, but this action can be called directly.
const gamePages = [
  "/games/uno-tracker",
  "/games/uno-tracker/stats",
  "/games/uno-tracker/history",
  "/games/buzzer",
];
function safeRedirect(redirectTo: unknown) {
  if (typeof redirectTo !== "string") return "/";
  if (gamePages.includes(redirectTo)) return redirectTo;
  const isAdminPath =
    redirectTo === "/admin" || redirectTo.startsWith("/admin/");
  return isAdminPath && redirectTo !== "/admin/login" ? redirectTo : "/";
}

// The cookie is Secure everywhere but on this computer. Safari won't keep a
// Secure cookie from http://localhost, which the tests and pnpm dev use.
// next.config.ts can go by NODE_ENV and SERVED_OVER_HTTP at build time, but
// the tests run a production build with next start, so this checks the host
// the request came to. Only the person sending it gets the plainer cookie
const localHosts = ["localhost", "127.0.0.1", "[::1]"];
async function servedFromLocalhost() {
  const host = (await headers()).get("host") ?? "";
  return localHosts.includes(host.replace(/:\d+$/, ""));
}

// Server actions only accept same-origin POSTs, which is the CSRF protection
// for creating a session. Returns an error message, or the page to go to on
// success. It doesn't call redirect(): Next.js rejects the action's promise
// with a redirect error when it does, which the login form would show as a
// failure while the page changed.
export async function signInAction(
  idToken: unknown,
  redirectTo?: unknown,
): Promise<{ error: string } | { redirectTo: string }> {
  const sessionCookie =
    typeof idToken === "string" ? await createSessionCookie(idToken) : null;
  if (!sessionCookie) return { error: "Invalid credentials." };

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, sessionCookie, {
    httpOnly: true,
    secure: !(await servedFromLocalhost()),
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DURATION_MS / 1000,
  });
  return { redirectTo: safeRedirect(redirectTo) };
}
