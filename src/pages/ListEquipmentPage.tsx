import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Upload, AlertCircle, CheckCircle2, ArrowLeft, ArrowRight } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { EQUIPMENT_CATEGORIES, INDIAN_STATES, INDIAN_STATES_DISTRICTS } from '../utils/indiaData';
import { formatINR } from '../utils/currency';

const STEPS = ['Details', 'Pricing', 'Location', 'Contact', 'Review'];

export const ListEquipmentPage: React.FC = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [equipmentName, setEquipmentName] = useState('');
  const [category, setCategory] = useState('tractor');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [manufacturingYear, setManufacturingYear] = useState('2022');
  const [condition, setCondition] = useState<'excellent' | 'good' | 'fair'>('good');
  const [fuelType, setFuelType] = useState('diesel');
  const [description, setDescription] = useState('');
  const [images, setImages] = useState<string[]>([]);

  const [rate, setRate] = useState('1200');
  const [unit, setUnit] = useState<'hour' | 'day' | 'week'>('day');
  const [securityDeposit, setSecurityDeposit] = useState('2000');
  const [minRentalPeriod, setMinRentalPeriod] = useState('1');
  const [deliveryAvailable, setDeliveryAvailable] = useState(false);
  const [deliveryCharge, setDeliveryCharge] = useState('0');

  const [state, setState] = useState('Tamil Nadu');
  const [district, setDistrict] = useState(INDIAN_STATES_DISTRICTS['Tamil Nadu'][1] || 'Coimbatore');
  const [village, setVillage] = useState('');
  const [pincode, setPincode] = useState('');

  const [allowPhone, setAllowPhone] = useState(true);
  const [allowWhatsApp, setAllowWhatsApp] = useState(true);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await apiFetch<{ url: string }>('/api/rentals/upload-image', {
        method: 'POST',
        body: fd,
      });
      setImages((prev) => [...prev, res.url].slice(0, 5));
    } catch (err: any) {
      setError(err?.message || 'Image upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async () => {
    setError('');
    setSubmitting(true);
    try {
      await apiFetch('/api/rentals', {
        method: 'POST',
        body: JSON.stringify({
          equipmentName: equipmentName.trim(),
          category,
          brand: brand.trim(),
          model: model.trim(),
          manufacturingYear: Number(manufacturingYear),
          condition,
          fuelType,
          description: description.trim(),
          images,
          pricing: {
            rate: Number(rate),
            unit,
            securityDeposit: Number(securityDeposit) || 0,
            minRentalPeriod: Number(minRentalPeriod) || 1,
            deliveryAvailable,
            deliveryCharge: Number(deliveryCharge) || 0,
          },
          location: {
            state,
            district,
            village: village.trim(),
            pincode: pincode.trim(),
          },
          contactPreferences: {
            allowPhone,
            allowWhatsApp,
          },
        }),
      });
      navigate('/rentals/my');
    } catch (err: any) {
      setError(err?.message || 'Could not publish listing.');
    } finally {
      setSubmitting(false);
    }
  };

  const districtOptions = INDIAN_STATES_DISTRICTS[state] || [];

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900">
          List Equipment for Rent
        </h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Share your tractor, harvester, or agricultural implement with farmers nearby.
        </p>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {STEPS.map((label, i) => (
          <button
            key={label}
            type="button"
            onClick={() => setStep(i)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors ${
              step === i
                ? 'bg-[#15803D] text-white border-[#15803D]'
                : i < step
                  ? 'bg-emerald-50 text-[#15803D] border-emerald-200'
                  : 'bg-white text-slate-500 border-slate-200'
            }`}
          >
            {i + 1}. {label}
          </button>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        {step === 0 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Equipment Name
                </label>
                <input
                  type="text"
                  value={equipmentName}
                  onChange={(e) => setEquipmentName(e.target.value)}
                  placeholder="e.g. Mahindra 575 DI Tractor"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  {EQUIPMENT_CATEGORIES.map((c) => (
                    <option key={c} value={c.toLowerCase()}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Brand</label>
                <input
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="e.g. Mahindra"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Model</label>
                <input
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="e.g. 575 DI XP Plus"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Year</label>
                <input
                  type="number"
                  value={manufacturingYear}
                  onChange={(e) => setManufacturingYear(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Condition</label>
                <select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  <option value="excellent">Excellent</option>
                  <option value="good">Good</option>
                  <option value="fair">Fair</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Fuel Type</label>
              <input
                type="text"
                value={fuelType}
                onChange={(e) => setFuelType(e.target.value)}
                placeholder="Diesel / Electric / Manual"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe attachments, horsepower, fuel terms, operator availability..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {uploading ? 'Uploading...' : 'Upload Photo (JPG/PNG/WebP)'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleUpload}
                  className="hidden"
                  disabled={uploading}
                />
              </label>
              {images.length > 0 && (
                <div className="flex gap-2 mt-3 flex-wrap">
                  {images.map((url) => (
                    <img
                      key={url}
                      src={url}
                      alt="Uploaded equipment"
                      className="w-20 h-16 object-cover rounded-lg border border-slate-200"
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Rental Rate (INR)
              </label>
              <input
                type="number"
                min="1"
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Rate Unit</label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as any)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="hour">Per Hour</option>
                <option value="day">Per Day</option>
                <option value="week">Per Week</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Security Deposit (INR)
              </label>
              <input
                type="number"
                min="0"
                value={securityDeposit}
                onChange={(e) => setSecurityDeposit(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Minimum Rental Period ({unit}s)
              </label>
              <input
                type="number"
                min="1"
                value={minRentalPeriod}
                onChange={(e) => setMinRentalPeriod(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono tabular-nums"
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2 pt-2">
              <input
                type="checkbox"
                checked={deliveryAvailable}
                onChange={(e) => setDeliveryAvailable(e.target.checked)}
                className="rounded border-slate-300 text-[#15803D]"
              />
              Delivery to renter farm available
            </label>
            {deliveryAvailable && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Delivery Charge (INR)
                </label>
                <input
                  type="number"
                  min="0"
                  value={deliveryCharge}
                  onChange={(e) => setDeliveryCharge(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono tabular-nums"
                />
              </div>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">State</label>
              <select
                value={state}
                onChange={(e) => {
                  setState(e.target.value);
                  setDistrict((INDIAN_STATES_DISTRICTS[e.target.value] || [])[0] || '');
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              >
                {INDIAN_STATES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">District</label>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              >
                {districtOptions.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Village / Town</label>
              <input
                type="text"
                value={village}
                onChange={(e) => setVillage(e.target.value)}
                placeholder="Enter village"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                6-Digit Pincode
              </label>
              <input
                type="text"
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                placeholder="641001"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono tabular-nums"
              />
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3 text-sm text-slate-700">
            <p className="text-xs text-slate-600 mb-2">
              Choose how interested farmers can contact you once signed in.
            </p>
            <label className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={allowPhone}
                onChange={(e) => setAllowPhone(e.target.checked)}
                className="rounded border-slate-300 text-[#15803D]"
              />
              Allow direct phone calls
            </label>
            <label className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={allowWhatsApp}
                onChange={(e) => setAllowWhatsApp(e.target.checked)}
                className="rounded border-slate-300 text-[#15803D]"
              />
              Allow WhatsApp messages
            </label>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-3 text-sm">
            <div className="p-4 rounded-lg bg-[#F8FAFC] border border-slate-200 space-y-1.5">
              <div className="font-semibold text-slate-900">
                {equipmentName || 'Untitled Equipment'} ({brand})
              </div>
              <div className="text-xs text-slate-600 capitalize">
                {category} · {condition} · {manufacturingYear}
              </div>
              <div className="font-mono tabular-nums font-bold text-[#15803D]">
                {formatINR(Number(rate), { whole: true })}/{unit} · Deposit:{' '}
                {formatINR(Number(securityDeposit), { whole: true })}
              </div>
              <div className="text-xs text-slate-600">
                Location: {village}, {district}, {state} — {pincode}
              </div>
            </div>
            <p className="text-xs text-slate-500 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
              Listing will be saved to CSV/Excel storage and visible immediately in the marketplace.
            </p>
          </div>
        )}

        <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 disabled:opacity-40"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
          {step < 4 ? (
            <button
              type="button"
              onClick={() => {
                setError('');
                if (step === 0 && (!equipmentName.trim() || !brand.trim() || !description.trim())) {
                  setError('Please enter equipment name, brand, and description before continuing.');
                  return;
                }
                if (step === 1 && (!Number.isFinite(Number(rate)) || Number(rate) <= 0)) {
                  setError('Please enter a valid positive rental rate.');
                  return;
                }
                if (step === 2 && (!village.trim() || pincode.trim().length !== 6)) {
                  setError('Please enter your village and a valid 6-digit Indian pincode.');
                  return;
                }
                setStep((s) => Math.min(4, s + 1));
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#15803D] hover:bg-[#16A34A] text-white text-xs font-semibold"
            >
              Next
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              className="px-5 py-2 rounded-lg bg-[#15803D] hover:bg-[#16A34A] disabled:opacity-60 text-white text-xs font-semibold"
            >
              {submitting ? 'Publishing...' : 'Publish Listing'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
