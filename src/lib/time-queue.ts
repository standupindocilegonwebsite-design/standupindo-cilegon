export type TimeQueueStatus = 'idle' | 'running' | 'paused' | 'completed';
export type TimeQueueNextBehavior = 'stop' | 'auto_start' | 'confirm';

export interface TimeQueueSession {
  id: string;
  name: string;
  event_id: string | null;
  open_mic_id: string | null;
  status: TimeQueueStatus;
  next_behavior: TimeQueueNextBehavior;
  current_performer_id: string | null;
  ends_at: string | null;
  paused_remaining_ms: number | null;
  pending_start_confirmation: boolean;
  warning_intervals_seconds: number[];
  critical_threshold_seconds: number;
  version: number;
  created_by: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TimeQueuePerformer {
  id: string;
  session_id: string;
  komika_id: string | null;
  display_name: string;
  sort_order: number;
  duration_seconds: number;
  created_at: string;
  updated_at: string;
}

export interface TimeQueueOperatorAccount {
  id: string;
  full_name: string;
  email?: string;
  role: string;
  active: boolean;
}

export interface TimeQueueDisplaySnapshot {
  server_now: string;
  session: Pick<
    TimeQueueSession,
    | 'id'
    | 'name'
    | 'status'
    | 'next_behavior'
    | 'current_performer_id'
    | 'ends_at'
    | 'paused_remaining_ms'
    | 'pending_start_confirmation'
    | 'warning_intervals_seconds'
    | 'critical_threshold_seconds'
    | 'version'
  >;
  performers: Pick<TimeQueuePerformer, 'id' | 'display_name' | 'sort_order' | 'duration_seconds'>[];
}

export interface ServerClockAnchor {
  serverTimeMs: number;
  performanceTimeMs: number;
}

export function generateDisplayToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function createServerClockAnchor(serverNow: string, requestStart: number, requestEnd: number): ServerClockAnchor | null {
  const serverTimeMs = Date.parse(serverNow);
  if (!Number.isFinite(serverTimeMs)) return null;
  return { serverTimeMs, performanceTimeMs: (requestStart + requestEnd) / 2 };
}

export function estimateServerNow(anchor: ServerClockAnchor | null): number {
  if (!anchor) return Date.now();
  return anchor.serverTimeMs + (performance.now() - anchor.performanceTimeMs);
}

export function getTimeQueueRemainingMs(session: Pick<TimeQueueSession, 'status' | 'ends_at' | 'paused_remaining_ms'>, serverNowMs: number): number | null {
  if (session.status === 'running') {
    if (!session.ends_at) return null;
    return Date.parse(session.ends_at) - serverNowMs;
  }
  if (session.status === 'paused') return session.paused_remaining_ms ?? 0;
  return null;
}

export function formatTimeQueueDuration(milliseconds: number): string {
  const seconds = Math.max(0, Math.ceil(Math.abs(milliseconds) / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  if (hours > 0) return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
}

export function parseWarningIntervals(value: string): number[] | null {
  if (!value.trim()) return [];
  const parsed = value.split(',').map((part) => Number(part.trim()));
  if (parsed.some((seconds) => !Number.isInteger(seconds) || seconds < 1 || seconds > 3600)) return null;
  return [...new Set(parsed)].sort((first, second) => second - first);
}

export function getTimeQueueErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') return error.message;
  return 'Terjadi kesalahan saat memproses Time Queue.';
}
