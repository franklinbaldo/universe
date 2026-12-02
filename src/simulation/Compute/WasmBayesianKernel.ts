/**
 * Real Binary WebAssembly Batch Compute Kernel (Phase 3 — Scale & Compute).
 *
 * Compiles genuine WebAssembly MVP bytecode directly in-browser / Node with zero
 * external build tooling and zero network dependencies. Executes Structure-of-Arrays
 * (SoA) Bayesian Beta posterior updates + Brier quality scoring and symplectic
 * kinematic chamber integration directly inside linear WebAssembly.Memory.
 *
 * Provenance: 'provisional-phase3' (cleanly replaceable with Rust/C++ canonical
 * UnifiedMachine WASM module from franklinbaldo/papers).
 */

function encodeU32(value: number): number[] {
  const out: number[] = [];
  let v = value >>> 0;
  do {
    let byte = v & 0x7f;
    v >>>= 7;
    if (v !== 0) byte |= 0x80;
    out.push(byte);
  } while (v !== 0);
  return out;
}

function encodeS32(value: number): number[] {
  const out: number[] = [];
  let v = value | 0;
  let more = true;
  while (more) {
    let byte = v & 0x7f;
    v >>= 7;
    const signBit = (byte & 0x40) !== 0;
    if ((v === 0 && !signBit) || (v === -1 && signBit)) {
      more = false;
    } else {
      byte |= 0x80;
    }
    out.push(byte);
  }
  return out;
}

function encodeF32(value: number): number[] {
  const buf = new ArrayBuffer(4);
  new DataView(buf).setFloat32(0, value, true);
  return Array.from(new Uint8Array(buf));
}

function encodeStr(str: string): number[] {
  const bytes = Array.from(str).map((c) => c.charCodeAt(0));
  return [...encodeU32(bytes.length), ...bytes];
}

function encodeSection(id: number, content: number[]): number[] {
  return [id, ...encodeU32(content.length), ...content];
}

function encodeVec(items: number[][]): number[] {
  const out = [...encodeU32(items.length)];
  for (const item of items) {
    out.push(...item);
  }
  return out;
}

const T_I32 = 0x7f;
const T_F32 = 0x7d;

/**
 * Builds a valid WebAssembly binary containing:
 *  - Exported linear memory (initial 16 pages = 1 MB, grows dynamically)
 *  - Exported `step_beta_batch(count, alphaOff, betaOff, bitOff, predOff, qualOff)`
 *  - Exported `step_kinematics_batch(count, dt, halfX, halfY, halfZ, pxOff, pyOff, pzOff, vxOff, vyOff, vzOff)`
 */
function buildWasmBinary(initialPages: number): Uint8Array<ArrayBuffer> {
  // Type 0: (i32, i32, i32, i32, i32, i32) -> ()
  const typeBeta = [0x60, 6, T_I32, T_I32, T_I32, T_I32, T_I32, T_I32, 0];
  // Type 1: (i32, f32, f32, f32, f32, i32, i32, i32, i32, i32, i32) -> ()
  const typeKin = [
    0x60,
    11,
    T_I32,
    T_F32,
    T_F32,
    T_F32,
    T_F32,
    T_I32,
    T_I32,
    T_I32,
    T_I32,
    T_I32,
    T_I32,
    0,
  ];

  const typeSection = encodeSection(1, encodeVec([typeBeta, typeKin]));
  const funcSection = encodeSection(3, encodeVec([[0], [1]]));
  // Memory section: 1 memory with min = initialPages, no max
  const memSection = encodeSection(5, encodeVec([[0x00, ...encodeU32(initialPages)]]));

  const exportSection = encodeSection(
    7,
    encodeVec([
      [...encodeStr('memory'), 0x02, 0],
      [...encodeStr('step_beta_batch'), 0x00, 0],
      [...encodeStr('step_kinematics_batch'), 0x00, 1],
    ])
  );

  // Function 0: step_beta_batch
  // params: 0=count, 1=alphaOff, 2=betaOff, 3=bitOff, 4=predOff, 5=qualOff
  // locals: 6=i (i32), 7=byteIdx (i32), 8=a (f32), 9=b (f32), 10=bit (f32), 11=p (f32), 12=err (f32)
  const betaBody: number[] = [
    // 2 local groups: (2 x i32), (5 x f32)
    2,
    2,
    T_I32,
    5,
    T_F32,
    // block $exit
    0x02,
    0x40,
    // loop $cont
    0x03,
    0x40,
    // if (i >= count) br $exit
    0x20, 6, // local.get 6 (i)
    0x20, 0, // local.get 0 (count)
    0x4e, // i32.ge_s
    0x0d, 1, // br_if 1

    // byteIdx = i << 2
    0x20, 6,
    0x41, ...encodeS32(2),
    0x74, // i32.shl
    0x21, 7, // local.set 7

    // a = f32.load(alphaOff + byteIdx)
    0x20, 1, 0x20, 7, 0x6a, 0x2a, 2, 0, 0x21, 8,
    // b = f32.load(betaOff + byteIdx)
    0x20, 2, 0x20, 7, 0x6a, 0x2a, 2, 0, 0x21, 9,
    // bit = f32.load(bitOff + byteIdx)
    0x20, 3, 0x20, 7, 0x6a, 0x2a, 2, 0, 0x21, 10,

    // p = a / (a + b)
    0x20, 8,
    0x20, 8, 0x20, 9, 0x92, // f32.add
    0x95, // f32.div
    0x21, 11, // local.set 11

    // pred[i] = p
    0x20, 4, 0x20, 7, 0x6a,
    0x20, 11,
    0x38, 2, 0, // f32.store

    // err = bit - p
    0x20, 10, 0x20, 11, 0x93, 0x21, 12,
    // qual[i] = 1.0 - err * err
    0x20, 5, 0x20, 7, 0x6a,
    0x43, ...encodeF32(1.0),
    0x20, 12, 0x20, 12, 0x94, // f32.mul
    0x93, // f32.sub
    0x38, 2, 0,

    // alpha[i] = a + bit
    0x20, 1, 0x20, 7, 0x6a,
    0x20, 8, 0x20, 10, 0x92,
    0x38, 2, 0,

    // beta[i] = b + (1.0 - bit)
    0x20, 2, 0x20, 7, 0x6a,
    0x20, 9,
    0x43, ...encodeF32(1.0), 0x20, 10, 0x93,
    0x92,
    0x38, 2, 0,

    // i = i + 1
    0x20, 6, 0x41, ...encodeS32(1), 0x6a, 0x21, 6,
    // br $cont
    0x0c, 0,
    // end loop, end block, end func
    0x0b,
    0x0b,
    0x0b,
  ];

  // Helper to emit axis integration & bounce inside step_kinematics_batch
  // locals: 11=i, 12=byteIdx, 13=p (f32), 14=v (f32)
  const emitAxis = (posParam: number, velParam: number, halfParam: number): number[] => [
    // v = vel[i] * 0.985
    0x20, velParam, 0x20, 12, 0x6a, 0x2a, 2, 0,
    0x43, ...encodeF32(0.985),
    0x94,
    0x21, 14,

    // p = pos[i] + v * dt
    0x20, posParam, 0x20, 12, 0x6a, 0x2a, 2, 0,
    0x20, 14, 0x20, 1, 0x94,
    0x92,
    0x21, 13,

    // if (p > half) { p = half; v = -v * 0.85; }
    0x20, 13, 0x20, halfParam, 0x5e, // f32.gt
    0x04, 0x40,
    0x20, halfParam, 0x21, 13,
    0x20, 14, 0x8c, 0x43, ...encodeF32(0.85), 0x94, 0x21, 14,
    0x0b,

    // if (p < -half) { p = -half; v = -v * 0.85; }
    0x20, 13, 0x20, halfParam, 0x8c, 0x5d, // f32.lt
    0x04, 0x40,
    0x20, halfParam, 0x8c, 0x21, 13,
    0x20, 14, 0x8c, 0x43, ...encodeF32(0.85), 0x94, 0x21, 14,
    0x0b,

    // pos[i] = p; vel[i] = v
    0x20, posParam, 0x20, 12, 0x6a, 0x20, 13, 0x38, 2, 0,
    0x20, velParam, 0x20, 12, 0x6a, 0x20, 14, 0x38, 2, 0,
  ];

  // Function 1: step_kinematics_batch
  const kinBody: number[] = [
    2,
    2,
    T_I32, // 11=i, 12=byteIdx
    2,
    T_F32, // 13=p, 14=v
    0x02, 0x40,
    0x03, 0x40,
    0x20, 11, 0x20, 0, 0x4e, 0x0d, 1,
    0x20, 11, 0x41, ...encodeS32(2), 0x74, 0x21, 12,
    ...emitAxis(5, 8, 2),
    ...emitAxis(6, 9, 3),
    ...emitAxis(7, 10, 4),
    0x20, 11, 0x41, ...encodeS32(1), 0x6a, 0x21, 11,
    0x0c, 0,
    0x0b,
    0x0b,
    0x0b,
  ];

  const codeSection = encodeSection(
    10,
    encodeVec([
      [...encodeU32(betaBody.length), ...betaBody],
      [...encodeU32(kinBody.length), ...kinBody],
    ])
  );

  const arr = new Uint8Array(
    new ArrayBuffer(
      8 +
        typeSection.length +
        funcSection.length +
        memSection.length +
        exportSection.length +
        codeSection.length
    )
  );
  arr.set([
    0x00, 0x61, 0x73, 0x6d, // magic
    0x01, 0x00, 0x00, 0x00, // version 1
    ...typeSection,
    ...funcSection,
    ...memSection,
    ...exportSection,
    ...codeSection,
  ]);
  return arr;
}

interface WasmKernelExports {
  memory: WebAssembly.Memory;
  step_beta_batch: (
    count: number,
    alphaOff: number,
    betaOff: number,
    bitOff: number,
    predOff: number,
    qualOff: number
  ) => void;
  step_kinematics_batch: (
    count: number,
    dt: number,
    halfX: number,
    halfY: number,
    halfZ: number,
    pxOff: number,
    pyOff: number,
    pzOff: number,
    vxOff: number,
    vyOff: number,
    vzOff: number
  ) => void;
}

export class WasmBayesianKernel {
  readonly provenance = 'provisional-phase3' as const;
  private exports: WasmKernelExports | null = null;
  private capacity = 0;
  private runtimeMode: 'wasm-binary' | 'js-fallback' = 'js-fallback';

  // Offsets inside linear WASM memory (or JS fallback arrays)
  private alphaOff = 0;
  private betaOff = 0;
  private bitOff = 0;
  private predOff = 0;
  private qualOff = 0;

  private pxOff = 0;
  private pyOff = 0;
  private pzOff = 0;
  private vxOff = 0;
  private vyOff = 0;
  private vzOff = 0;

  // Views over active memory
  alphaView = new Float32Array(0);
  betaView = new Float32Array(0);
  bitView = new Float32Array(0);
  predView = new Float32Array(0);
  qualView = new Float32Array(0);

  pxView = new Float32Array(0);
  pyView = new Float32Array(0);
  pzView = new Float32Array(0);
  vxView = new Float32Array(0);
  vyView = new Float32Array(0);
  vzView = new Float32Array(0);

  constructor(initialCapacity = 4096) {
    this.ensureCapacity(initialCapacity);
  }

  getRuntimeMode(): 'wasm-binary' | 'js-fallback' {
    return this.runtimeMode;
  }

  getCapacity(): number {
    return this.capacity;
  }

  ensureCapacity(requiredCount: number): void {
    const needed = Math.max(256, requiredCount);
    if (needed <= this.capacity && this.alphaView.length >= needed) return;

    let nextCap = Math.max(512, this.capacity || 512);
    while (nextCap < needed) nextCap *= 2;
    this.capacity = nextCap;

    // 11 float32 arrays of length nextCap
    const bytesPerArray = nextCap * 4;
    const totalBytes = bytesPerArray * 11;
    const pagesNeeded = Math.ceil(totalBytes / 65536) + 1;

    try {
      if (typeof WebAssembly !== 'undefined') {
        if (!this.exports) {
          const binary = buildWasmBinary(Math.max(8, pagesNeeded));
          const mod = new WebAssembly.Module(binary);
          const inst = new WebAssembly.Instance(mod);
          this.exports = inst.exports as unknown as WasmKernelExports;
          this.runtimeMode = 'wasm-binary';
        } else {
          const currentPages = this.exports.memory.buffer.byteLength / 65536;
          if (currentPages < pagesNeeded) {
            this.exports.memory.grow(pagesNeeded - currentPages);
          }
        }
      }
    } catch {
      this.exports = null;
      this.runtimeMode = 'js-fallback';
    }

    const buf = this.exports
      ? this.exports.memory.buffer
      : new ArrayBuffer(totalBytes);

    this.alphaOff = 0;
    this.betaOff = bytesPerArray * 1;
    this.bitOff = bytesPerArray * 2;
    this.predOff = bytesPerArray * 3;
    this.qualOff = bytesPerArray * 4;

    this.pxOff = bytesPerArray * 5;
    this.pyOff = bytesPerArray * 6;
    this.pzOff = bytesPerArray * 7;
    this.vxOff = bytesPerArray * 8;
    this.vyOff = bytesPerArray * 9;
    this.vzOff = bytesPerArray * 10;

    this.alphaView = new Float32Array(buf, this.alphaOff, nextCap);
    this.betaView = new Float32Array(buf, this.betaOff, nextCap);
    this.bitView = new Float32Array(buf, this.bitOff, nextCap);
    this.predView = new Float32Array(buf, this.predOff, nextCap);
    this.qualView = new Float32Array(buf, this.qualOff, nextCap);

    this.pxView = new Float32Array(buf, this.pxOff, nextCap);
    this.pyView = new Float32Array(buf, this.pyOff, nextCap);
    this.pzView = new Float32Array(buf, this.pzOff, nextCap);
    this.vxView = new Float32Array(buf, this.vxOff, nextCap);
    this.vyView = new Float32Array(buf, this.vyOff, nextCap);
    this.vzView = new Float32Array(buf, this.vzOff, nextCap);
  }

  /**
   * Executes batch Beta posterior update + Brier predictive quality directly inside
   * compiled WebAssembly linear memory.
   */
  stepBetaBatch(count: number): void {
    const n = Math.min(count, this.capacity);
    if (n <= 0) return;

    if (this.exports) {
      this.exports.step_beta_batch(
        n,
        this.alphaOff,
        this.betaOff,
        this.bitOff,
        this.predOff,
        this.qualOff
      );
      return;
    }

    // Exact JS fallback with identical float32 semantics
    for (let i = 0; i < n; i++) {
      const a = this.alphaView[i];
      const b = this.betaView[i];
      const bit = this.bitView[i];
      const p = a / (a + b);
      this.predView[i] = p;
      const err = bit - p;
      this.qualView[i] = 1 - err * err;
      this.alphaView[i] = a + bit;
      this.betaView[i] = b + (1 - bit);
    }
  }

  /**
   * Executes batch SoA kinematic integration & elastic chamber reflection inside WASM.
   */
  stepKinematicsBatch(
    count: number,
    dt: number,
    halfX: number,
    halfY: number,
    halfZ: number
  ): void {
    const n = Math.min(count, this.capacity);
    if (n <= 0) return;

    if (this.exports) {
      this.exports.step_kinematics_batch(
        n,
        dt,
        halfX,
        halfY,
        halfZ,
        this.pxOff,
        this.pyOff,
        this.pzOff,
        this.vxOff,
        this.vyOff,
        this.vzOff
      );
      return;
    }

    const damp = 0.985;
    for (let i = 0; i < n; i++) {
      let vx = this.vxView[i] * damp;
      let px = this.pxView[i] + vx * dt;
      if (px > halfX) { px = halfX; vx = -vx * 0.85; }
      if (px < -halfX) { px = -halfX; vx = -vx * 0.85; }
      this.pxView[i] = px; this.vxView[i] = vx;

      let vy = this.vyView[i] * damp;
      let py = this.pyView[i] + vy * dt;
      if (py > halfY) { py = halfY; vy = -vy * 0.85; }
      if (py < -halfY) { py = -halfY; vy = -vy * 0.85; }
      this.pyView[i] = py; this.vyView[i] = vy;

      let vz = this.vzView[i] * damp;
      let pz = this.pzView[i] + vz * dt;
      if (pz > halfZ) { pz = halfZ; vz = -vz * 0.85; }
      if (pz < -halfZ) { pz = -halfZ; vz = -vz * 0.85; }
      this.pzView[i] = pz; this.vzView[i] = vz;
    }
  }
}
