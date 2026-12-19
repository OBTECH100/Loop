<<<<<<< HEAD
/**
 * Security headers sent on every response. The Content-Security-Policy is NOT here: it needs a fresh nonce for every
 * request, so it is generated in src/middleware.ts (see src/lib/csp.ts).
 */
export const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
=======
/** Headers every response gets. They stop LOOP being framed by another site (clickjacking), stop browsers guessing file
 *  types, limit what is sent to other sites as the Referer, and switch off device features LOOP never uses. */
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }, // browsers ignore this over plain http, so localhost is unaffected
  { key: "X-DNS-Prefetch-Control", value: "off" },
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
];

/** @type {import('next').NextConfig} */
const nextConfig = {
<<<<<<< HEAD
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
=======
  poweredByHeader: false, // do not advertise "X-Powered-By: Next.js"
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Pages that carry or follow a secret must never be stored by the browser or a shared cache.
      { source: "/reset-password", headers: [{ key: "Cache-Control", value: "no-store" }, { key: "Referrer-Policy", value: "no-referrer" }] },
      { source: "/verify-email", headers: [{ key: "Cache-Control", value: "no-store" }, { key: "Referrer-Policy", value: "no-referrer" }] },
      { source: "/api/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
    ];
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
  },
};

export default nextConfig;
