/** Google sign-in is offered only when both keys are set (AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET). Read per call, never cached. */
export const googleEnabled = () => !!(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);
