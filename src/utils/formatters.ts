export function formatJod(amount: number): string {
  return `${amount.toFixed(2)} د.أ`;
}

export function formatArabicDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('ar-JO', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export function formatArabicDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('ar-JO', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function maskNationalId(id: string): string {
  if (!id || id.length < 4) return id;
  return `${id.slice(0, 3)}••••${id.slice(-3)}`;
}

export const JORDAN_GOVERNORATES = [
  'عمان',
  'إربد',
  'الزرقاء',
  'العقبة',
  'البلقاء',
  'الكرك',
  'مادبا',
  'جرش',
  'عجلون',
  'المفرق',
  'معان',
  'الطفيلة',
];

export const MEDICAL_SPECIALTIES = [
  'طب الأسنان والتقويم',
  'المختبرات والتحاليل الطبية',
  'طب وجراحة العيون',
  'العلاج الطبيعي والمفاصل',
  'الأشعة والتصوير الطبي',
  'طب الأسرة والباطنية',
  'الجلدية والتجميل الطبي',
  'الأطفال والنسائية',
];
