import type { Workspace } from "@/domain/types";
import { createWorkspace } from "@/domain/workspace";

export interface Session {
  readonly authenticated: boolean;
  readonly name?: string;
  readonly version: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new ApiError(0, "Der Dienst auf dem Pi antwortet nicht.");
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(response.status, body.error ?? `Unerwartete Antwort (${response.status}).`);
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

export const getSession = () => request<Session>("/api/session");
export const logout = () => request<void>("/auth/logout", { method: "POST" });

/** The stored workspace, or a starter one that is written with the first save. */
export async function getWorkspace(): Promise<Workspace> {
  const workspace = await request<Workspace>("/api/workspace");
  return workspace.version === 0 ? createWorkspace() : workspace;
}

export const putWorkspace = (workspace: Workspace) =>
  request<Workspace>("/api/workspace", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(workspace),
  });
