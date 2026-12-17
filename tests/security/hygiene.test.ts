import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import nextConfig, { securityHeaders } from "../../next.config.mjs";

const ROOT = process.cwd();
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (["node_modules", ".next", ".git"].includes(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}
const rel = (p: string) => relative(ROOT, p).replaceAll("\\", "/");
const read = (p: string) => readFileSync(p, "utf8");
const src = walk(join(ROOT, "src")).filter((f) => /\.(ts|tsx)$/.test(f));
const prismaFiles = walk(join(ROOT, "prisma")).filter((f) => /\.(ts|sql|prisma)$/.test(f));

describe("secret hygiene", () => {
  it("no API keys, tokens or private keys are written into source, scripts, prisma or config files", () => {
    const files = [
      ...src,
      ...prismaFiles,
      ...walk(join(ROOT, "scripts")),
      ...["next.config.mjs", "vercel.json", ".env.example", "docker-compose.yml", "README.md"].map((f) => join(ROOT, f)),
    ];
    const patterns: [RegExp, string][] = [
      [/\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{24,}/, "OpenAI/Anthropic style key"],
      [/\bAKIA[0-9A-Z]{16}\b/, "AWS access key"],
      [/\bAIza[0-9A-Za-z_-]{30,}/, "Google API key"],
      [/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/, "private key"],
      [/\bgh[pousr]_[A-Za-z0-9]{30,}/, "GitHub token"],
      [
        /postgres(?:ql)?:\/\/[^:\s"']+:(?!USER|PASSWORD|loop_dev_pw)[^@\s"']{6,}@(?!localhost|HOST)/,
        "database URL with a real-looking password",
      ],
    ];
    const hits = files.flatMap((f) => patterns.filter(([re]) => re.test(read(f))).map(([, name]) => `${rel(f)}: ${name}`));
    expect(hits).toEqual([]);
  });

  it(".env.example contains no filled-in secrets and .env files are git-ignored", () => {
    const env = read(join(ROOT, ".env.example"));
    for (const key of ["AUTH_SECRET", "OPENAI_API_KEY", "ANTHROPIC_API_KEY", "GEMINI_API_KEY", "CRON_SECRET"])
      expect(env, key).toMatch(new RegExp(`^${key}=""\\s*$`, "m"));
    expect(env).toMatch(/^AI_PROVIDER="mock"/m); // the safe default
    const ignore = read(join(ROOT, ".gitignore"));
    expect(ignore).toMatch(/^\.env$/m);
    expect(ignore).toMatch(/^!\.env\.example$/m);
  });

  it("nothing is exposed to the browser through NEXT_PUBLIC_ variables", () => {
    expect(src.filter((f) => read(f).includes("NEXT_PUBLIC_")).map(rel)).toEqual([]);
  });

  it("server-only secrets and modules never reach client components", () => {
    const client = src.filter((f) => /^\s*["']use client["']/.test(read(f)));
    expect(client.length).toBeGreaterThan(10); // the check is meaningful
    const forbidden = [
      /from\s+["']@\/lib\/prisma["']/,
      /from\s+["']@\/lib\/auth["']/,
      /from\s+["']@\/services\//,
      /from\s+["']@\/lib\/vector["']/,
      /from\s+["']@\/lib\/server-utils["']/,
      /from\s+["']@\/lib\/ai(?:\/|["'])/,
      /from\s+["']@\/lib\/session["']/,
      /from\s+["']@\/lib\/api["']/,
      /from\s+["']node:/,
      /from\s+["']bcryptjs["']/,
      /from\s+["']pdf-lib["']/,
      /process\.env/,
    ];
    const hits = client.flatMap((f) => forbidden.filter((re) => re.test(read(f))).map((re) => `${rel(f)} matches ${re}`));
    expect(hits).toEqual([]);
  });
});

describe("code quality rules from the brief", () => {
  it("the `any` type is not used in application code", () => {
    const stripComments = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
    const hits = src.filter((f) => /:\s*any\b|\bas any\b|<any>|any\[\]/.test(stripComments(read(f)))).map(rel);
    expect(hits).toEqual([]);
  });

  it("every API route is authenticated, or is an explicitly listed exception", () => {
    const routes = src.filter((f) => /src\/app\/api\/.+\/route\.ts$/.test(rel(f)));
    expect(routes.length).toBeGreaterThan(25);
    const exceptions: Record<string, string> = {
      "src/app/api/auth/[...nextauth]/route.ts": "Auth.js handlers",
      "src/app/api/auth/register/route.ts": "public registration (withErrors)",
      "src/app/api/cron/classify/route.ts": "protected by a timing-safe CRON_SECRET check",
    };
    const unguarded = routes.filter((f) => !/withAuth\(/.test(read(f)) && !(rel(f) in exceptions)).map(rel);
    expect(unguarded).toEqual([]);
    // every exception still does what we claim
    expect(read(join(ROOT, "src/app/api/cron/classify/route.ts"))).toMatch(/timingSafeEqual/);
    expect(read(join(ROOT, "src/app/api/auth/register/route.ts"))).toMatch(/withErrors\(/);
  });

  it("forms that collect a password submit by POST and stay inert until the page's JavaScript has loaded", () => {
    // Without a method the browser sends GET, which puts the email and PASSWORD into the URL if the form is submitted before
    // React has attached its handler (history, server logs, Referer). So: method="post" AND a disabled submit until hydrated.
    const withPassword = src.map(rel).filter((f) => /type="password"/.test(read(join(ROOT, f))));
    expect(withPassword.length).toBeGreaterThanOrEqual(3); // login, register, add team member
    for (const f of withPassword) {
      const text = read(join(ROOT, f));
      expect(text, `${f}: <form> must declare method="post"`).toMatch(/<form[^>]*\bmethod="post"/);
      expect(text, `${f}: the submit button must wait for hydration`).toMatch(/useHydrated\(\)/);
      expect(text, `${f}: the submit button must be disabled until hydrated`).toMatch(/disabled=\{[^}]*!hydrated[^}]*\}/);
    }
  });

  it("every route that spends AI budget or creates accounts is rate limited", () => {
    // Read-only AI endpoints and the token-protected scheduler are exempt; everything else under api/ai must call enforce().
    const exempt = new Set(["src/app/api/ai/status/route.ts", "src/app/api/ai/themes/route.ts", "src/app/api/ai/themes/[id]/route.ts"]);
    const mustLimit = [
      ...src
        .filter((f) => /src\/app\/api\/ai\/.+\/route\.ts$/.test(rel(f)))
        .map(rel)
        .filter((f) => !exempt.has(f)),
      "src/app/api/feedback/[id]/classify/route.ts",
      "src/app/api/feedback/[id]/reply/route.ts",
      "src/app/api/reports/route.ts",
      "src/app/api/auth/register/route.ts",
    ];
    expect(mustLimit.length).toBeGreaterThanOrEqual(8);
    const unlimited = mustLimit.filter((f) => !/\benforce\(/.test(read(join(ROOT, f))));
    expect(unlimited).toEqual([]);
    expect(read(join(ROOT, "src/lib/auth.ts"))).toMatch(/peek\(/); // sign-in checks the failure limits before comparing passwords
  });

  it("every database read or write of tenant data names workspaceId (static tenant-scoping check)", () => {
    const tenantModels = "feedback|theme|feedbackTheme|embedding|report|user";
    const call = new RegExp(
      `prisma\\.(?:${tenantModels})\\.(findMany|findFirst|findUnique|findUniqueOrThrow|findFirstOrThrow|updateMany|update|deleteMany|delete|count|groupBy|aggregate)\\(`,
      "g",
    );
    // identity lookups for sign-in and session resolution are intentionally by id/email, not by workspace
    const allowed = new Set(["src/lib/auth.ts", "src/lib/session.ts"]);
    const problems: string[] = [];
    for (const f of src.filter((f) => /src\/(services|app|lib)\//.test(rel(f)) && !allowed.has(rel(f)))) {
      const text = read(f);
      for (const m of text.matchAll(call)) {
        // The query's `where` is often built a few lines earlier (e.g. `inPeriod`), so look from the start of the
        // enclosing function. This cannot prove correctness (the behavioural isolation tests do that); it catches
        // new code that never mentions workspaceId at all.
        const before = text.slice(0, m.index!);
        const fnStart = Math.max(
          before.lastIndexOf("\nexport async function"),
          before.lastIndexOf("\nasync function"),
          before.lastIndexOf("\nfunction"),
          before.lastIndexOf("\nexport function"),
          before.lastIndexOf("\nexport const"),
          before.lastIndexOf("\nconst "),
        );
        const window = text.slice(Math.max(0, fnStart), m.index! + 700);
        if (!/workspaceId/.test(window)) problems.push(`${rel(f)}: ${m[0]}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it("every raw SQL statement is scoped by workspaceId", () => {
    const problems: string[] = [];
    for (const f of src) {
      const text = read(f);
      for (const m of text.matchAll(/\$(?:queryRaw|executeRaw)`([\s\S]*?)`/g))
        if (!/workspaceId/.test(m[1])) problems.push(`${rel(f)}: ${m[1].trim().slice(0, 60)}`);
    }
    expect(problems).toEqual([]);
  });
});

describe("HTTP security headers", () => {
  it("are configured for every path and the framework banner is off", async () => {
    const rules = await nextConfig.headers!();
    expect(rules).toEqual([{ source: "/:path*", headers: securityHeaders }]);
    const map = Object.fromEntries(securityHeaders.map((h) => [h.key, h.value]));
    expect(map["X-Content-Type-Options"]).toBe("nosniff");
    expect(map["X-Frame-Options"]).toBe("DENY");
    expect(map["Strict-Transport-Security"]).toMatch(/max-age=\d{7,}/);
    expect(map["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(map["Permissions-Policy"]).toContain("camera=()");
    expect(nextConfig.poweredByHeader).toBe(false);
  });
});
