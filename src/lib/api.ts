import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { ZodError, type ZodTypeAny, type z } from "zod";
<<<<<<< HEAD
import { AIConfigError, AIProviderError } from "@/lib/ai/errors";
=======
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
import { ApiError, RateLimitError, badRequest, forbidden, unauthorized } from "@/lib/errors";
import { can, type Permission } from "@/lib/permissions";
import { getAuthContext, type AuthContext } from "@/lib/session";

/** Consistent envelope: { data } on success, { error: { code, message, details? } } on failure. */
export const ok = <T>(data: T, status = 200) => NextResponse.json({ data }, { status });
export const created = <T>(data: T) => ok(data, 201);

export function errorResponse(err: unknown): NextResponse {
  if (err instanceof RateLimitError) {
    return NextResponse.json(
      { error: { code: err.code, message: err.message } },
      { status: 429, headers: { "Retry-After": String(err.retryAfterSec) } },
    );
  }
  if (err instanceof ApiError) {
    return NextResponse.json(
      { error: { code: err.code, message: err.message, details: err.details } },
      { status: err.status, headers: err instanceof RateLimitError ? { "Retry-After": String(err.retryAfterSeconds) } : undefined },
    );
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Some fields are invalid.", details: err.flatten().fieldErrors } },
      { status: 400 },
    );
  }
  if (err instanceof AIConfigError) {
    return NextResponse.json({ error: { code: "AI_NOT_CONFIGURED", message: err.message } }, { status: 503 });
  }
  if (err instanceof AIProviderError) {
    // The message was already stripped of key-like text. 429 means the provider's rate limit or quota, not our fault.
    if (err.status === 429) {
      return NextResponse.json(
        {
          error: {
            code: "AI_RATE_LIMITED",
            message:
              "The AI provider is rate-limiting requests right now (free tiers allow only a few per minute and per day). Please try again shortly.",
          },
        },
        { status: 429, headers: err.retryAfterMs ? { "Retry-After": String(Math.ceil(err.retryAfterMs / 1000)) } : undefined },
      );
    }
    return NextResponse.json({ error: { code: "AI_PROVIDER_ERROR", message: err.message } }, { status: 502 });
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002")
      return NextResponse.json({ error: { code: "CONFLICT", message: "That record already exists." } }, { status: 409 });
    if (err.code === "P2025") return NextResponse.json({ error: { code: "NOT_FOUND", message: "Resource not found." } }, { status: 404 });
  }
  // The database is not running (Docker stopped, wrong port). Say so, instead of a mystery "something went wrong".
  if (err instanceof Prisma.PrismaClientInitializationError) {
    console.error("[api] database unreachable:", err.message.split("\n").filter(Boolean).pop());
    return NextResponse.json(
      { error: { code: "DATABASE_UNAVAILABLE", message: "We can’t reach the database right now. If you are running locally, start it (docker compose up -d) and try again." } },
      { status: 503 },
    );
  }
  // A generated Prisma client older than the schema (forgot `npx prisma generate` after an update): tell the developer how to fix it.
  if (err instanceof Prisma.PrismaClientValidationError && /Unknown (argument|field)/i.test(err.message)) {
    console.error("[api] The Prisma client is out of date with prisma/schema.prisma. Stop the server and run:  npx prisma generate");
  }
  console.error("[api] unhandled error", err); // full detail stays in server logs only
  return NextResponse.json({ error: { code: "INTERNAL", message: "Something went wrong on our side." } }, { status: 500 });
}

type RouteParams = { params: Record<string, string> };
type Handler = (ctx: AuthContext, req: Request, params: Record<string, string>) => Promise<NextResponse>;

/**
 * Wraps a route handler with: authentication → permission check → centralised error handling.
 * The AuthContext passed in is the ONLY legitimate source of workspaceId.
 */
export function withAuth(permission: Permission, handler: Handler) {
  return async (req: Request, route?: RouteParams): Promise<NextResponse> => {
    try {
      const ctx = await getAuthContext();
      if (!ctx) throw unauthorized();
      if (!can(ctx.role, permission)) throw forbidden();
      return await handler(ctx, req, route?.params ?? {});
    } catch (err) {
      return errorResponse(err);
    }
  };
}

/** Public (unauthenticated) routes such as registration still get the same error handling. */
export function withErrors(handler: (req: Request) => Promise<NextResponse>) {
  return async (req: Request): Promise<NextResponse> => {
    try {
      return await handler(req);
    } catch (err) {
      return errorResponse(err);
    }
  };
}

export async function parseJson<S extends ZodTypeAny>(req: Request, schema: S): Promise<z.infer<S>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw badRequest("Request body must be valid JSON.");
  }
  return schema.parse(body);
}

export function parseQuery<S extends ZodTypeAny>(req: Request, schema: S): z.infer<S> {
  const raw = Object.fromEntries(new URL(req.url).searchParams.entries());
  return schema.parse(raw);
}

/** Like parseJson, but an empty body is allowed and parsed as {} (for endpoints whose options are all optional). */
export async function parseOptionalJson<S extends ZodTypeAny>(req: Request, schema: S): Promise<z.infer<S>> {
  const raw = await req.text();
  if (!raw.trim()) return schema.parse({});
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    throw badRequest("Request body must be valid JSON.");
  }
  return schema.parse(body);
}
