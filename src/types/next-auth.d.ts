import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: { id: string } & DefaultSession["user"];
    /** Unix seconds of the moment this session was signed in (0 for sessions created before this was tracked). */
    authAt: number;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    userId?: string;
    authAt?: number;
  }
}
