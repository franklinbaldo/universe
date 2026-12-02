import type { AuditLogEntry } from '../../contracts/scientificContracts';

export type KernelEventType =
  | 'tick'
  | 'collision'
  | 'communication'
  | 'optical-arrival'
  | 'audit';

export interface KernelEvent {
  type: KernelEventType;
  tick: number;
  payload: unknown;
}

type EventListener = (event: KernelEvent) => void;

/**
 * Lightweight deterministic event bus + bounded audit trail for SimulationKernel.
 */
export class EventBus {
  private listeners = new Map<KernelEventType, Set<EventListener>>();
  private auditLog: AuditLogEntry[] = [];
  private maxAuditEntries: number;

  constructor(maxAuditEntries = 200) {
    this.maxAuditEntries = maxAuditEntries;
  }

  subscribe(type: KernelEventType, listener: EventListener): () => void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(listener);
    return () => {
      set?.delete(listener);
    };
  }

  emit(event: KernelEvent): void {
    const set = this.listeners.get(event.type);
    if (!set) return;
    for (const fn of set) {
      fn(event);
    }
  }

  recordAudit(entry: AuditLogEntry): void {
    this.auditLog.push(entry);
    if (this.auditLog.length > this.maxAuditEntries) {
      this.auditLog.splice(0, this.auditLog.length - this.maxAuditEntries);
    }
    this.emit({ type: 'audit', tick: entry.tick, payload: entry });
  }

  getAuditLog(): AuditLogEntry[] {
    return this.auditLog.slice();
  }

  restoreAuditLog(entries: AuditLogEntry[]): void {
    this.auditLog = entries.slice(-this.maxAuditEntries);
  }

  clear(): void {
    this.auditLog = [];
  }
}
