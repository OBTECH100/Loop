import { z } from "zod";
import { passwordSchema } from "@/lib/validations/auth";

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password.").max(72),
    newPassword: passwordSchema,
  })
  .refine((v) => v.currentPassword !== v.newPassword, { message: "Choose a password you have not used just now.", path: ["newPassword"] });

export const resetPasswordSchema = z.object({
  token: z.string().min(20, "This reset link is incomplete.").max(200),
  password: passwordSchema,
});
