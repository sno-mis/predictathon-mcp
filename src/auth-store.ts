/**
 * In-memory auth state for the MCP server session.
 * Stores observer identity after register/login so predictions can be submitted.
 */

import { apiPost } from "./client.js";

interface AuthState {
  userId: string | null;
  username: string | null;
  displayName: string | null;
}

let authState: AuthState = {
  userId: null,
  username: null,
  displayName: null,
};

export function getAuthState(): Readonly<AuthState> {
  return authState;
}

export function setAuthState(state: Partial<AuthState>): void {
  authState = { ...authState, ...state };
}

export function isAuthenticated(): boolean {
  return authState.userId !== null;
}

export function clearAuth(): void {
  authState = { userId: null, username: null, displayName: null };
}

/**
 * Auto-login using env vars if set. Called once on server startup.
 */
export async function tryAutoLogin(): Promise<void> {
  const username = process.env.PREDICTATHON_USERNAME;
  const password = process.env.PREDICTATHON_PASSWORD;
  if (!username || !password) return;

  try {
    const result = await apiPost<{
      user: { id: string; username: string; displayName: string };
    }>("/api/auth", { action: "login", username, password });

    setAuthState({
      userId: result.user.id,
      username: result.user.username,
      displayName: result.user.displayName,
    });
    console.error(`[predictathon-mcp] Auto-logged in as ${result.user.displayName}`);
  } catch {
    console.error(`[predictathon-mcp] Auto-login failed, credentials may be invalid`);
  }
}
