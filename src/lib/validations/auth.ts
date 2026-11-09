import { z } from "zod";

const email = z.string().trim().toLowerCase().email("Enter a valid email address.").max(254);
// bcrypt only uses the first 72 bytes, so longer passwords would be silently truncated.
export const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters.")
  .max(72, "Use at most 72 characters.")
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), "Include at least one letter and one number.");

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(80),
  email,
  password: passwordSchema,
  workspaceName: z.string().trim().min(2, "Enter a workspace name.").max(80),
});

export const loginSchema = z.object({ email, password: z.string().min(1).max(72) });

export type RegisterInput = z.infer<typeof registerSchema>;
