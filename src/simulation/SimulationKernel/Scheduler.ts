/**
 * Deterministic fixed-timestep scheduler decoupled from visual rendering FPS.
 * Hardware speed or timeDilationFactor adjusts how many ticks execute per wall-clock
 * second, NEVER the fixed scientific dt passed to physics or Bayesian updates.
 */
export class Scheduler {
  private tickCount = 0;
  private running = false;
  private targetHz: number;
  private speedMultiplier = 1;
  private timeDilationFactor = 1;
  private accumulatorMs = 0;
  private maxTicksPerBatch = 12;

  constructor(targetHz = 30) {
    this.targetHz = Math.max(1, targetHz);
  }

  getFixedDt(): number {
    return 1 / this.targetHz;
  }

  getTick(): number {
    return this.tickCount;
  }

  setTick(tick: number): void {
    this.tickCount = Math.max(0, Math.floor(tick));
  }

  isRunning(): boolean {
    return this.running;
  }

  start(): void {
    this.running = true;
  }

  pause(): void {
    this.running = false;
    this.accumulatorMs = 0;
  }

  setTargetHz(hz: number): void {
    this.targetHz = Math.max(1, Math.min(240, hz));
  }

  getTargetHz(): number {
    return this.targetHz;
  }

  setSpeedMultiplier(multiplier: number): void {
    this.speedMultiplier = Math.max(0.1, Math.min(20, multiplier));
  }

  getSpeedMultiplier(): number {
    return this.speedMultiplier;
  }

  /**
   * Hardware adaptation Step 6: slows wall-clock simulation pacing without
   * altering fixed scientific dt or any deterministic equation.
   */
  setTimeDilationFactor(factor: number): void {
    this.timeDilationFactor = Math.max(0.1, Math.min(1.0, factor));
  }

  getTimeDilationFactor(): number {
    return this.timeDilationFactor;
  }

  /**
   * Advances exactly one deterministic tick regardless of running state.
   */
  stepSingle(onTick: (tick: number, fixedDt: number) => void): number {
    this.tickCount += 1;
    onTick(this.tickCount, this.getFixedDt());
    return this.tickCount;
  }

  /**
   * Consumes wall-clock elapsed milliseconds and runs the corresponding count
   * of fixed-timestep scientific ticks (bounded to avoid spiral-of-death).
   */
  advanceWallClock(
    elapsedMs: number,
    headlessBurst: boolean,
    onTick: (tick: number, fixedDt: number) => void
  ): number {
    if (!this.running) return 0;

    const fixedDt = this.getFixedDt();
    if (headlessBurst) {
      // In Headless mode, maximize throughput within a short 12ms budget per pump
      const budgetStart = performance.now();
      let executed = 0;
      const cap = Math.max(8, Math.round(32 * this.speedMultiplier));
      while (executed < cap && performance.now() - budgetStart < 12) {
        this.tickCount += 1;
        onTick(this.tickCount, fixedDt);
        executed++;
      }
      return executed;
    }

    const effectiveIntervalMs = (1000 / this.targetHz) / (this.speedMultiplier * this.timeDilationFactor);
    const clampedElapsed = Math.min(elapsedMs, effectiveIntervalMs * this.maxTicksPerBatch);
    this.accumulatorMs += clampedElapsed;

    let executed = 0;
    while (this.accumulatorMs >= effectiveIntervalMs && executed < this.maxTicksPerBatch) {
      this.accumulatorMs -= effectiveIntervalMs;
      this.tickCount += 1;
      onTick(this.tickCount, fixedDt);
      executed++;
    }
    return executed;
  }
}
