const FREE = new Set(["gmail", "yahoo", "hotmail", "outlook", "icloud", "proton", "protonmail", "live", "aol", "gmx"]);

/**
 * Name for the workspace created automatically at sign-up (email or Google): the company email domain,
 * or the person's first name for free-mail addresses. It can be renamed any time in Settings.
 */
export function deriveWorkspaceName(name: string, email: string) {
  const domain = email.split("@")[1]?.split(".")[0];
  if (domain && domain.length >= 2 && !FREE.has(domain.toLowerCase())) return domain[0]!.toUpperCase() + domain.slice(1);
  const first = name.trim().split(/\s+/)[0];
  return first && first.length >= 1 ? `${first}'s Workspace` : "My Workspace";
}
