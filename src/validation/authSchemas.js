const { z } = require('zod');

const email = z.string().trim().toLowerCase().pipe(z.email().max(255));

const signupSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email,
  // bcrypt only uses the first 72 bytes, so longer passwords are rejected instead of silently cut
  password: z
    .string()
    .min(8)
    .refine((value) => Buffer.byteLength(value) <= 72, 'Must be at most 72 bytes'),
});

const loginSchema = z.object({ email, password: z.string().min(1) });

module.exports = { signupSchema, loginSchema };
