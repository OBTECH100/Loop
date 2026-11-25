/** sessionStorage key under which the sign-up screen parks the on-screen code (local development only) for the verification page. */
export const devCodeKey = (email: string) => `loop:devcode:${email.trim().toLowerCase()}`;
