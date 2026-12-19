/** Friendly text for the `?error=` code Auth.js puts on /login when Google sign-in fails. Credentials failures are handled in the form. */
export function oauthErrorMessage(code: unknown): string | null {
  if (typeof code !== "string" || !code) return null;
  if (code === "AccessDenied") return "Google did not confirm a verified email for that account. Use another Google account, or sign in with your email and password.";
  return "Google sign-in could not be completed. Please try again, or sign in with your email and password.";
}
