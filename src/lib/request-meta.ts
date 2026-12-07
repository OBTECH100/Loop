import { headers } from "next/headers";
import { clientIp } from "@/lib/rate-limit";

export interface RequestMeta {
  ip: string;
  userAgent: string;
}

/**
 * Where the current request came from, for sessions and the audit log. Works inside a running Next.js request; anywhere else
 * (tests, scripts) there is no request, so it returns blanks instead of failing.
 */
export function requestMeta(): RequestMeta {
  try {
    const h = headers();
    return { ip: clientIp(h).slice(0, 64), userAgent: (h.get("user-agent") ?? "").slice(0, 300) };
  } catch {
    return { ip: "", userAgent: "" };
  }
}
