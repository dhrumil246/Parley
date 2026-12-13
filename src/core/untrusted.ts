/** Neutralizes every angle bracket in untrusted text so it can never open or close a prompt delimiter block. Idempotent. */
export function neutralize(s: string): string {
  return s.replace(/</g, '‹').replace(/>/g, '›');
}
