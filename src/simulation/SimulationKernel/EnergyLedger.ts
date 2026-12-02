import type { EnergyLedgerSnapshot } from '../../contracts/scientificContracts';

/**
 * Simulated Energy Accounting Ledger (SEU = Simulated Energy Units).
 * Strictly models internal simulation thermodynamics/cost accounting and is
 * explicitly separated from host electrical power measurements.
 */
export class EnergyLedger {
  private totalInjected = 0;
  private totalActiveInAnimals = 0;
  private totalMetabolicConsumed = 0;
  private totalLearningConsumed = 0;
  private totalMotorConsumed = 0;
  private totalSensoryConsumed = 0;
  private totalMarketVolume = 0;

  reset(initialInjected = 0): void {
    this.totalInjected = initialInjected;
    this.totalActiveInAnimals = initialInjected;
    this.totalMetabolicConsumed = 0;
    this.totalLearningConsumed = 0;
    this.totalMotorConsumed = 0;
    this.totalSensoryConsumed = 0;
    this.totalMarketVolume = 0;
  }

  restore(snapshot: EnergyLedgerSnapshot): void {
    this.totalInjected = snapshot.totalInjected;
    this.totalActiveInAnimals = snapshot.totalActiveInAnimals;
    this.totalMetabolicConsumed = snapshot.totalMetabolicConsumed;
    this.totalLearningConsumed = snapshot.totalLearningConsumed;
    this.totalMotorConsumed = snapshot.totalMotorConsumed;
    this.totalSensoryConsumed = snapshot.totalSensoryConsumed;
    this.totalMarketVolume = snapshot.totalMarketVolume;
  }

  recordInjection(amountSEU: number): void {
    if (amountSEU > 0) {
      this.totalInjected += amountSEU;
    }
  }

  recordMetabolic(amountSEU: number): void {
    if (amountSEU > 0) {
      this.totalMetabolicConsumed += amountSEU;
    }
  }

  recordLearning(amountSEU: number): void {
    if (amountSEU > 0) {
      this.totalLearningConsumed += amountSEU;
    }
  }

  recordMotor(amountSEU: number): void {
    if (amountSEU > 0) {
      this.totalMotorConsumed += amountSEU;
    }
  }

  recordSensory(amountSEU: number): void {
    if (amountSEU > 0) {
      this.totalSensoryConsumed += amountSEU;
    }
  }

  recordMarketTransfer(amountSEU: number): void {
    if (amountSEU > 0) {
      this.totalMarketVolume += amountSEU;
    }
  }

  setActiveAnimalEnergySum(sumSEU: number): void {
    this.totalActiveInAnimals = sumSEU;
  }

  getTotalConsumed(): number {
    return (
      this.totalMetabolicConsumed +
      this.totalLearningConsumed +
      this.totalMotorConsumed +
      this.totalSensoryConsumed
    );
  }

  snapshot(): EnergyLedgerSnapshot {
    const consumed = this.getTotalConsumed();
    const residual = this.totalInjected - (this.totalActiveInAnimals + consumed);
    return {
      unit: 'SEU',
      totalInjected: this.totalInjected,
      totalActiveInAnimals: this.totalActiveInAnimals,
      totalMetabolicConsumed: this.totalMetabolicConsumed,
      totalLearningConsumed: this.totalLearningConsumed,
      totalMotorConsumed: this.totalMotorConsumed,
      totalSensoryConsumed: this.totalSensoryConsumed,
      totalMarketVolume: this.totalMarketVolume,
      conservationResidual: residual,
    };
  }
}
