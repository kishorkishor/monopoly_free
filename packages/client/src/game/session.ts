import type { GameSettings } from "@monopoly/shared";

/** lightweight cross-page session prefs (nickname, appearance, local-game options) */

export function getNickname(): string {
  return localStorage.getItem("monopoly:nickname") ?? "";
}
export function setNickname(name: string): void {
  localStorage.setItem("monopoly:nickname", name);
}

export function getAppearance(): number {
  return Number(localStorage.getItem("monopoly:appearance") ?? 0);
}
export function setAppearance(idx: number): void {
  localStorage.setItem("monopoly:appearance", String(idx));
}

export interface LocalOptions {
  botCount: number;
  settings: Partial<GameSettings>;
}

export function getLocalOptions(): LocalOptions {
  try {
    const raw = sessionStorage.getItem("monopoly:local-options");
    if (raw) return JSON.parse(raw) as LocalOptions;
  } catch {
    // fall through
  }
  return { botCount: 3, settings: {} };
}
export function setLocalOptions(opts: LocalOptions): void {
  sessionStorage.setItem("monopoly:local-options", JSON.stringify(opts));
}

export function getRoomToken(roomCode: string): string | null {
  return localStorage.getItem(`monopoly:token:${roomCode}`);
}
export function setRoomToken(roomCode: string, token: string): void {
  localStorage.setItem(`monopoly:token:${roomCode}`, token);
}
