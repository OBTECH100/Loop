/** Pages that require a signed-in user. Used by the middleware (a UX redirect); every page and API also checks on the server. */
export const PROTECTED_PREFIXES = [
  "/dashboard",
  "/inbox",
  "/settings",
  "/analytics",
  "/themes",
  "/ask-loop",
  "/reports",
  "/customers",
  "/insights",
];

export const isProtectedPath = (pathname: string) => PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
