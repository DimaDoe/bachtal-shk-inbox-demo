export function inboxRedirectForSession(
  isAuthenticated: boolean,
): "/login" | null {
  return isAuthenticated ? null : "/login";
}
