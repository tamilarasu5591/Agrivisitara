import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Upload,
  Camera,
  Leaf,
  AlertTriangle,
  CheckCircle2,
  Printer,
  Trash2,
  AlertCircle,
  Loader2,
  ShieldAlert,
  Brain,
  BarChart3,
  RefreshCw,
  Download,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { apiFetch, downloadWithAuth } from '../utils/api';
import { useAuth } from '../contexts/AuthContext';
import { DISEASE_CROP_OPTIONS } from '../utils/indiaData';
import { formatDateTimeIN } from '../utils/currency';

interface DiseaseResult {
  predictionId: string;
  status: 'confident' | 'low_confidence' | 'uncertain';
  crop: string;
  disease: string;
  isHealthy: boolean;
  confidence: number;
  severity: string;
  message?: string;
  suggestions?: string[];
  topPredictions?: { crop?: string; disease: string; confidence: number }[];
  symptoms?: string[];
  precautions?: string[];
  treatment?: {
    organic: string[];
    chemical: string[];
    source: string;
  };
  modelVersion?: string;
  disclaimer: string;
  createdAt: string;
}

interface ModelInfo {
  modelVersion: string;
  algorithm: string;
  datasetSource: string;
  datasetRows: number;
  trainRows: number;
  testRows: number;
  epochs: number;
  trainingDurationMs: number;
  trainedAt: string;
  classCount: number;
  featureCount: number;
  vocabSize: number;
  metrics: {
    testAccuracy: number;
    testLoss: number;
    macroPrecision: number;
    macroRecall: number;
    macroF1: number;
    nbTestAccuracy: number;
    ensembleTestAccuracy: number;
    epochHistory: { epoch: number; trainLoss: number; trainAcc: number; valLoss: number; valAcc: number }[];
    perClass: { label: string; crop: string; support: number; precision: number; recall: number; f1: number }[];
  };
}

const SYMPTOM_LABELS: { key: string; label: string }[] = [
  { key: 'brown_spots', label: 'Brown spots' },
  { key: 'yellowing', label: 'Yellowing leaves' },
  { key: 'wilting', label: 'Wilting / drooping' },
  { key: 'white_powder', label: 'White powdery coating' },
  { key: 'black_lesions', label: 'Dark black lesions' },
  { key: 'leaf_curl', label: 'Leaf curling / cupping' },
  { key: 'holes_chewing', label: 'Chewed holes / biting' },
  { key: 'sticky_honeydew', label: 'Sticky honeydew' },
  { key: 'webbing', label: 'Fine webbing (mites)' },
  { key: 'mosaic_mottle', label: 'Mosaic mottling' },
  { key: 'stem_ooze', label: 'Stem gum / ooze' },
  { key: 'root_decay', label: 'Root decay / rot' },
  { key: 'orange_rust', label: 'Orange rust pustules' },
  { key: 'water_soaked', label: 'Water-soaked blotches' },
  { key: 'stunted_growth', label: 'Stunted growth' },
];

const ML_CROPS = ['General', 'Tomato', 'Maize', 'Cassava', 'Cashew', 'Rice', 'Potato', 'Cotton'];
const LEAF_COLORS = [
  { key: 'green', label: 'Green' },
  { key: 'yellow', label: 'Yellow' },
  { key: 'brown', label: 'Brown' },
  { key: 'white_dust', label: 'White / Dusty' },
  { key: 'mottled', label: 'Mottled' },
  { key: 'orange_red', label: 'Orange / Red' },
];

export const DiseasePage: React.FC = () => {
  const { isAuthenticated, isAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState<'ml_symptom' | 'photo' | 'model'>('ml_symptom');

  // Photo scan state
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [cropHint, setCropHint] = useState('Tomato');
  const [dragging, setDragging] = useState(false);

  // ML Symptom form state
  const [mlCrop, setMlCrop] = useState('Tomato');
  const [leafColor, setLeafColor] = useState('brown');
  const [selectedSymptoms, setSelectedSymptoms] = useState<Record<string, boolean>>({
    brown_spots: true,
    water_soaked: true,
  });
  const [tempC, setTempC] = useState('22');
  const [humidityPct, setHumidityPct] = useState('86');
  const [rainfallMm, setRainfallMm] = useState('18');
  const [soilPh, setSoilPh] = useState('6.3');
  const [symptomText, setSymptomText] = useState('');

  // Shared result / history / model info
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<DiseaseResult | null>(null);
  const [treatmentTab, setTreatmentTab] = useState<'organic' | 'chemical'>('organic');
  const [history, setHistory] = useState<DiseaseResult[]>([]);
  const [historyFilter, setHistoryFilter] = useState('');
  const [modelInfo, setModelInfo] = useState<ModelInfo | null>(null);
  const [retraining, setRetraining] = useState(false);

  const loadHistory = useCallback(() => {
    if (!isAuthenticated) return;
    const q = historyFilter ? `?crop=${encodeURIComponent(historyFilter)}` : '';
    apiFetch<{ items: DiseaseResult[] }>(`/api/disease/history${q}`)
      .then((res) => setHistory(res.items || []))
      .catch(() => setHistory([]));
  }, [isAuthenticated, historyFilter]);

  const loadModelInfo = useCallback(() => {
    apiFetch<ModelInfo>('/api/disease/model-info')
      .then((info) => setModelInfo(info))
      .catch(() => setModelInfo(null));
  }, []);

  useEffect(() => {
    loadHistory();
    loadModelInfo();
  }, [loadHistory, loadModelInfo]);

  const handleFileSelect = (selected: File | null) => {
    if (!selected) return;
    setError('');
    setResult(null);
    setFile(selected);
    const url = URL.createObjectURL(selected);
    setPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return url;
    });
  };

  const handleAnalyzePhoto = async () => {
    if (!file) {
      setError('Please select or capture a plant leaf photo first.');
      return;
    }
    if (!isAuthenticated) {
      setError('Please sign in to analyze plant leaf images and save scan history.');
      return;
    }
    setError('');
    setAnalyzing(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      fd.append('crop', cropHint);
      const res = await apiFetch<DiseaseResult>('/api/disease/predict', {
        method: 'POST',
        body: fd,
      });
      setResult(res);
      setTreatmentTab('organic');
      loadHistory();
    } catch (err: any) {
      setError(err?.message || 'Unable to analyze leaf image.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handlePredictSymptoms = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setAnalyzing(true);
    try {
      const res = await apiFetch<DiseaseResult>('/api/disease/predict-symptoms', {
        method: 'POST',
        body: JSON.stringify({
          crop: mlCrop,
          leafColor,
          symptoms: selectedSymptoms,
          tempC,
          humidityPct,
          rainfallMm,
          soilPh,
          symptomText,
        }),
      });
      setResult(res);
      setTreatmentTab('organic');
      if (isAuthenticated) loadHistory();
    } catch (err: any) {
      setError(err?.message || 'Unable to run ML diagnosis.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleRetrain = async () => {
    setError('');
    setRetraining(true);
    try {
      const updated = await apiFetch<ModelInfo>('/api/disease/train', {
        method: 'POST',
        body: JSON.stringify({ epochs: 120, regenerateDataset: false }),
      });
      setModelInfo(updated);
    } catch (err: any) {
      setError(err?.message || 'Retraining failed.');
    } finally {
      setRetraining(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiFetch(`/api/disease/history/${id}`, { method: 'DELETE' });
      setHistory((prev) => prev.filter((item) => item.predictionId !== id));
      if (result?.predictionId === id) setResult(null);
    } catch (err: any) {
      setError(err?.message || 'Could not delete scan record.');
    }
  };

  const confidencePct = result ? Math.round(result.confidence * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 no-print">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            Plant Disease Detection
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Run local ML diagnosis trained on 12,000 structured crop-disease records, inspect
            training curves, or upload a leaf photograph for AI Vision analysis.
          </p>
        </div>
        {modelInfo && (
          <div className="text-xs font-mono tabular-nums text-slate-600">
            {modelInfo.datasetRows.toLocaleString()} rows · Ensemble Acc:{' '}
            <span className="font-semibold text-[#15803D]">
              {(modelInfo.metrics.ensembleTestAccuracy * 100).toFixed(2)}%
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap border-b border-slate-200 gap-6 text-sm font-medium no-print">
        <button
          type="button"
          onClick={() => {
            setActiveTab('ml_symptom');
            setError('');
          }}
          className={`pb-2.5 border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'ml_symptom'
              ? 'border-[#15803D] text-[#15803D]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Brain className="w-4 h-4" />
          ML Symptom Diagnosis
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('photo');
            setError('');
          }}
          className={`pb-2.5 border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'photo'
              ? 'border-[#15803D] text-[#15803D]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Camera className="w-4 h-4" />
          Leaf Photo Scan
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('model');
            setError('');
          }}
          className={`pb-2.5 border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'model'
              ? 'border-[#15803D] text-[#15803D]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          ML Model &amp; Training
        </button>
      </div>

      {activeTab === 'model' ? (
        <div className="space-y-6">
          {!modelInfo ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              No trained model found yet.
            </div>
          ) : (
            <>
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                <strong>Dataset Transparency:</strong> {modelInfo.datasetSource}. To train a
                convolutional neural network (EfficientNet-B0) on real leaf camera photos (e.g.,
                PlantVillage 50,000+ images), run{' '}
                <span className="font-mono">scripts/train_plant_disease_cnn.py</span> locally on a
                GPU or Google Colab using the dataset links in{' '}
                <span className="font-mono">crop_disease_datasets.txt</span>.
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500 mb-1">Training Dataset Rows</div>
                  <div className="font-mono tabular-nums text-2xl font-bold text-slate-900">
                    {modelInfo.datasetRows.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {modelInfo.trainRows.toLocaleString()} train /{' '}
                    {modelInfo.testRows.toLocaleString()} test
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500 mb-1">Ensemble Test Accuracy</div>
                  <div className="font-mono tabular-nums text-2xl font-bold text-[#15803D]">
                    {(modelInfo.metrics.ensembleTestAccuracy * 100).toFixed(2)}%
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Softmax {(modelInfo.metrics.testAccuracy * 100).toFixed(1)}% · NB{' '}
                    {(modelInfo.metrics.nbTestAccuracy * 100).toFixed(1)}%
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500 mb-1">Macro F1 Score</div>
                  <div className="font-mono tabular-nums text-2xl font-bold text-slate-900">
                    {(modelInfo.metrics.macroF1 * 100).toFixed(2)}%
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {modelInfo.classCount} disease classes
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500 mb-1">Epochs &amp; Loss</div>
                  <div className="font-mono tabular-nums text-2xl font-bold text-slate-900">
                    {modelInfo.epochs}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Test loss: {modelInfo.metrics.testLoss} ({(modelInfo.trainingDurationMs / 1000).toFixed(1)}s)
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <div>
                    <h3 className="font-display font-semibold text-base text-slate-900">
                      Training &amp; Validation Curve ({modelInfo.epochs} Epochs)
                    </h3>
                    <p className="text-xs text-slate-500">{modelInfo.algorithm}</p>
                  </div>
                  {isAdmin && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          downloadWithAuth(
                            '/api/admin/storage/training-dataset',
                            'disease_training_dataset.csv'
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download 12k CSV
                      </button>
                      <button
                        type="button"
                        disabled={retraining}
                        onClick={handleRetrain}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#15803D] hover:bg-[#16A34A] disabled:opacity-60 text-white text-xs font-semibold"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${retraining ? 'animate-spin' : ''}`} />
                        {retraining ? 'Training...' : 'Retrain Model'}
                      </button>
                    </div>
                  )}
                </div>

                {error && (
                  <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    {error}
                  </div>
                )}

                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={modelInfo.metrics.epochHistory.map((e) => ({
                        epoch: `E${e.epoch}`,
                        trainLoss: e.trainLoss,
                        valLoss: e.valLoss,
                        valAccPct: Number((e.valAcc * 100).toFixed(1)),
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="epoch" tick={{ fontSize: 11, fill: '#64748B' }} />
                      <YAxis yAxisId="loss" tick={{ fontSize: 11, fill: '#64748B' }} />
                      <YAxis
                        yAxisId="acc"
                        orientation="right"
                        domain={[60, 100]}
                        tick={{ fontSize: 11, fill: '#15803D' }}
                      />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Line
                        yAxisId="loss"
                        type="monotone"
                        dataKey="trainLoss"
                        name="Train Loss"
                        stroke="#64748B"
                        strokeWidth={2}
                      />
                      <Line
                        yAxisId="loss"
                        type="monotone"
                        dataKey="valLoss"
                        name="Validation Loss"
                        stroke="#D97706"
                        strokeWidth={2}
                      />
                      <Line
                        yAxisId="acc"
                        type="monotone"
                        dataKey="valAccPct"
                        name="Val Accuracy (%)"
                        stroke="#15803D"
                        strokeWidth={2}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-6 overflow-x-auto">
                <h3 className="font-display font-semibold text-base text-slate-900 mb-3">
                  Per-Class Holdout Evaluation ({modelInfo.testRows.toLocaleString()} Test Samples)
                </h3>
                <table className="w-full text-xs text-left">
                  <thead className="uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2 pr-4">Disease Class</th>
                      <th className="py-2 pr-4">Crop</th>
                      <th className="py-2 pr-4 text-right">Support</th>
                      <th className="py-2 pr-4 text-right">Precision</th>
                      <th className="py-2 pr-4 text-right">Recall</th>
                      <th className="py-2 text-right">F1</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {modelInfo.metrics.perClass.map((c) => (
                      <tr key={c.label} className="hover:bg-slate-50">
                        <td className="py-2 pr-4 font-medium text-slate-900">{c.label}</td>
                        <td className="py-2 pr-4 text-slate-600">{c.crop}</td>
                        <td className="py-2 pr-4 text-right font-mono tabular-nums text-slate-600">
                          {c.support}
                        </td>
                        <td className="py-2 pr-4 text-right font-mono tabular-nums text-slate-700">
                          {(c.precision * 100).toFixed(1)}%
                        </td>
                        <td className="py-2 pr-4 text-right font-mono tabular-nums text-slate-700">
                          {(c.recall * 100).toFixed(1)}%
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums font-semibold text-[#15803D]">
                          {(c.f1 * 100).toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 no-print">
            {activeTab === 'ml_symptom' ? (
              <form onSubmit={handlePredictSymptoms} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Crop</label>
                    <select
                      value={mlCrop}
                      onChange={(e) => setMlCrop(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                    >
                      {ML_CROPS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Dominant Leaf Color
                    </label>
                    <select
                      value={leafColor}
                      onChange={(e) => setLeafColor(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                    >
                      {LEAF_COLORS.map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-2">
                    Observed Symptoms
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {SYMPTOM_LABELS.map((sym) => {
                      const active = Boolean(selectedSymptoms[sym.key]);
                      return (
                        <button
                          key={sym.key}
                          type="button"
                          onClick={() =>
                            setSelectedSymptoms((prev) => ({
                              ...prev,
                              [sym.key]: !prev[sym.key],
                            }))
                          }
                          className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                            active
                              ? 'bg-[#15803D] text-white border-[#15803D]'
                              : 'bg-white text-slate-700 border-slate-300 hover:border-slate-400'
                          }`}
                        >
                          {sym.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Temp (°C)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={tempC}
                      onChange={(e) => setTempC(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Humidity %
                    </label>
                    <input
                      type="number"
                      value={humidityPct}
                      onChange={(e) => setHumidityPct(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Rain (mm)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={rainfallMm}
                      onChange={(e) => setRainfallMm(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Soil pH
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={soilPh}
                      onChange={(e) => setSoilPh(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Notes / Extra Symptoms (optional)
                  </label>
                  <input
                    type="text"
                    value={symptomText}
                    onChange={(e) => setSymptomText(e.target.value)}
                    placeholder="e.g. concentric target rings on lower leaves"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>

                {error && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={analyzing}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#15803D] hover:bg-[#16A34A] disabled:opacity-60 text-white text-sm font-semibold"
                >
                  {analyzing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Running ML inference...
                    </>
                  ) : (
                    <>
                      <Brain className="w-4 h-4" />
                      Diagnose with Trained ML Model
                    </>
                  )}
                </button>
              </form>
            ) : (
              <div>
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    const f = e.dataTransfer.files?.[0] || null;
                    if (f) handleFileSelect(f);
                  }}
                  className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors ${
                    dragging ? 'border-[#15803D] bg-emerald-50/40' : 'border-slate-300 bg-[#F8FAFC]'
                  }`}
                >
                  {preview ? (
                    <div className="space-y-3">
                      <img
                        src={preview}
                        alt="Selected leaf preview"
                        className="max-h-60 mx-auto rounded-lg object-contain border border-slate-200 bg-white"
                      />
                      <div className="text-xs text-slate-500 truncate">{file?.name}</div>
                    </div>
                  ) : (
                    <div className="py-6">
                      <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                      <p className="text-sm font-medium text-slate-700">
                        Drag and drop a leaf photo here
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        JPG, PNG, or WebP · 100×100 to 4096×4096 px · Max 10 MB
                      </p>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-center gap-2.5 mt-4">
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      Choose File
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => handleFileSelect(e.target.files?.[0] || null)}
                        className="hidden"
                      />
                    </label>
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer">
                      <Camera className="w-3.5 h-3.5" />
                      Take Photo
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={(e) => handleFileSelect(e.target.files?.[0] || null)}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                <div className="mt-4">
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Crop Type (optional hint)
                  </label>
                  <select
                    value={cropHint}
                    onChange={(e) => setCropHint(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    {DISEASE_CROP_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                {!isAuthenticated && (
                  <p className="mt-3 text-xs text-slate-500">
                    <Link
                      to="/login"
                      state={{ from: '/disease' }}
                      className="text-[#15803D] font-semibold"
                    >
                      Sign in
                    </Link>{' '}
                    to upload photos for AI Vision analysis.
                  </p>
                )}

                {error && (
                  <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleAnalyzePhoto}
                  disabled={analyzing || !file}
                  className="mt-4 w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#15803D] hover:bg-[#16A34A] disabled:opacity-60 text-white text-sm font-semibold"
                >
                  {analyzing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Analyzing leaf image...
                    </>
                  ) : (
                    <>
                      <Leaf className="w-4 h-4" />
                      Analyze Leaf Photo
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 print-only-area">
            {!result ? (
              <div className="h-full min-h-[300px] flex flex-col items-center justify-center text-center text-slate-500">
                <Leaf className="w-10 h-10 text-emerald-700/30 mb-3" />
                <p className="text-sm font-medium text-slate-700">No diagnosis loaded yet</p>
                <p className="text-xs text-slate-500 mt-1 max-w-sm">
                  Use the trained ML symptom model immediately with zero setup, or upload a leaf
                  photograph for AI Vision analysis.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200">
                  <div>
                    <div className="text-xs font-medium text-slate-500 mb-1">
                      {result.crop} · {formatDateTimeIN(result.createdAt)}
                      {result.modelVersion ? ` · ${result.modelVersion}` : ''}
                    </div>
                    <h3 className="font-display text-xl font-bold text-slate-900">
                      {result.disease}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print Report
                  </button>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-slate-700 flex items-center gap-1.5">
                      {result.status === 'uncertain' ? (
                        <ShieldAlert className="w-4 h-4 text-red-600" />
                      ) : result.status === 'low_confidence' ? (
                        <AlertTriangle className="w-4 h-4 text-amber-600" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
                      )}
                      Confidence Score
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {confidencePct}% · Severity: {result.severity || 'n/a'}
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        confidencePct >= 70
                          ? 'bg-[#15803D]'
                          : confidencePct >= 50
                            ? 'bg-amber-500'
                            : 'bg-red-500'
                      }`}
                      style={{ width: `${confidencePct}%` }}
                    />
                  </div>
                </div>

                {result.topPredictions && result.topPredictions.length > 1 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {result.topPredictions.slice(0, 4).map((tp, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#F8FAFC] border border-slate-200"
                      >
                        <span className="truncate text-slate-700">{tp.disease}</span>
                        <span className="font-mono tabular-nums font-semibold text-slate-900 ml-2">
                          {Math.round(Number(tp.confidence) * 100)}%
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div>
                  <div className="flex border-b border-slate-200 mb-3 gap-5 text-sm font-medium">
                    <button
                      type="button"
                      onClick={() => setTreatmentTab('organic')}
                      className={`pb-2 border-b-2 transition-colors ${
                        treatmentTab === 'organic'
                          ? 'border-[#15803D] text-[#15803D]'
                          : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      Organic Treatment ({result.treatment?.organic?.length || 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => setTreatmentTab('chemical')}
                      className={`pb-2 border-b-2 transition-colors ${
                        treatmentTab === 'chemical'
                          ? 'border-[#15803D] text-[#15803D]'
                          : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      Chemical Treatment ({result.treatment?.chemical?.length || 0})
                    </button>
                  </div>
                  <ul className="list-disc pl-5 text-sm text-slate-700 space-y-1.5">
                    {(treatmentTab === 'organic'
                      ? result.treatment?.organic
                      : result.treatment?.chemical
                    )?.map((item, i) => <li key={i}>{item}</li>)}
                  </ul>
                </div>

                {Array.isArray(result.precautions) && result.precautions.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
                      Preventive Measures
                    </h4>
                    <ul className="list-disc pl-5 text-sm text-slate-700 space-y-1">
                      {result.precautions.map((p, idx) => (
                        <li key={idx}>{p}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <p className="text-[11px] text-slate-500 pt-3 border-t border-slate-200">
                  {result.disclaimer}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {isAuthenticated && activeTab !== 'model' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 no-print">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <h3 className="font-display font-semibold text-base text-slate-900">Scan History</h3>
            <input
              type="text"
              value={historyFilter}
              onChange={(e) => setHistoryFilter(e.target.value)}
              placeholder="Filter by crop..."
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs w-full sm:w-56"
            />
          </div>

          {history.length === 0 ? (
            <p className="text-sm text-slate-500 py-4 text-center">No saved scans yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 pr-4 font-medium">Crop</th>
                    <th className="py-2.5 pr-4 font-medium">Diagnosis</th>
                    <th className="py-2.5 pr-4 font-medium">Confidence</th>
                    <th className="py-2.5 pr-4 font-medium">Model</th>
                    <th className="py-2.5 pr-4 font-medium">Scanned</th>
                    <th className="py-2.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {history.map((item) => (
                    <tr key={item.predictionId} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-4 font-medium text-slate-900">{item.crop}</td>
                      <td className="py-2.5 pr-4 text-slate-700">{item.disease}</td>
                      <td className="py-2.5 pr-4 font-mono tabular-nums text-slate-700">
                        {Math.round(Number(item.confidence) * 100)}%
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-xs text-slate-500">
                        {item.modelVersion || 'ai-vision'}
                      </td>
                      <td className="py-2.5 pr-4 font-mono tabular-nums text-xs text-slate-500">
                        {formatDateTimeIN(item.createdAt)}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap space-x-3">
                        <button
                          type="button"
                          onClick={() => setResult(item)}
                          className="text-xs font-medium text-[#15803D] hover:underline"
                        >
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item.predictionId)}
                          className="text-xs text-slate-400 hover:text-red-600 inline-flex items-center"
                          aria-label="Delete scan"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
