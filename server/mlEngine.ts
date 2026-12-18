import fs from 'node:fs';
import path from 'node:path';
import { getAllMlModels, getMlModelMetadata, saveMlModelMetadata } from './db.ts';
import {
  fetchHistoricalWeather,
  fetchOpenMeteoForecast,
  HistoricalHourlyObservation,
} from './weatherService.ts';

const MODELS_DIR = path.resolve(process.cwd(), 'data/ml_models');
if (!fs.existsSync(MODELS_DIR)) {
  fs.mkdirSync(MODELS_DIR, { recursive: true });
}

export interface RegressionMetrics {
  modelName: 'Linear Regression' | 'Random Forest' | 'Gradient Boosting';
  mae: number;
  rmse: number;
  r2: number;
}

export interface HistoricalComparisonPoint {
  time: string;
  label: string;
  actualTemp: number;
  predictedTemp: number;
  linearTemp: number;
}

export interface MlHourlyPredictionPoint {
  time: string;
  hourLabel: string;
  predictedTemp: number;
  predictedHumidity: number;
  predictedPrecipitation: number;
  predictedWindSpeed: number;
  rainLikelihood: number;
  weatherTrend: 'Warming' | 'Cooling' | 'Steady';
}

export interface SerializedTreeNode {
  leafValue?: number;
  featureIndex?: number;
  threshold?: number;
  left?: SerializedTreeNode;
  right?: SerializedTreeNode;
}

export interface SerializedLinearModel {
  kind: 'linear';
  means: number[];
  stds: number[];
  weights: number[];
  bias: number;
}

export interface SerializedForestModel {
  kind: 'random_forest';
  trees: SerializedTreeNode[];
}

export interface SerializedGbmModel {
  kind: 'gradient_boosting';
  basePrediction: number;
  learningRate: number;
  trees: SerializedTreeNode[];
}

export type AnySerializedModel =
  | SerializedLinearModel
  | SerializedForestModel
  | SerializedGbmModel;

export interface SavedLocationModelBundle {
  locationKey: string;
  locationName: string;
  trainedAt: string;
  startDate: string;
  endDate: string;
  sampleCount: number;
  trainCount: number;
  testCount: number;
  bestModelName: 'Linear Regression' | 'Random Forest' | 'Gradient Boosting';
  featureNames: string[];
  comparisonMetrics: RegressionMetrics[];
  targetMetrics: {
    temperature: RegressionMetrics;
    humidity: RegressionMetrics;
    precipitation: RegressionMetrics;
    windSpeed: RegressionMetrics;
  };
  historicalComparison: HistoricalComparisonPoint[];
  models: {
    temperature: AnySerializedModel;
    humidity: AnySerializedModel;
    precipitation: AnySerializedModel;
    windSpeed: AnySerializedModel;
  };
}

interface CleanObservation {
  time: string;
  temperature: number;
  humidity: number;
  pressure: number;
  windSpeed: number;
  windDirection: number;
  precipitation: number;
  cloudCover: number;
  solarRadiation: number;
}

interface EngineeredDataset {
  features: number[][];
  targets: {
    temperature: number[];
    humidity: number[];
    precipitation: number[];
    windSpeed: number[];
  };
  timestamps: string[];
}

const FEATURE_NAMES = [
  'temperature',
  'humidity',
  'pressure',
  'wind_speed',
  'wind_dir_sin',
  'wind_dir_cos',
  'precipitation',
  'cloud_cover',
  'solar_radiation',
  'hour_sin',
  'hour_cos',
  'month_sin',
  'month_cos',
  'season_norm',
  'temp_lag_1h',
  'temp_lag_3h',
  'temp_lag_6h',
  'temp_lag_24h',
  'pressure_diff_3h',
  'humidity_lag_3h',
];

function sanitizeLocationKey(lat: number, lon: number): string {
  return `${lat.toFixed(2)}_${lon.toFixed(2)}`;
}

function getModelFilePath(locationKey: string): string {
  const safeKey = locationKey.replace(/[^a-zA-Z0-9._-]/g, '_');
  const resolved = path.resolve(MODELS_DIR, `${safeKey}.json`);
  if (!resolved.startsWith(MODELS_DIR + path.sep)) {
    throw new Error('Invalid model path');
  }
  return resolved;
}

function cleanObservations(raw: HistoricalHourlyObservation[]): CleanObservation[] {
  const cleaned: CleanObservation[] = [];
  let lastValid: CleanObservation | null = null;

  for (const row of raw) {
    if (
      row.temperature === null ||
      row.humidity === null ||
      row.pressure === null ||
      row.windSpeed === null
    ) {
      // Forward fill short 1-2 hour gaps only if prior observation exists
      if (lastValid) {
        cleaned.push({
          ...lastValid,
          time: row.time,
          precipitation: row.precipitation ?? 0,
          cloudCover: row.cloudCover ?? lastValid.cloudCover,
          solarRadiation: row.solarRadiation ?? lastValid.solarRadiation,
        });
      }
      continue;
    }

    const item: CleanObservation = {
      time: row.time,
      temperature: row.temperature,
      humidity: row.humidity,
      pressure: row.pressure,
      windSpeed: row.windSpeed,
      windDirection: row.windDirection ?? lastValid?.windDirection ?? 180,
      precipitation: row.precipitation ?? 0,
      cloudCover: row.cloudCover ?? lastValid?.cloudCover ?? 50,
      solarRadiation: row.solarRadiation ?? 0,
    };
    cleaned.push(item);
    lastValid = item;
  }

  return cleaned;
}

function buildFeatureVector(
  current: CleanObservation,
  lag1: CleanObservation,
  lag3: CleanObservation,
  lag6: CleanObservation,
  lag24: CleanObservation
): number[] {
  const datePart = current.time.slice(0, 10);
  const hour = Number(current.time.slice(11, 13)) || 0;
  const month = Number(datePart.slice(5, 7)) || 1;
  const seasonIdx = Math.floor(((month % 12) / 3)); // 0 winter, 1 spring, 2 summer, 3 fall

  const hourRad = (2 * Math.PI * hour) / 24;
  const monthRad = (2 * Math.PI * (month - 1)) / 12;
  const windRad = (current.windDirection * Math.PI) / 180;

  return [
    current.temperature,
    current.humidity,
    current.pressure,
    current.windSpeed,
    Math.sin(windRad),
    Math.cos(windRad),
    current.precipitation,
    current.cloudCover,
    current.solarRadiation,
    Math.sin(hourRad),
    Math.cos(hourRad),
    Math.sin(monthRad),
    Math.cos(monthRad),
    seasonIdx / 3,
    lag1.temperature,
    lag3.temperature,
    lag6.temperature,
    lag24.temperature,
    current.pressure - lag3.pressure,
    lag3.humidity,
  ];
}

function buildEngineeredDataset(obs: CleanObservation[]): EngineeredDataset {
  const features: number[][] = [];
  const temperature: number[] = [];
  const humidity: number[] = [];
  const precipitation: number[] = [];
  const windSpeed: number[] = [];
  const timestamps: string[] = [];

  // Start at 24 so lag_24h is genuine, stop at len - 1 so next-hour target y_{t+1} exists
  for (let i = 24; i < obs.length - 1; i++) {
    const x = buildFeatureVector(obs[i], obs[i - 1], obs[i - 3], obs[i - 6], obs[i - 24]);
    const next = obs[i + 1];
    features.push(x);
    temperature.push(next.temperature);
    humidity.push(next.humidity);
    precipitation.push(next.precipitation);
    windSpeed.push(next.windSpeed);
    timestamps.push(next.time);
  }

  return {
    features,
    targets: { temperature, humidity, precipitation, windSpeed },
    timestamps,
  };
}

// --- Linear Regression (Ridge-regularized OLS via Gaussian Elimination) ---
function trainLinearRegression(X: number[][], y: number[], ridgeLambda = 1.0): SerializedLinearModel {
  const n = X.length;
  const d = X[0].length;

  const means = new Array<number>(d).fill(0);
  const stds = new Array<number>(d).fill(0);

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < d; j++) means[j] += X[i][j];
  }
  for (let j = 0; j < d; j++) means[j] /= n;

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < d; j++) {
      const diff = X[i][j] - means[j];
      stds[j] += diff * diff;
    }
  }
  for (let j = 0; j < d; j++) {
    stds[j] = Math.sqrt(stds[j] / n) || 1;
  }

  let yMean = 0;
  for (let i = 0; i < n; i++) yMean += y[i];
  yMean /= n;

  // Build normal equations A = Z^T Z + lambda*I, b = Z^T (y - yMean)
  const A: number[][] = Array.from({ length: d }, () => new Array<number>(d).fill(0));
  const b = new Array<number>(d).fill(0);

  for (let i = 0; i < n; i++) {
    const z = new Array<number>(d);
    for (let j = 0; j < d; j++) z[j] = (X[i][j] - means[j]) / stds[j];
    const yc = y[i] - yMean;
    for (let j = 0; j < d; j++) {
      b[j] += z[j] * yc;
      for (let k = j; k < d; k++) {
        A[j][k] += z[j] * z[k];
      }
    }
  }

  for (let j = 0; j < d; j++) {
    for (let k = 0; k < j; k++) A[j][k] = A[k][j];
    A[j][j] += ridgeLambda;
  }

  // Gaussian elimination with partial pivoting
  const aug = A.map((row, idx) => [...row, b[idx]]);
  for (let col = 0; col < d; col++) {
    let pivotRow = col;
    for (let r = col + 1; r < d; r++) {
      if (Math.abs(aug[r][col]) > Math.abs(aug[pivotRow][col])) pivotRow = r;
    }
    [aug[col], aug[pivotRow]] = [aug[pivotRow], aug[col]];
    const pivot = aug[col][col] || 1e-9;
    for (let c = col; c <= d; c++) aug[col][c] /= pivot;
    for (let r = 0; r < d; r++) {
      if (r === col) continue;
      const factor = aug[r][col];
      for (let c = col; c <= d; c++) aug[r][c] -= factor * aug[col][c];
    }
  }

  const weights = aug.map((row) => row[d]);
  return { kind: 'linear', means, stds, weights, bias: yMean };
}

function predictLinear(model: SerializedLinearModel, x: number[]): number {
  let sum = model.bias;
  for (let j = 0; j < x.length; j++) {
    sum += ((x[j] - model.means[j]) / model.stds[j]) * model.weights[j];
  }
  return sum;
}

// --- Deterministic PRNG for reproducible tree splits ---
function createRng(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// --- CART Regression Tree ---
function buildRegressionTree(
  X: number[][],
  y: number[],
  indices: number[],
  depth: number,
  maxDepth: number,
  minSamplesLeaf: number,
  maxFeatures: number,
  rng: () => number
): SerializedTreeNode {
  let sum = 0;
  for (const idx of indices) sum += y[idx];
  const mean = sum / indices.length;

  if (depth >= maxDepth || indices.length < minSamplesLeaf * 2) {
    return { leafValue: Number(mean.toFixed(5)) };
  }

  const totalFeatures = X[0].length;
  const candidateFeatures: number[] = [];
  if (maxFeatures >= totalFeatures) {
    for (let f = 0; f < totalFeatures; f++) candidateFeatures.push(f);
  } else {
    const pool = Array.from({ length: totalFeatures }, (_, i) => i);
    for (let k = 0; k < maxFeatures; k++) {
      const pick = Math.floor(rng() * (pool.length - k));
      candidateFeatures.push(pool[pick]);
      pool[pick] = pool[pool.length - 1 - k];
    }
  }

  let bestFeature = -1;
  let bestThreshold = 0;
  let bestScore = Infinity;

  // Use quantile thresholds (up to 12 candidate splits per feature) for speed and clean generalization
  for (const f of candidateFeatures) {
    const vals = indices.map((idx) => X[idx][f]).sort((a, b) => a - b);
    const minVal = vals[0];
    const maxVal = vals[vals.length - 1];
    if (maxVal - minVal < 1e-9) continue;

    const numBins = Math.min(12, vals.length - 1);
    for (let b = 1; b <= numBins; b++) {
      const qIdx = Math.floor((b / (numBins + 1)) * vals.length);
      const threshold = vals[qIdx];

      let leftCount = 0;
      let leftSum = 0;
      let leftSq = 0;
      let rightCount = 0;
      let rightSum = 0;
      let rightSq = 0;

      for (const idx of indices) {
        const val = y[idx];
        if (X[idx][f] <= threshold) {
          leftCount++;
          leftSum += val;
          leftSq += val * val;
        } else {
          rightCount++;
          rightSum += val;
          rightSq += val * val;
        }
      }

      if (leftCount < minSamplesLeaf || rightCount < minSamplesLeaf) continue;

      const leftSse = leftSq - (leftSum * leftSum) / leftCount;
      const rightSse = rightSq - (rightSum * rightSum) / rightCount;
      const score = leftSse + rightSse;

      if (score < bestScore) {
        bestScore = score;
        bestFeature = f;
        bestThreshold = threshold;
      }
    }
  }

  if (bestFeature === -1) {
    return { leafValue: Number(mean.toFixed(5)) };
  }

  const leftIdx: number[] = [];
  const rightIdx: number[] = [];
  for (const idx of indices) {
    if (X[idx][bestFeature] <= bestThreshold) leftIdx.push(idx);
    else rightIdx.push(idx);
  }

  return {
    featureIndex: bestFeature,
    threshold: Number(bestThreshold.toFixed(5)),
    left: buildRegressionTree(X, y, leftIdx, depth + 1, maxDepth, minSamplesLeaf, maxFeatures, rng),
    right: buildRegressionTree(X, y, rightIdx, depth + 1, maxDepth, minSamplesLeaf, maxFeatures, rng),
  };
}

function predictTree(node: SerializedTreeNode, x: number[]): number {
  let curr = node;
  while (curr.leafValue === undefined) {
    const f = curr.featureIndex!;
    const thresh = curr.threshold!;
    curr = x[f] <= thresh ? curr.left! : curr.right!;
  }
  return curr.leafValue;
}

// --- Random Forest Regression ---
function trainRandomForest(X: number[][], y: number[], nTrees = 18): SerializedForestModel {
  const rng = createRng(101);
  const n = X.length;
  const maxFeatures = Math.max(4, Math.floor(Math.sqrt(X[0].length)) + 2);
  const trees: SerializedTreeNode[] = [];

  for (let t = 0; t < nTrees; t++) {
    const bootstrapIndices = new Array<number>(n);
    for (let i = 0; i < n; i++) {
      bootstrapIndices[i] = Math.floor(rng() * n);
    }
    trees.push(buildRegressionTree(X, y, bootstrapIndices, 0, 6, 5, maxFeatures, rng));
  }

  return { kind: 'random_forest', trees };
}

function predictRandomForest(model: SerializedForestModel, x: number[]): number {
  let sum = 0;
  for (const tree of model.trees) sum += predictTree(tree, x);
  return sum / model.trees.length;
}

// --- Gradient Boosting Regression ---
function trainGradientBoosting(
  X: number[][],
  y: number[],
  nEstimators = 26,
  learningRate = 0.12
): SerializedGbmModel {
  const rng = createRng(202);
  const n = X.length;
  const basePrediction = y.reduce((a, b) => a + b, 0) / n;
  const currentPreds = new Array<number>(n).fill(basePrediction);
  const allIndices = Array.from({ length: n }, (_, i) => i);
  const trees: SerializedTreeNode[] = [];

  for (let m = 0; m < nEstimators; m++) {
    const residuals = y.map((target, i) => target - currentPreds[i]);
    const tree = buildRegressionTree(X, residuals, allIndices, 0, 3, 6, X[0].length, rng);
    trees.push(tree);
    for (let i = 0; i < n; i++) {
      currentPreds[i] += learningRate * predictTree(tree, X[i]);
    }
  }

  return {
    kind: 'gradient_boosting',
    basePrediction: Number(basePrediction.toFixed(5)),
    learningRate,
    trees,
  };
}

function predictGradientBoosting(model: SerializedGbmModel, x: number[]): number {
  let pred = model.basePrediction;
  for (const tree of model.trees) {
    pred += model.learningRate * predictTree(tree, x);
  }
  return pred;
}

function predictWithModel(model: AnySerializedModel, x: number[]): number {
  switch (model.kind) {
    case 'linear':
      return predictLinear(model, x);
    case 'random_forest':
      return predictRandomForest(model, x);
    case 'gradient_boosting':
      return predictGradientBoosting(model, x);
  }
}

function evaluatePredictions(actual: number[], predicted: number[], modelName: RegressionMetrics['modelName']): RegressionMetrics {
  const n = actual.length;
  let absErr = 0;
  let sqErr = 0;
  let meanActual = 0;

  for (let i = 0; i < n; i++) meanActual += actual[i];
  meanActual /= n;

  let ssTot = 0;
  for (let i = 0; i < n; i++) {
    const err = actual[i] - predicted[i];
    absErr += Math.abs(err);
    sqErr += err * err;
    const dev = actual[i] - meanActual;
    ssTot += dev * dev;
  }

  const mae = absErr / n;
  const rmse = Math.sqrt(sqErr / n);
  const r2 = ssTot > 1e-9 ? 1 - sqErr / ssTot : 0;

  return {
    modelName,
    mae: Number(mae.toFixed(3)),
    rmse: Number(rmse.toFixed(3)),
    r2: Number(r2.toFixed(4)),
  };
}

function trainAndEvaluateTarget(
  XTrain: number[][],
  yTrain: number[],
  XTest: number[][],
  yTest: number[],
  preferredKind?: AnySerializedModel['kind']
): {
  bestModel: AnySerializedModel;
  bestMetrics: RegressionMetrics;
  allMetrics: RegressionMetrics[];
  linearPreds: number[];
  bestPreds: number[];
} {
  const linearModel = trainLinearRegression(XTrain, yTrain, 1.5);
  const rfModel = trainRandomForest(XTrain, yTrain, 18);
  const gbmModel = trainGradientBoosting(XTrain, yTrain, 26, 0.12);

  const linearPreds = XTest.map((x) => predictLinear(linearModel, x));
  const rfPreds = XTest.map((x) => predictRandomForest(rfModel, x));
  const gbmPreds = XTest.map((x) => predictGradientBoosting(gbmModel, x));

  const linearMetrics = evaluatePredictions(yTest, linearPreds, 'Linear Regression');
  const rfMetrics = evaluatePredictions(yTest, rfPreds, 'Random Forest');
  const gbmMetrics = evaluatePredictions(yTest, gbmPreds, 'Gradient Boosting');

  const candidates = [
    { model: linearModel, metrics: linearMetrics, preds: linearPreds },
    { model: rfModel, metrics: rfMetrics, preds: rfPreds },
    { model: gbmModel, metrics: gbmMetrics, preds: gbmPreds },
  ];

  if (preferredKind) {
    const chosen = candidates.find((c) => c.model.kind === preferredKind) ?? candidates[0];
    return {
      bestModel: chosen.model,
      bestMetrics: chosen.metrics,
      allMetrics: [linearMetrics, rfMetrics, gbmMetrics],
      linearPreds,
      bestPreds: chosen.preds,
    };
  }

  // Pick lowest RMSE on chronological test set
  candidates.sort((a, b) => a.metrics.rmse - b.metrics.rmse);
  const winner = candidates[0];

  return {
    bestModel: winner.model,
    bestMetrics: winner.metrics,
    allMetrics: [linearMetrics, rfMetrics, gbmMetrics],
    linearPreds,
    bestPreds: winner.preds,
  };
}

export async function trainLocationWeatherModels(
  lat: number,
  lon: number,
  locationName: string,
  daysBack = 90
): Promise<
  | { status: 'trained'; bundle: SavedLocationModelBundle }
  | { status: 'insufficient_data'; message: string; observationCount: number }
> {
  const hist = await fetchHistoricalWeather(lat, lon, daysBack);
  const cleaned = cleanObservations(hist.observations);

  if (cleaned.length < 120) {
    return {
      status: 'insufficient_data',
      message: `Only ${cleaned.length} valid historical observations available (minimum 120 required for chronological train/test evaluation).`,
      observationCount: cleaned.length,
    };
  }

  const dataset = buildEngineeredDataset(cleaned);
  const totalSamples = dataset.features.length;
  if (totalSamples < 96) {
    return {
      status: 'insufficient_data',
      message: `Insufficient engineered time-series samples (${totalSamples}) for reliable training.`,
      observationCount: totalSamples,
    };
  }

  // Chronological 80/20 split (strictly no shuffling to prevent data leakage)
  const splitIdx = Math.floor(totalSamples * 0.8);
  const XTrain = dataset.features.slice(0, splitIdx);
  const XTest = dataset.features.slice(splitIdx);

  const tempResult = trainAndEvaluateTarget(
    XTrain,
    dataset.targets.temperature.slice(0, splitIdx),
    XTest,
    dataset.targets.temperature.slice(splitIdx)
  );

  // Use same winning architecture or independently best per target; store primary winning architecture name
  const winningKind = tempResult.bestModel.kind;

  const humidityResult = trainAndEvaluateTarget(
    XTrain,
    dataset.targets.humidity.slice(0, splitIdx),
    XTest,
    dataset.targets.humidity.slice(splitIdx),
    winningKind
  );
  const precipResult = trainAndEvaluateTarget(
    XTrain,
    dataset.targets.precipitation.slice(0, splitIdx),
    XTest,
    dataset.targets.precipitation.slice(splitIdx),
    winningKind
  );
  const windResult = trainAndEvaluateTarget(
    XTrain,
    dataset.targets.windSpeed.slice(0, splitIdx),
    XTest,
    dataset.targets.windSpeed.slice(splitIdx),
    winningKind
  );

  // Last 48 chronological test points for Historical vs Predicted Temperature chart
  const testTimestamps = dataset.timestamps.slice(splitIdx);
  const yTempTest = dataset.targets.temperature.slice(splitIdx);
  const sliceStart = Math.max(0, testTimestamps.length - 48);

  const historicalComparison: HistoricalComparisonPoint[] = [];
  for (let i = sliceStart; i < testTimestamps.length; i++) {
    const t = testTimestamps[i];
    historicalComparison.push({
      time: t,
      label: `${t.slice(5, 10)} ${t.slice(11, 16)}`,
      actualTemp: Number(yTempTest[i].toFixed(2)),
      predictedTemp: Number(tempResult.bestPreds[i].toFixed(2)),
      linearTemp: Number(tempResult.linearPreds[i].toFixed(2)),
    });
  }

  const locationKey = sanitizeLocationKey(lat, lon);
  const trainedAt = new Date().toISOString();

  const bundle: SavedLocationModelBundle = {
    locationKey,
    locationName,
    trainedAt,
    startDate: hist.startDate,
    endDate: hist.endDate,
    sampleCount: totalSamples,
    trainCount: XTrain.length,
    testCount: XTest.length,
    bestModelName: tempResult.bestMetrics.modelName,
    featureNames: FEATURE_NAMES,
    comparisonMetrics: tempResult.allMetrics,
    targetMetrics: {
      temperature: tempResult.bestMetrics,
      humidity: humidityResult.bestMetrics,
      precipitation: precipResult.bestMetrics,
      windSpeed: windResult.bestMetrics,
    },
    historicalComparison,
    models: {
      temperature: tempResult.bestModel,
      humidity: humidityResult.bestModel,
      precipitation: precipResult.bestModel,
      windSpeed: windResult.bestModel,
    },
  };

  const modelPath = getModelFilePath(locationKey);
  fs.writeFileSync(modelPath, JSON.stringify(bundle), 'utf-8');

  saveMlModelMetadata({
    location_key: locationKey,
    location_name: locationName,
    best_model: bundle.bestModelName,
    trained_at: trainedAt,
    sample_count: totalSamples,
    train_count: XTrain.length,
    test_count: XTest.length,
    metrics_json: JSON.stringify({
      comparisonMetrics: bundle.comparisonMetrics,
      targetMetrics: bundle.targetMetrics,
    }),
    model_path: modelPath,
  });

  return { status: 'trained', bundle };
}

export function loadSavedModelBundle(lat: number, lon: number): SavedLocationModelBundle | null {
  const locationKey = sanitizeLocationKey(lat, lon);
  const filePath = getModelFilePath(locationKey);
  if (!fs.existsSync(filePath)) return null;
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(content) as SavedLocationModelBundle;
  } catch {
    return null;
  }
}

function addHoursToIsoLocal(isoLocal: string, addHours: number): string {
  const [datePart, timePart] = isoLocal.split('T');
  const [y, m, d] = datePart.split('-').map(Number);
  const hh = Number((timePart || '00:00').slice(0, 2));
  const dt = new Date(Date.UTC(y, m - 1, d, hh + addHours, 0, 0));
  const yyyy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  const outH = String(dt.getUTCHours()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${outH}:00`;
}

function formatShortHour(isoLocal: string): string {
  const hh = Number(isoLocal.slice(11, 13));
  if (hh === 0) return '12 AM';
  if (hh === 12) return '12 PM';
  return hh > 12 ? `${hh - 12} PM` : `${hh} AM`;
}

export async function generateMlWeatherPredictions(
  lat: number,
  lon: number,
  locationName: string,
  autoTrainIfMissing = true
): Promise<{
  status: 'ready' | 'insufficient_data';
  message?: string;
  modelSummary?: {
    bestModelName: string;
    trainedAt: string;
    startDate: string;
    endDate: string;
    sampleCount: number;
    trainCount: number;
    testCount: number;
    comparisonMetrics: RegressionMetrics[];
    targetMetrics: SavedLocationModelBundle['targetMetrics'];
    historicalComparison: HistoricalComparisonPoint[];
    featureNames: string[];
  };
  predictions?: MlHourlyPredictionPoint[];
}> {
  let bundle = loadSavedModelBundle(lat, lon);

  if (!bundle && autoTrainIfMissing) {
    const trainRes = await trainLocationWeatherModels(lat, lon, locationName, 90);
    if (trainRes.status === 'insufficient_data') {
      return {
        status: 'insufficient_data',
        message: trainRes.message,
      };
    }
    bundle = trainRes.bundle;
  }

  if (!bundle) {
    return {
      status: 'insufficient_data',
      message: 'No trained ML model exists for this location yet. Click "Train ML Model" to train on historical Open-Meteo data.',
    };
  }

  // Fetch recent live forecast data to seed lag buffer from actual current & past hours
  const forecast = await fetchOpenMeteoForecast(lat, lon, 3, false);
  const currentHourPrefix = forecast.current.time.slice(0, 13);
  let curIdx = forecast.hourly.time.findIndex((t) => t.startsWith(currentHourPrefix));
  if (curIdx < 0) curIdx = 0;

  // Build initial 25-hour observation history buffer (using actual current & hourly values)
  const historyBuffer: CleanObservation[] = [];
  for (let offset = 24; offset >= 0; offset--) {
    const idx = Math.max(0, curIdx - offset);
    historyBuffer.push({
      time: forecast.hourly.time[idx] ?? forecast.current.time,
      temperature: forecast.hourly.temperature_2m[idx] ?? forecast.current.temperature_2m,
      humidity: forecast.hourly.relative_humidity_2m[idx] ?? forecast.current.relative_humidity_2m,
      pressure: forecast.hourly.pressure_msl[idx] ?? forecast.current.pressure_msl,
      windSpeed: forecast.hourly.wind_speed_10m[idx] ?? forecast.current.wind_speed_10m,
      windDirection: forecast.hourly.wind_direction_10m[idx] ?? forecast.current.wind_direction_10m,
      precipitation: forecast.hourly.precipitation[idx] ?? forecast.current.precipitation,
      cloudCover: forecast.hourly.cloud_cover?.[idx] ?? forecast.current.cloud_cover,
      solarRadiation: forecast.hourly.shortwave_radiation?.[idx] ?? 0,
    });
  }

  const predictions: MlHourlyPredictionPoint[] = [];
  const startTemp = historyBuffer[historyBuffer.length - 1].temperature;

  for (let step = 1; step <= 24; step++) {
    const len = historyBuffer.length;
    const curr = historyBuffer[len - 1];
    const lag1 = historyBuffer[len - 2];
    const lag3 = historyBuffer[len - 4];
    const lag6 = historyBuffer[len - 7];
    const lag24 = historyBuffer[len - 25];

    const x = buildFeatureVector(curr, lag1, lag3, lag6, lag24);

    const predTemp = predictWithModel(bundle.models.temperature, x);
    const predHum = Math.max(5, Math.min(100, predictWithModel(bundle.models.humidity, x)));
    const predPrecip = Math.max(0, predictWithModel(bundle.models.precipitation, x));
    const predWind = Math.max(0, predictWithModel(bundle.models.windSpeed, x));

    const nextTime = addHoursToIsoLocal(forecast.current.time, step);
    const hourNum = Number(nextTime.slice(11, 13));
    const isDaylight = hourNum >= 7 && hourNum <= 18;
    const estimatedSolar = isDaylight
      ? Math.max(0, Math.sin(((hourNum - 6) / 13) * Math.PI) * (1 - curr.cloudCover / 130) * 650)
      : 0;

    // Rain likelihood derived from predicted precipitation rate & humidity
    const rainLikelihood = Math.max(
      0,
      Math.min(
        100,
        Math.round(
          (predPrecip >= 0.1 ? 45 + Math.min(50, predPrecip * 18) : 0) +
            Math.max(0, (predHum - 68) * 1.1)
        )
      )
    );

    const deltaFromPrev = predTemp - curr.temperature;
    const deltaFromStart = predTemp - startTemp;
    const weatherTrend: MlHourlyPredictionPoint['weatherTrend'] =
      deltaFromPrev > 0.35 || deltaFromStart > 1.2
        ? 'Warming'
        : deltaFromPrev < -0.35 || deltaFromStart < -1.2
          ? 'Cooling'
          : 'Steady';

    predictions.push({
      time: nextTime,
      hourLabel: formatShortHour(nextTime),
      predictedTemp: Number(predTemp.toFixed(1)),
      predictedHumidity: Math.round(predHum),
      predictedPrecipitation: Number(predPrecip.toFixed(2)),
      predictedWindSpeed: Number(predWind.toFixed(1)),
      rainLikelihood,
      weatherTrend,
    });

    // Advance buffer with predicted step for iterative multi-step rollout
    historyBuffer.push({
      time: nextTime,
      temperature: predTemp,
      humidity: predHum,
      pressure: curr.pressure,
      windSpeed: predWind,
      windDirection: curr.windDirection,
      precipitation: predPrecip,
      cloudCover: predPrecip > 0.2 ? Math.min(95, curr.cloudCover + 10) : curr.cloudCover,
      solarRadiation: estimatedSolar,
    });
  }

  return {
    status: 'ready',
    modelSummary: {
      bestModelName: bundle.bestModelName,
      trainedAt: bundle.trainedAt,
      startDate: bundle.startDate,
      endDate: bundle.endDate,
      sampleCount: bundle.sampleCount,
      trainCount: bundle.trainCount,
      testCount: bundle.testCount,
      comparisonMetrics: bundle.comparisonMetrics,
      targetMetrics: bundle.targetMetrics,
      historicalComparison: bundle.historicalComparison,
      featureNames: bundle.featureNames,
    },
    predictions,
  };
}

export function getMlStatusSummary(lat?: number, lon?: number) {
  if (lat !== undefined && lon !== undefined) {
    const key = sanitizeLocationKey(lat, lon);
    const meta = getMlModelMetadata(key);
    const bundle = loadSavedModelBundle(lat, lon);
    if (!meta || !bundle) {
      return {
        trained: false,
        locationKey: key,
        availableModelsCount: getAllMlModels().length,
      };
    }
    return {
      trained: true,
      locationKey: key,
      locationName: bundle.locationName,
      bestModelName: bundle.bestModelName,
      trainedAt: bundle.trainedAt,
      sampleCount: bundle.sampleCount,
      trainCount: bundle.trainCount,
      testCount: bundle.testCount,
      comparisonMetrics: bundle.comparisonMetrics,
      targetMetrics: bundle.targetMetrics,
      historicalComparison: bundle.historicalComparison,
      featureNames: bundle.featureNames,
      availableModelsCount: getAllMlModels().length,
    };
  }

  return {
    trained: false,
    availableModelsCount: getAllMlModels().length,
    models: getAllMlModels().map((m) => ({
      locationKey: m.location_key,
      locationName: m.location_name,
      bestModel: m.best_model,
      trainedAt: m.trained_at,
      sampleCount: m.sample_count,
    })),
  };
}
