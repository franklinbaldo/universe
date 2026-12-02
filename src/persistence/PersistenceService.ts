import type {
  ISnapshotEnvelope,
  ISnapshotPayload,
  PhysicsBackendId,
} from '../contracts/scientificContracts';

export interface SavedUniverseMeta {
  key: string;
  name: string;
  savedAtIso: string;
  tick: number;
  population: number;
  physicsBackend: PhysicsBackendId;
  storageMedium: 'opfs' | 'indexeddb';
  bytes: number;
}

export interface SnapshotValidationResult {
  valid: boolean;
  migrated: boolean;
  envelope?: ISnapshotEnvelope;
  error?: string;
  warnings: string[];
}

const CURRENT_SCHEMA_VERSION = 4 as const;
const IDB_NAME = 'bayesian-universe-web-lab';
const IDB_STORE = 'snapshots';
const OPFS_DIR_NAME = 'bayesian-universe-snapshots';

export function fnv1a32Hex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export async function computeIntegrityChecksum(
  serializedPayload: string
): Promise<{ algorithm: 'sha-256' | 'fnv1a-32'; checksum: string }> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
      const bytes = new TextEncoder().encode(serializedPayload);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const hex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      return { algorithm: 'sha-256', checksum: hex };
    }
  } catch {
    // Fallback below
  }
  return { algorithm: 'fnv1a-32', checksum: fnv1a32Hex(serializedPayload) };
}

export async function createSnapshotEnvelope(payload: ISnapshotPayload): Promise<ISnapshotEnvelope> {
  const canonicalPayloadJson = JSON.stringify(payload);
  const { algorithm, checksum } = await computeIntegrityChecksum(canonicalPayloadJson);

  return {
    format: 'bayesian-universe-snapshot',
    schemaVersion: CURRENT_SCHEMA_VERSION,
    savedAtIso: new Date().toISOString(),
    integrityAlgorithm: algorithm,
    checksum,
    backends: {
      physics: payload.config.physicsBackend,
      compute: payload.config.computeBackend,
      animalAdapter: payload.animals[0]?.provenance ?? 'provisional-phase4',
      opticsAdapter: 'provisional-phase2',
    },
    payload,
  };
}

/**
 * Performs deterministic versioned schema migration (v0 -> v1 -> v2 -> v3 -> v4)
 * and verifies SHA-256 / FNV-1a checksum integrity + backend compatibility.
 */
export async function validateAndMigrateSnapshot(rawJson: string): Promise<SnapshotValidationResult> {
  const warnings: string[] = [];
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawJson) as Record<string, unknown>;
  } catch (err) {
    return {
      valid: false,
      migrated: false,
      error: `Invalid JSON snapshot: ${err instanceof Error ? err.message : String(err)}`,
      warnings,
    };
  }

  if (parsed.format !== 'bayesian-universe-snapshot') {
    return {
      valid: false,
      migrated: false,
      error: 'Unrecognized snapshot format header.',
      warnings,
    };
  }

  let migrated = false;
  let version = Number(parsed.schemaVersion ?? 0);

  // Verify integrity BEFORE mutating payload during migration if checksum is present on v1/v2
  if (version >= 1 && parsed.payload && typeof parsed.checksum === 'string') {
    const preMigrationJson = JSON.stringify(parsed.payload);
    if (parsed.integrityAlgorithm === 'sha-256') {
      const recomputed = await computeIntegrityChecksum(preMigrationJson);
      if (recomputed.algorithm === 'sha-256' && recomputed.checksum !== parsed.checksum) {
        return {
          valid: false,
          migrated: false,
          error: 'SHA-256 integrity verification failed — snapshot file may be corrupted or tampered.',
          warnings,
        };
      }
    } else if (parsed.integrityAlgorithm === 'fnv1a-32') {
      const recomputed = fnv1a32Hex(preMigrationJson);
      if (recomputed !== parsed.checksum) {
        return {
          valid: false,
          migrated: false,
          error: 'FNV-1a integrity verification failed — snapshot file is corrupted.',
          warnings,
        };
      }
    }
  }

  // Migration v0 -> v1
  if (version === 0 && parsed.payload && typeof parsed.payload === 'object') {
    const p = parsed.payload as Record<string, unknown>;
    if (!Array.isArray(p.auditLog)) {
      p.auditLog = [];
    }
    parsed.schemaVersion = 1;
    version = 1;
    migrated = true;
    warnings.push('Migrated snapshot schema from v0 to v1 (initialized auditLog).');
  }

  // Migration v1 -> v2 (Phase 2 fields: evolution config, KL/surprise, transmittance, localClockPhase)
  if (version === 1 && parsed.payload && typeof parsed.payload === 'object') {
    const p = parsed.payload as Record<string, unknown>;
    const cfg = p.config as Record<string, unknown> | undefined;
    if (cfg && !cfg.evolution) {
      cfg.evolution = {
        enabled: false,
        reproductionThresholdSEU: 135,
        mutationRate: 0.15,
        maxPopulationCap: 600,
      };
    }
    if (Array.isArray(p.animals)) {
      for (const rawAnimal of p.animals as Array<Record<string, unknown>>) {
        if (typeof rawAnimal.generation !== 'number') rawAnimal.generation = 1;
        if (rawAnimal.parentId === undefined) rawAnimal.parentId = null;
        if (typeof rawAnimal.freeEnergySurpriseBits !== 'number') rawAnimal.freeEnergySurpriseBits = 1.0;
        if (typeof rawAnimal.klDivergenceBits !== 'number') rawAnimal.klDivergenceBits = 0;
        if (typeof rawAnimal.localClockPhase !== 'number') rawAnimal.localClockPhase = 0;
        if (typeof rawAnimal.marketClearingPriceSEU !== 'number') rawAnimal.marketClearingPriceSEU = 0.025;
        if (Array.isArray(rawAnimal.machines)) {
          for (const m of rawAnimal.machines as Array<Record<string, unknown>>) {
            if (m.coupledFromMachineId === undefined) m.coupledFromMachineId = null;
            if (typeof m.contextOrder !== 'number') m.contextOrder = 2;
            if (typeof m.freeEnergySurpriseBits !== 'number') m.freeEnergySurpriseBits = 1.0;
            if (typeof m.klDivergenceBits !== 'number') m.klDivergenceBits = 0;
          }
        }
        if (Array.isArray(rawAnimal.recentSensoryEvents)) {
          for (const ev of rawAnimal.recentSensoryEvents as Array<Record<string, unknown>>) {
            if (typeof ev.transmittance !== 'number') ev.transmittance = ev.arrived ? 1 : 0;
            if (typeof ev.incidenceCosine !== 'number') ev.incidenceCosine = 1;
          }
        }
      }
    }
    parsed.schemaVersion = 2;
    version = 2;
    migrated = true;
    warnings.push('Migrated snapshot schema from v1 to v2 (initialized Phase 2 scientific fields).');
  }

  // Migration v2 -> v3 (Phase 3 propagating waves/fields & WebGPU compute backend ID normalization)
  if (version === 2 && parsed.payload && typeof parsed.payload === 'object') {
    const p = parsed.payload as Record<string, unknown>;
    if (!p.fieldState) {
      p.fieldState = {
        sphericalWaves: [],
        circularWaves: [],
        vortices: [],
        concentricBubbles: [],
        totalWaveEnergy: 0,
      };
    }
    const cfg = p.config as Record<string, unknown> | undefined;
    if (cfg && cfg.physicsBackend === 'future-gpu') {
      cfg.physicsBackend = 'webgpu-compute';
    }
    parsed.schemaVersion = 3;
    version = 3;
    migrated = true;
    warnings.push('Migrated snapshot schema from v2 to v3 (initialized Phase 3 wave/field state).');
  }

  // Migration v3 -> v4 (Phase 4 lineage genealogy records & stream regime flag)
  if (version === 3 && parsed.payload && typeof parsed.payload === 'object') {
    const p = parsed.payload as Record<string, unknown>;
    if (typeof p.streamRegimeInverted !== 'boolean') {
      p.streamRegimeInverted = false;
    }
    if (!Array.isArray(p.lineageRecords)) {
      const animals = Array.isArray(p.animals)
        ? (p.animals as Array<Record<string, unknown>>)
        : [];
      const tick = Number(p.tick ?? 0);
      p.lineageRecords = animals.map((a) => ({
        animalId: Number(a.id ?? 1),
        parentId: typeof a.parentId === 'number' ? a.parentId : null,
        founderId: typeof a.parentId === 'number' ? a.parentId : Number(a.id ?? 1),
        generation: Number(a.generation ?? 1),
        bornAtTick: Math.max(0, tick - Number(a.ageTicks ?? 0)),
        diedAtTick: a.alive === false ? tick : null,
        initialTopology: 'linear',
        lastPredictiveQuality: Number(a.predictiveQuality ?? 0.5),
        lastFreeEnergySurprise: Number(a.freeEnergySurpriseBits ?? 1.0),
        offspringCount: 0,
      }));
    }
    parsed.schemaVersion = 4;
    version = 4;
    migrated = true;
    warnings.push('Migrated snapshot schema from v3 to v4 (initialized Phase 4 lineage records).');
  }

  if (version !== CURRENT_SCHEMA_VERSION) {
    return {
      valid: false,
      migrated,
      error: `Unsupported snapshot schemaVersion: ${version}. Expected ${CURRENT_SCHEMA_VERSION}.`,
      warnings,
    };
  }

  const envelope = parsed as unknown as ISnapshotEnvelope;
  if (!envelope.payload || !envelope.payload.config || !envelope.payload.randomState) {
    return {
      valid: false,
      migrated,
      error: 'Snapshot payload is missing required config or randomState.',
      warnings,
    };
  }

  if (envelope.backends?.physics === 'future-gpu' || envelope.backends?.physics === 'webgpu-compute') {
    warnings.push(
      'Snapshot references WebGPU compute physics; worker will fall back to FastWorldPhysics if WebGPU is unavailable.'
    );
  }

  return {
    valid: true,
    migrated,
    envelope,
    warnings,
  };
}

async function getOpfsSnapshotsDir(): Promise<FileSystemDirectoryHandle | null> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage || !navigator.storage.getDirectory) {
      return null;
    }
    const root = await navigator.storage.getDirectory();
    return await root.getDirectoryHandle(OPFS_DIR_NAME, { create: true });
  } catch {
    return null;
  }
}

function openIndexedDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function sanitizeKey(name: string): string {
  const cleaned = name.toLowerCase().replace(/[^a-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '');
  return (cleaned || 'universe') + '-' + Date.now();
}

export class PersistenceService {
  async saveLocal(payload: ISnapshotPayload, customKey?: string): Promise<SavedUniverseMeta> {
    const envelope = await createSnapshotEnvelope(payload);
    const json = JSON.stringify(envelope);
    const key = customKey ?? sanitizeKey(payload.config.name);
    const bytes = new Blob([json]).size;

    const opfsDir = await getOpfsSnapshotsDir();
    if (opfsDir) {
      try {
        const fileHandle = await opfsDir.getFileHandle(`${key}.json`, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(json);
        await writable.close();
        return {
          key,
          name: payload.config.name,
          savedAtIso: envelope.savedAtIso,
          tick: payload.tick,
          population: payload.animals.length,
          physicsBackend: payload.config.physicsBackend,
          storageMedium: 'opfs',
          bytes,
        };
      } catch {
        // Fall through to IndexedDB
      }
    }

    const db = await openIndexedDb();
    if (!db) {
      throw new Error('Neither OPFS nor IndexedDB is available in this browser context.');
    }

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put({
        key,
        name: payload.config.name,
        savedAtIso: envelope.savedAtIso,
        tick: payload.tick,
        population: payload.animals.length,
        physicsBackend: payload.config.physicsBackend,
        bytes,
        json,
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    return {
      key,
      name: payload.config.name,
      savedAtIso: envelope.savedAtIso,
      tick: payload.tick,
      population: payload.animals.length,
      physicsBackend: payload.config.physicsBackend,
      storageMedium: 'indexeddb',
      bytes,
    };
  }

  async listLocal(): Promise<SavedUniverseMeta[]> {
    const results: SavedUniverseMeta[] = [];

    const opfsDir = await getOpfsSnapshotsDir();
    if (opfsDir) {
      try {
        const entries = (opfsDir as unknown as {
          entries: () => AsyncIterable<[string, FileSystemHandle]>;
        }).entries();
        for await (const [fileName, handle] of entries) {
          if (!fileName.endsWith('.json') || handle.kind !== 'file') continue;
          const file = await (handle as FileSystemFileHandle).getFile();
          const text = await file.text();
          try {
            const env = JSON.parse(text) as ISnapshotEnvelope;
            results.push({
              key: fileName.replace(/\.json$/, ''),
              name: env.payload?.config?.name ?? fileName,
              savedAtIso: env.savedAtIso ?? new Date(file.lastModified).toISOString(),
              tick: env.payload?.tick ?? 0,
              population: env.payload?.animals?.length ?? 0,
              physicsBackend: env.payload?.config?.physicsBackend ?? 'reference',
              storageMedium: 'opfs',
              bytes: file.size,
            });
          } catch {
            // Skip malformed file
          }
        }
      } catch {
        // Ignore OPFS iteration errors
      }
    }

    const db = await openIndexedDb();
    if (db) {
      const idbRows = await new Promise<SavedUniverseMeta[]>((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).getAll();
        req.onsuccess = () => {
          const rows = (req.result as Array<Record<string, unknown>>) || [];
          resolve(
            rows.map((r) => ({
              key: String(r.key),
              name: String(r.name ?? r.key),
              savedAtIso: String(r.savedAtIso ?? ''),
              tick: Number(r.tick ?? 0),
              population: Number(r.population ?? 0),
              physicsBackend: (r.physicsBackend as PhysicsBackendId) ?? 'reference',
              storageMedium: 'indexeddb',
              bytes: Number(r.bytes ?? 0),
            }))
          );
        };
        req.onerror = () => resolve([]);
      });

      const seen = new Set(results.map((r) => r.key));
      for (const row of idbRows) {
        if (!seen.has(row.key)) results.push(row);
      }
    }

    return results.sort((a, b) => b.savedAtIso.localeCompare(a.savedAtIso));
  }

  async loadLocal(key: string, medium: 'opfs' | 'indexeddb'): Promise<SnapshotValidationResult> {
    if (medium === 'opfs') {
      const opfsDir = await getOpfsSnapshotsDir();
      if (opfsDir) {
        try {
          const fh = await opfsDir.getFileHandle(`${key}.json`);
          const file = await fh.getFile();
          const text = await file.text();
          return validateAndMigrateSnapshot(text);
        } catch (err) {
          return {
            valid: false,
            migrated: false,
            error: `OPFS read failed: ${err instanceof Error ? err.message : String(err)}`,
            warnings: [],
          };
        }
      }
    }

    const db = await openIndexedDb();
    if (!db) {
      return { valid: false, migrated: false, error: 'IndexedDB unavailable.', warnings: [] };
    }

    const json = await new Promise<string | null>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(req.result?.json ?? null);
      req.onerror = () => resolve(null);
    });

    if (!json) {
      return { valid: false, migrated: false, error: `Snapshot '${key}' not found.`, warnings: [] };
    }

    return validateAndMigrateSnapshot(json);
  }

  async deleteLocal(key: string, medium: 'opfs' | 'indexeddb'): Promise<void> {
    if (medium === 'opfs') {
      const opfsDir = await getOpfsSnapshotsDir();
      if (opfsDir) {
        try {
          await opfsDir.removeEntry(`${key}.json`);
        } catch {
          // Ignore
        }
      }
    }
    const db = await openIndexedDb();
    if (db) {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    }
  }

  async exportToFile(payload: ISnapshotPayload): Promise<void> {
    const envelope = await createSnapshotEnvelope(payload);
    const json = JSON.stringify(envelope, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sanitizeKey(payload.config.name)}-tick-${payload.tick}.bu-snapshot.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}
