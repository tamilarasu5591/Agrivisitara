import React, { useCallback, useEffect, useState } from 'react';
import {
  MapPin,
  Search,
  Wind,
  Droplets,
  CloudRain,
  Thermometer,
  RefreshCw,
  AlertCircle,
  CloudSun,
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
import { apiFetch } from '../utils/api';
import { formatDateTimeIN } from '../utils/currency';

interface GeoResult {
  name: string;
  admin1?: string;
  country?: string;
  latitude: number;
  longitude: number;
}

export const WeatherPage: React.FC = () => {
  const [coords, setCoords] = useState({ lat: 11.0168, lon: 76.9558, name: 'Coimbatore' });
  const [weather, setWeather] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeoResult[]>([]);
  const [searching, setSearching] = useState(false);

  const loadWeather = useCallback(async (lat: number, lon: number, name: string) => {
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch<any>(
        `/api/weather/current?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&name=${encodeURIComponent(name)}`
      );
      setWeather(data);
    } catch (err: any) {
      setError(err?.message || 'Unable to load weather data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWeather(coords.lat, coords.lon, coords.name);
  }, [coords, loadWeather]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim().length < 2) return;
    setSearching(true);
    setError('');
    try {
      const res = await apiFetch<{ results: GeoResult[] }>(
        `/api/weather/geocode?query=${encodeURIComponent(query.trim())}`
      );
      setResults(res.results || []);
      if (!res.results?.length) setError('No matching locations found.');
    } catch (err: any) {
      setError(err?.message || 'Location search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleUseLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      return;
    }
    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(4)),
          lon: Number(pos.coords.longitude.toFixed(4)),
          name: 'Current Location',
        });
      },
      () => {
        setLoading(false);
        setError('Could not access your GPS location. Please search manually.');
      }
    );
  };

  const hourlyData = Array.isArray(weather?.hourlyForecast)
    ? weather.hourlyForecast.slice(0, 24).map((h: any) => ({
        time: String(h.time || '').length > 5 ? String(h.time).slice(11, 16) : String(h.time || ''),
        temp: Number(h.temperature ?? h.temp ?? 0),
        rain: Number(h.precipitationProbability ?? h.rainProbability ?? 0),
      }))
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <form onSubmit={handleSearch} className="relative flex-1 max-w-md flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search city or district (e.g. Madurai, Pune)"
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="px-4 py-2 rounded-lg bg-[#15803D] hover:bg-[#16A34A] text-white text-sm font-medium whitespace-nowrap"
          >
            {searching ? '...' : 'Search'}
          </button>
        </form>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleUseLocation}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 whitespace-nowrap"
          >
            <MapPin className="w-3.5 h-3.5 text-[#15803D]" />
            Use Current Location
          </button>
          <button
            type="button"
            onClick={() => loadWeather(coords.lat, coords.lon, coords.name)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
            aria-label="Refresh weather"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {results.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-2 flex flex-wrap gap-2">
          {results.map((r, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                setCoords({ lat: r.latitude, lon: r.longitude, name: r.name });
                setResults([]);
                setQuery('');
              }}
              className="px-3 py-1.5 rounded-lg bg-[#F8FAFC] hover:bg-emerald-50 border border-slate-200 text-xs font-medium text-slate-700"
            >
              {r.name}
              {r.admin1 ? `, ${r.admin1}` : ''}
              {r.country ? ` · ${r.country}` : ''}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {weather && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <div className="text-xs font-medium text-slate-500">Current Conditions</div>
                  <h2 className="font-display text-xl font-bold text-slate-900">
                    {weather.location?.name || coords.name}
                  </h2>
                </div>
                <CloudSun className="w-8 h-8 text-[#15803D]" />
              </div>

              <div className="font-mono tabular-nums text-5xl font-bold text-slate-900 mb-1">
                {Math.round(Number(weather.current?.temperature ?? 0))}°C
              </div>
              <div className="text-sm font-medium text-slate-600 mb-5">
                {weather.current?.condition || 'Clear'}
              </div>

              <div className="grid grid-cols-3 gap-3 pt-4 border-t border-slate-100 text-xs">
                <div>
                  <div className="text-slate-500 flex items-center gap-1 mb-0.5">
                    <Droplets className="w-3.5 h-3.5" /> Humidity
                  </div>
                  <div className="font-mono tabular-nums font-semibold text-slate-900">
                    {weather.current?.humidity ?? '—'}%
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 flex items-center gap-1 mb-0.5">
                    <Wind className="w-3.5 h-3.5" /> Wind
                  </div>
                  <div className="font-mono tabular-nums font-semibold text-slate-900">
                    {weather.current?.windSpeed ?? '—'} km/h
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 flex items-center gap-1 mb-0.5">
                    <CloudRain className="w-3.5 h-3.5" /> Rain
                  </div>
                  <div className="font-mono tabular-nums font-semibold text-slate-900">
                    {weather.current?.precipitation ?? 0} mm
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display font-semibold text-base text-slate-900">
                  24-Hour Temperature &amp; Rain Probability
                </h3>
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  {weather.cached ? 'Cached (30 min)' : 'Live Open-Meteo'}
                </span>
              </div>
              {hourlyData.length > 0 ? (
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={hourlyData} margin={{ top: 5, right: 16, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#64748B' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Line
                        type="monotone"
                        dataKey="temp"
                        name="Temp (°C)"
                        stroke="#15803D"
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="rain"
                        name="Rain (%)"
                        stroke="#D97706"
                        strokeWidth={2}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-60 flex items-center justify-center text-sm text-slate-500">
                  Hourly forecast data unavailable for this location.
                </div>
              )}
            </div>
          </div>

          {Array.isArray(weather.advisories) && weather.advisories.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="font-display font-semibold text-base text-slate-900 mb-3">
                Agricultural Weather Advisories
              </h3>
              <ul className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm text-slate-700">
                {weather.advisories.map((adv: any, i: number) => (
                  <li
                    key={i}
                    className="p-3.5 rounded-lg bg-[#F8FAFC] border border-slate-200"
                  >
                    <div className="font-semibold text-slate-900 mb-0.5">
                      {typeof adv === 'string' ? `Advisory ${i + 1}` : adv.title || 'Field Advisory'}
                    </div>
                    <div className="text-xs text-slate-600 leading-relaxed">
                      {typeof adv === 'string' ? adv : adv.message || adv.advice}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {Array.isArray(weather.dailyForecast) && weather.dailyForecast.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="font-display font-semibold text-base text-slate-900 mb-4">
                7-Day Forecast
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                {weather.dailyForecast.map((day: any, idx: number) => (
                  <div
                    key={idx}
                    className="p-3 rounded-lg bg-[#F8FAFC] border border-slate-200 text-center"
                  >
                    <div className="text-xs font-medium text-slate-600 mb-1">
                      {day.date ? String(day.date).slice(5) : `Day ${idx + 1}`}
                    </div>
                    <Thermometer className="w-4 h-4 text-[#15803D] mx-auto mb-1" />
                    <div className="font-mono tabular-nums text-sm font-bold text-slate-900">
                      {Math.round(Number(day.maxTemp ?? day.tempMax ?? 0))}°
                      <span className="text-slate-400 font-normal">
                        {' '}/ {Math.round(Number(day.minTemp ?? day.tempMin ?? 0))}°
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 truncate">
                      {day.condition || `Rain ${day.precipitationProbability ?? 0}%`}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
            <span>{weather.attribution || 'Weather data by Open-Meteo'}</span>
            <span className="font-mono tabular-nums">
              Updated: {formatDateTimeIN(weather.fetchedAt)}
            </span>
          </div>
        </>
      )}
    </div>
  );
};
