/**
 * Modified Nodal Analysis (MNA) DC solver.
 *
 * Solves a resistive DC network with independent voltage/current sources:
 * node voltages for every net and branch current for every voltage source.
 * Resistive branch currents follow from Ohm's law on the solved voltages.
 *
 * The network is intentionally small (student circuits: tens of nets), so a
 * dense Gaussian elimination with partial pivoting is fast and deterministic.
 */

export interface MnaResistor {
  /** Stable id so callers can read the branch current back. */
  id: string;
  a: number; // node index, -1 = reference (ground)
  b: number;
  ohms: number;
}

export interface MnaVoltageSource {
  id: string;
  plus: number; // node index, -1 = reference
  minus: number;
  volts: number;
}

export interface MnaCurrentSource {
  id: string;
  from: number; // current flows from -> to
  to: number;
  amps: number;
}

export interface MnaResult {
  /** Voltage of every node index (reference excluded, always 0V). */
  nodeVoltages: number[];
  /** Branch current per element id (resistors and voltage sources). */
  branchCurrents: Record<string, number>;
  ok: boolean;
}

const GROUND = -1;

/**
 * Solve the network. `nodeCount` is the number of non-reference nodes.
 * A tiny leakage conductance to reference is added to every node so floating
 * sub-circuits stay solvable instead of making the matrix singular; at 1e-9 S
 * it does not measurably affect real circuits.
 */
export function solveMna(
  nodeCount: number,
  resistors: MnaResistor[],
  voltageSources: MnaVoltageSource[],
  currentSources: MnaCurrentSource[] = [],
): MnaResult {
  const n = nodeCount;
  const m = voltageSources.length;
  const size = n + m;
  const branchCurrents: Record<string, number> = {};
  if (size === 0) return { nodeVoltages: [], branchCurrents, ok: true };

  // Augmented matrix A x = z
  const A: number[][] = Array.from({ length: size }, () => new Array(size).fill(0));
  const z: number[] = new Array(size).fill(0);

  const stampConductance = (a: number, b: number, g: number) => {
    if (a !== GROUND) A[a][a] += g;
    if (b !== GROUND) A[b][b] += g;
    if (a !== GROUND && b !== GROUND) {
      A[a][b] -= g;
      A[b][a] -= g;
    }
  };

  for (let i = 0; i < n; i++) A[i][i] += 1e-9; // leakage to reference

  for (const r of resistors) {
    const ohms = Math.max(r.ohms, 1e-6);
    stampConductance(r.a, r.b, 1 / ohms);
  }

  for (const cs of currentSources) {
    if (cs.from !== GROUND) z[cs.from] -= cs.amps;
    if (cs.to !== GROUND) z[cs.to] += cs.amps;
  }

  voltageSources.forEach((vs, k) => {
    const row = n + k;
    if (vs.plus !== GROUND) {
      A[vs.plus][row] += 1;
      A[row][vs.plus] += 1;
    }
    if (vs.minus !== GROUND) {
      A[vs.minus][row] -= 1;
      A[row][vs.minus] -= 1;
    }
    z[row] = vs.volts;
  });

  // Gaussian elimination with partial pivoting
  const M = A.map((row, i) => [...row, z[i]]);
  for (let col = 0; col < size; col++) {
    let pivot = col;
    for (let r = col + 1; r < size; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    if (Math.abs(M[pivot][col]) < 1e-14) {
      // Singular (e.g. two ideal sources in parallel with no resistance).
      // Nudge the diagonal so we still return a usable approximation.
      M[col][col] += 1e-9;
      pivot = col;
    }
    if (pivot !== col) {
      const tmp = M[col];
      M[col] = M[pivot];
      M[pivot] = tmp;
    }
    const pivotVal = M[col][col];
    for (let r = col + 1; r < size; r++) {
      const factor = M[r][col] / pivotVal;
      if (factor === 0) continue;
      for (let c = col; c <= size; c++) M[r][c] -= factor * M[col][c];
    }
  }

  const x = new Array(size).fill(0);
  for (let r = size - 1; r >= 0; r--) {
    let sum = M[r][size];
    for (let c = r + 1; c < size; c++) sum -= M[r][c] * x[c];
    x[r] = Math.abs(M[r][r]) < 1e-14 ? 0 : sum / M[r][r];
  }

  const nodeVoltages = x.slice(0, n);
  const voltageOf = (node: number) => (node === GROUND ? 0 : nodeVoltages[node]);

  for (const r of resistors) {
    branchCurrents[r.id] = (voltageOf(r.a) - voltageOf(r.b)) / Math.max(r.ohms, 1e-6);
  }
  voltageSources.forEach((vs, k) => {
    // MNA branch current sign: positive when flowing from plus into the network
    // is the negative of the solved variable with our stamp convention.
    branchCurrents[vs.id] = -x[n + k];
  });

  const ok = nodeVoltages.every((v) => Number.isFinite(v));
  return { nodeVoltages, branchCurrents, ok };
}
