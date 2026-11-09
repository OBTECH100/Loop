import { Role } from "@prisma/client";
import { z } from "zod";
import { passwordSchema } from "@/lib/validations/auth";

export const updateWorkspaceSchema = z.object({ name: z.string().trim().min(2).max(80) });

export const addMemberSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email().max(254),
  role: z.nativeEnum(Role),
  password: passwordSchema, // temporary password chosen by the admin (no email invites yet)
});

export const updateMemberSchema = z.object({ role: z.nativeEnum(Role) });

export const idParamSchema = z.string().min(1).max(64);
