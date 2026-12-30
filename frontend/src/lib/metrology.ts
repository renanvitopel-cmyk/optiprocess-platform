/**
 * Calculos metrologicos de um ponto de calibracao: tolerancia a partir do criterio de
 * aceitacao do ativo, incerteza expandida pelo GUM (padrao + resolucao + repetibilidade)
 * e o resultado pela regra de decisao.
 *
 * Funcoes puras, sem banco. Copia identica de backend/src/lib/metrology.ts - aqui serve
 * para mostrar os valores enquanto o tecnico digita; o backend recalcula ao salvar e e' o
 * valor dele que vale. Mudou um, mude o outro.
 */

export type ToleranceModeValue = "PERCENT_FULL_SCALE" | "PERCENT_READING" | "ABSOLUTE";
export type UncertaintyModeValue = "ABSOLUTE" | "PERCENT_READING";
export type DecisionRuleValue = "SIMPLE" | "GUARD_BAND";

export interface ToleranceCriterion {
  toleranceMode?: ToleranceModeValue | null;
  toleranceValue?: number | null;
  rangeMin?: number | null;
  rangeMax?: number | null;
}

export interface StandardUncertainty {
  expandedUncertainty?: number | null;
  uncertaintyMode?: UncertaintyModeValue | null;
  uncertaintyK?: number | null;
}

export interface UncertaintyBudget {
  uStandard: number;
  uResolution: number;
  uRepeatability: number;
  uCombined: number;
  /** Graus de liberdade efetivos (Veff), ja truncados; null = infinito. */
  effectiveDof: number | null;
  /** Fator de abrangencia do ponto, da t de Student com Veff graus (95,45%). */
  k: number;
  expanded: number;
}

/** Media, erro (media - padrao) e desvio padrao amostral (n-1) das leituras. */
export function readingStats(readings: number[], standardValue: number | null | undefined) {
  const n = readings.length;
  const mean = n > 0 ? readings.reduce((a, b) => a + b, 0) / n : null;
  const error = mean != null && standardValue != null ? mean - standardValue : null;
  let deviation: number | null = null;
  if (n > 1 && mean != null) {
    deviation = Math.sqrt(readings.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (n - 1));
  }
  return { n, mean, error, deviation };
}

/**
 * Erro maximo admissivel no ponto. Um % cadastrado no proprio ponto do ativo (ex.: um
 * PT-100 de uma extrusora) tem precedencia sobre o criterio geral do ativo.
 * Devolve null quando nao da' para calcular - ai a tolerancia volta a ser digitada.
 */
export function pointTolerance(
  criterion: ToleranceCriterion | null | undefined,
  standardValue: number | null | undefined,
  registeredPointPercent?: number | null,
): number | null {
  if (registeredPointPercent != null && standardValue != null) {
    return Math.abs(standardValue) * (registeredPointPercent / 100);
  }
  if (!criterion?.toleranceMode || criterion.toleranceValue == null) return null;
  const value = criterion.toleranceValue;
  switch (criterion.toleranceMode) {
    case "ABSOLUTE":
      return Math.abs(value);
    case "PERCENT_READING":
      return standardValue == null ? null : Math.abs(standardValue) * (value / 100);
    case "PERCENT_FULL_SCALE": {
      // Fundo de escala = amplitude da faixa (max - min); sem o maximo nao ha base.
      if (criterion.rangeMax == null) return null;
      const span = Math.abs(criterion.rangeMax - (criterion.rangeMin ?? 0));
      return span * (value / 100);
    }
    default:
      return null;
  }
}

/** Incerteza-padrao (k=1) de um padrao no ponto: U do certificado / k do certificado. */
function standardPartial(s: StandardUncertainty, standardValue: number | null | undefined): number | null {
  if (s.expandedUncertainty == null) return null;
  const k = s.uncertaintyK && s.uncertaintyK > 0 ? s.uncertaintyK : 2;
  if (s.uncertaintyMode === "PERCENT_READING") {
    if (standardValue == null) return null;
    return (Math.abs(standardValue) * (s.expandedUncertainty / 100)) / k;
  }
  return Math.abs(s.expandedUncertainty) / k;
}

/** Probabilidade de abrangencia: 95,45%, a que da' k = 2,00 com infinitos graus. */
const COVERAGE_PROBABILITY = 0.9544997;
/** A partir daqui k arredonda para 2,00: na pratica, e no certificado, "infinito". */
const INFINITE_DOF = 1000;

/** Probabilidade de |T| <= t para a t de Student com graus inteiros (forma fechada). */
function studentTwoSided(t: number, dof: number): number {
  const theta = Math.atan(t / Math.sqrt(dof));
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  if (dof === 1) return (2 * theta) / Math.PI;
  const odd = dof % 2 === 1;
  let term = odd ? cos : 1;
  let sum = term;
  for (let i = odd ? 3 : 2; i <= dof - 2; i += 2) {
    term *= (cos * cos * (i - 1)) / i;
    sum += term;
  }
  return odd ? (2 / Math.PI) * (theta + sin * sum) : sin * sum;
}

const factorByDof = new Map<number, number>();

/** Fator de abrangencia k para 95,45% com esses graus de liberdade (null = infinito). Sai
 * com duas casas, como e' declarado, para U = k x uc fechar com o que esta impresso. */
export function coverageFactor(dof: number | null): number {
  if (dof == null || dof >= INFINITE_DOF) return 2;
  const n = Math.max(1, Math.floor(dof));
  const known = factorByDof.get(n);
  if (known != null) return known;
  let low = 1;
  let high = 20;
  for (let i = 0; i < 60; i++) {
    const mid = (low + high) / 2;
    if (studentTwoSided(mid, n) < COVERAGE_PROBABILITY) low = mid;
    else high = mid;
  }
  const k = round((low + high) / 2, 2);
  factorByDof.set(n, k);
  return k;
}

/** Graus de liberdade por tras do k declarado no certificado de um padrao: k = 2 quer dizer
 * infinitos; k maior (ex.: 2,18), os graus que levam a ele. */
function dofFromCoverageFactor(k: number): number {
  if (k <= 2) return Infinity;
  let low = 1;
  let high = INFINITE_DOF;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (coverageFactor(mid) <= k) high = mid;
    else low = mid + 1;
  }
  return low >= INFINITE_DOF ? Infinity : low;
}

/**
 * Orcamento de incerteza (GUM / EA-4/02), com as tres parcelas usuais de bancada:
 * - padrao: incerteza do certificado do(s) padrao(es), combinada em raiz da soma dos quadrados;
 * - resolucao do instrumento: distribuicao retangular, res / (2*raiz(3));
 * - repetibilidade: desvio padrao das leituras / raiz(n), com n-1 graus de liberdade.
 *
 * Com um ciclo so' (uma leitura subindo e uma descendo) nada foi repetido: a diferenca entre
 * as duas e' histerese, e entra no lugar da repetibilidade como distribuicao retangular,
 * h / (2*raiz(3)), com infinitos graus (EURAMET cg-17).
 *
 * Veff sai da formula de Welch-Satterthwaite, uc^4 / soma(ui^4 / vi); k sai da t de Student
 * com Veff graus; U = k x uc. Sem incerteza de nenhum padrao nao ha base: devolve null.
 */
export function uncertaintyBudget(input: {
  standards: StandardUncertainty[];
  standardValue: number | null | undefined;
  resolution?: number | null;
  deviation: number | null;
  n: number;
  /** Ciclos crescente/decrescente e as leituras, na ordem - so' importam com 1 ciclo. */
  cycles?: number | null;
  readings?: number[];
}): UncertaintyBudget | null {
  const partials = input.standards
    .map((s) => ({
      u: standardPartial(s, input.standardValue),
      dof: dofFromCoverageFactor(s.uncertaintyK && s.uncertaintyK > 0 ? s.uncertaintyK : 2),
    }))
    .filter((p): p is { u: number; dof: number } => p.u != null);
  if (partials.length === 0) return null;

  const uStandard = Math.sqrt(partials.reduce((acc, p) => acc + p.u ** 2, 0));
  const uResolution = input.resolution && input.resolution > 0 ? input.resolution / (2 * Math.sqrt(3)) : 0;
  const singleCycle = input.cycles === 1 && input.readings?.length === 2;
  const uRepeatability = singleCycle
    ? Math.abs(input.readings![0] - input.readings![1]) / (2 * Math.sqrt(3))
    : input.deviation != null && input.n > 1 ? input.deviation / Math.sqrt(input.n) : 0;
  const uCombined = Math.sqrt(uStandard ** 2 + uResolution ** 2 + uRepeatability ** 2);

  // Parcela com infinitos graus (resolucao, histerese, padrao com k = 2) nao entra na soma.
  const sum =
    partials.reduce((acc, p) => acc + p.u ** 4 / p.dof, 0) +
    (uRepeatability > 0 && !singleCycle ? uRepeatability ** 4 / (input.n - 1) : 0);
  const dof = sum > 0 ? uCombined ** 4 / sum : Infinity;
  // Trunca, nunca arredonda para cima: menos graus dao um k maior, a favor da seguranca. O
  // 1e-9 e' so para 2,9999999 (ruido de conta) nao virar 2.
  const effectiveDof = dof >= INFINITE_DOF ? null : Math.max(1, Math.floor(dof + 1e-9));
  const k = coverageFactor(effectiveDof);
  return { uStandard, uResolution, uRepeatability, uCombined, effectiveDof, k, expanded: k * uCombined };
}

/** Casas decimais para declarar um resultado: U com dois algarismos significativos, e o
 * resto da linha com as mesmas casas de U. */
export function resultDecimals(expandedUncertainty: number | null | undefined): number {
  if (!expandedUncertainty || !Number.isFinite(expandedUncertainty)) return 3;
  const u = Math.abs(expandedUncertainty);
  const casas = 1 - Math.floor(Math.log10(u));
  // 0,0996 com dois algarismos vira 0,10: uma casa a menos que a conta direta.
  const arredondado = Number(u.toPrecision(2));
  return Math.min(6, Math.max(0, Math.min(casas, 1 - Math.floor(Math.log10(arredondado) + 1e-12))));
}

/**
 * Histerese e erro fiducial, em % da amplitude da faixa.
 * - histerese: maior diferenca, no mesmo ponto e no mesmo ciclo, entre subir e descer
 *   (leituras na ordem crescente, decrescente, crescente, decrescente...);
 * - erro fiducial: maior |erro| entre os pontos.
 */
export function rangeIndicators(
  points: { readings: number[]; error: number | null | undefined }[],
  range: { rangeMin?: number | null; rangeMax?: number | null },
  cycles: number | null | undefined,
): { hysteresis: number | null; fiducialError: number | null } {
  const span = range.rangeMax == null ? 0 : Math.abs(range.rangeMax - (range.rangeMin ?? 0));
  if (span === 0 || points.length === 0) return { hysteresis: null, fiducialError: null };
  const errors = points.map((p) => p.error).filter((e): e is number => e != null);
  const gaps = cycles
    ? points.flatMap((p) =>
        Array.from({ length: cycles }, (_, c) => Math.abs(p.readings[2 * c] - p.readings[2 * c + 1])).filter(Number.isFinite),
      )
    : [];
  return {
    hysteresis: gaps.length ? (Math.max(...gaps) / span) * 100 : null,
    fiducialError: errors.length ? (Math.max(...errors.map(Math.abs)) / span) * 100 : null,
  };
}

/** Aprovado/reprovado pela regra de decisao da calibracao. */
export function pointResult(
  error: number | null,
  tolerance: number | null,
  expandedUncertainty: number | null,
  rule: DecisionRuleValue = "SIMPLE",
): "PASS" | "FAIL" | null {
  if (error == null || tolerance == null) return null;
  const margin = rule === "GUARD_BAND" ? Math.abs(error) + (expandedUncertainty ?? 0) : Math.abs(error);
  // Tolerancia de ponto flutuante: 0,1 + 0,2 nao pode reprovar um ponto exatamente no limite.
  return margin <= tolerance + 1e-9 ? "PASS" : "FAIL";
}

/** Arredonda para gravar sem ruido de ponto flutuante (0.30000000000000004). */
export function round(v: number, digits = 6): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

/** Pontos sugeridos distribuidos igualmente na faixa (ex.: 5 pontos = 0/25/50/75/100%). */
export function suggestedPoints(rangeMin: number, rangeMax: number, count: number): number[] {
  if (count < 2) return [rangeMax];
  const step = (rangeMax - rangeMin) / (count - 1);
  return Array.from({ length: count }, (_, i) => round(rangeMin + step * i, 6));
}
