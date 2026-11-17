// Small solid icons for the auth fields, and the sign-in brand marks. Drawn inline so they need no extra package.
type P = { size?: number; className?: string };
const base = (size: number) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  "aria-hidden": true as const,
  focusable: false as const,
});

export function MailFilled({ size = 20, className }: P) {
  return (
    <svg {...base(size)} className={className}>
      <rect x="2.5" y="4.5" width="19" height="15" rx="3.5" fill="currentColor" />
      <path
        d="M5.5 8.6l6.5 4.6 6.5-4.6"
        stroke="rgb(var(--c-card))"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

export function LockFilled({ size = 20, className }: P) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M7.5 10.5V8a4.5 4.5 0 0 1 9 0v2.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      <rect x="4.5" y="10" width="15" height="11" rx="3" fill="currentColor" />
    </svg>
  );
}

export function UserFilled({ size = 20, className }: P) {
  return (
    <svg {...base(size)} className={className}>
      <circle cx="12" cy="7.5" r="4.2" fill="currentColor" />
      <path d="M3.8 20.5c0-4 3.6-6.3 8.2-6.3s8.2 2.3 8.2 6.3c0 .8-.6 1.3-1.4 1.3H5.2c-.8 0-1.4-.5-1.4-1.3z" fill="currentColor" />
    </svg>
  );
}

export function FacebookIcon({ size = 20, className }: P) {
  return (
    <svg {...base(size)} className={className}>
      <path
        fill="currentColor"
        d="M13.6 22v-8.2h2.8l.5-3.3h-3.3V8.4c0-.95.45-1.8 1.9-1.8H17V3.8S15.7 3.6 14.5 3.6c-2.5 0-4.1 1.5-4.1 4.2v2.7H7.6v3.3h2.8V22h3.2z"
      />
    </svg>
  );
}

export function GoogleIcon({ size = 20, className }: P) {
  return (
    <svg {...base(size)} className={className}>
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"
      />
    </svg>
  );
}

export function AppleIcon({ size = 20, className }: P) {
  return (
    <svg {...base(size)} className={className}>
      <path
        fill="currentColor"
        d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"
      />
    </svg>
  );
}
