import { exportLayout } from "@/domain/exchange";
import type { Led, Workspace } from "@/domain/types";
import { withCompiledWebhooks } from "@/domain/webhooks";
import type { WledOutput } from "@/domain/wled";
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
    readonly code?: string,
  ) {
    super(message);
  }
}

async function send(path: string, init?: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch (error) {
    if (init?.signal?.aborted) throw error;
    throw new ApiError(0, "Der Dienst auf dem Pi antwortet nicht.");
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string; code?: string };
    throw new ApiError(response.status, body.error ?? `Unerwartete Antwort (${response.status}).`, body.code);
  }
  return response;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await send(path, init);
  return (response.status === 204 ? undefined : await response.json()) as T;
}

export const getSession = () => request<Session>("/api/session");
export const logout = () => request<void>("/auth/logout", { method: "POST" });

/** The stored workspace, or a starter one that is written with the first save. */
export async function getWorkspace(): Promise<Workspace> {
  const workspace = await request<Workspace>("/api/workspace");
  return workspace.version === 0 ? createWorkspace() : workspace;
}

const sendJson = <T>(method: "PUT" | "POST", path: string, body: unknown) =>
  request<T>(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/** Webhooks work without a browser, so the server gets the finished zones of their layouts with every save. */
export const putWorkspace = (workspace: Workspace) =>
  sendJson<Workspace>("PUT", "/api/workspace", withCompiledWebhooks(workspace));

/** HyperHDR's current picture as JPEG. */
export const getLiveFrame = async (signal: AbortSignal) => (await send("/api/hyperhdr/frame", { signal })).blob();

export const loginToHyperHdr = (password: string) => sendJson<void>("POST", "/api/hyperhdr/login", { password });

export interface HyperHdrStatus {
  /** The running layout in HyperHDR's format. */
  readonly leds: unknown;
  readonly loggedIn: boolean;
}

export interface Backup {
  readonly id: string;
  readonly createdAt: string;
  readonly name: string;
  readonly count: number;
}

export const getHyperHdrStatus = () => request<HyperHdrStatus>("/api/hyperhdr/status");

/** Changes HyperHDR. `previous` names the running layout in the backup that is made first. */
export const activateLayout = (leds: readonly Led[], previous: string) =>
  sendJson<void>("PUT", "/api/hyperhdr/layout", { leds: JSON.parse(exportLayout(leds)), previous });

export const getBackups = () => request<Backup[]>("/api/hyperhdr/backups");

/** Changes HyperHDR, after another backup. */
export const restoreBackup = (id: string, previous: string) =>
  sendJson<void>("POST", `/api/hyperhdr/backups/${id}/restore`, { previous });

export interface WledStatus {
  readonly outputs: readonly WledOutput[];
  readonly total: number;
  /** False if WLED has outputs the studio cannot describe and must not change. */
  readonly supported: boolean;
}

export const getWledStatus = () => request<WledStatus>("/api/wled/status");

/** Changes the outputs in WLED, after a backup. */
export const changeWledOutputs = (outputs: readonly WledOutput[]) =>
  sendJson<void>("PUT", "/api/wled/outputs", { outputs });

export const getWledBackups = () => request<Backup[]>("/api/wled/backups");

/** Changes the outputs in WLED, after another backup. */
export const restoreWledBackup = (id: string) => sendJson<void>("POST", `/api/wled/backups/${id}/restore`, {});
