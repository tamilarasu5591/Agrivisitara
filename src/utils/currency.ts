export type PriceUnit = 'per_quintal' | 'per_kg';

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});

const inrWholeFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function formatINR(
  value: number | string | null | undefined,
  options?: { whole?: boolean; unit?: PriceUnit; fromQuintal?: boolean }
): string {
  if (value === null || value === undefined || value === '') return '—';
  let num = Number(value);
  if (!Number.isFinite(num)) return '—';
  if (options?.fromQuintal && options?.unit === 'per_kg') {
    num = num / 100;
  }
  const formatted = options?.whole ? inrWholeFormatter.format(num) : inrFormatter.format(num);
  if (options?.unit === 'per_kg') return `${formatted}/kg`;
  if (options?.unit === 'per_quintal') return `${formatted}/qtl`;
  return formatted;
}

export function convertPrice(pricePerQuintal: number, targetUnit: PriceUnit): number {
  const num = Number(pricePerQuintal);
  if (!Number.isFinite(num)) return 0;
  return targetUnit === 'per_kg' ? Number((num / 100).toFixed(2)) : Number(num.toFixed(2));
}

export function formatDateIN(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTimeIN(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
