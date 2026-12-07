export const PRODUCT_CATEGORIES = [
  'Fruits',
  'Vegetables',
  'Dairy',
  'Meat and seafood',
  'Packaged food',
  'Beverages',
  'Medicines',
  'Cosmetics',
  'Personal care',
  'Household products',
  'Other',
] as const;

export const STORAGE_LOCATIONS = [
  'Refrigerator',
  'Freezer',
  'Kitchen',
  'Pantry',
  'Medicine cabinet',
  'Bathroom',
  'Storage room',
  'Other',
] as const;

export const SUPPORTED_CURRENCIES = [
  { code: 'USD', symbol: '$', label: 'USD ($)' },
  { code: 'INR', symbol: '₹', label: 'INR (₹)' },
  { code: 'GBP', symbol: '£', label: 'GBP (£)' },
  { code: 'EUR', symbol: '€', label: 'EUR (€)' },
  { code: 'CAD', symbol: 'CA$', label: 'CAD (CA$)' },
  { code: 'AUD', symbol: 'A$', label: 'AUD (A$)' },
] as const;

export const COMMON_TIMEZONES = [
  'UTC',
  'Asia/Kolkata',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'America/Toronto',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Paris',
  'Australia/Sydney',
  'Asia/Singapore',
  'Asia/Dubai',
] as const;

export const TRANSLATIONS: Record<string, Record<string, string>> = {
  en: {
    dashboard: 'Dashboard',
    inventory: 'Inventory',
    calendar: 'Expiry Calendar',
    ai: 'Freshness AI',
    family: 'Family Connect',
    parentCare: 'Parent Care',
    shopping: 'Shopping List',
    analytics: 'Analytics',
    notifications: 'Notifications',
    creator: 'Creator Insights',
    settings: 'Settings',
    welcome: 'Welcome back',
    addProduct: 'Add Product',
    scanBarcode: 'Scan Barcode',
    signOut: 'Sign Out',
  },
  hi: {
    dashboard: 'डैशबोर्ड',
    inventory: 'इन्वेंटरी',
    calendar: 'समाप्ति कैलेंडर',
    ai: 'फ्रेशनेस AI',
    family: 'फैमिली कनेक्ट',
    parentCare: 'पैरेंट केयर',
    shopping: 'शॉपिंग सूची',
    analytics: 'विश्लेषण',
    notifications: 'सूचनाएं',
    creator: 'क्रिएटर पैनल',
    settings: 'सेटिंग्स',
    welcome: 'वापसी पर स्वागत है',
    addProduct: 'उत्पाद जोड़ें',
    scanBarcode: 'बारकोड स्कैन करें',
    signOut: 'साइन आउट',
  },
  es: {
    dashboard: 'Panel',
    inventory: 'Inventario',
    calendar: 'Calendario',
    ai: 'Freshness AI',
    family: 'Conexión Familiar',
    parentCare: 'Cuidado Parental',
    shopping: 'Lista de Compras',
    analytics: 'Analítica',
    notifications: 'Notificaciones',
    creator: 'Panel de Creador',
    settings: 'Ajustes',
    welcome: 'Bienvenido de nuevo',
    addProduct: 'Agregar Producto',
    scanBarcode: 'Escanear Código',
    signOut: 'Cerrar Sesión',
  },
  fr: {
    dashboard: 'Tableau de bord',
    inventory: 'Inventaire',
    calendar: 'Calendrier',
    ai: 'Freshness AI',
    family: 'Connexion Famille',
    parentCare: 'Suivi Parental',
    shopping: 'Liste de courses',
    analytics: 'Analytique',
    notifications: 'Notifications',
    creator: 'Tableau Créateur',
    settings: 'Paramètres',
    welcome: 'Bon retour',
    addProduct: 'Ajouter un produit',
    scanBarcode: 'Scanner le code',
    signOut: 'Déconnexion',
  },
};

export function t(lang: string, key: string): string {
  return TRANSLATIONS[lang]?.[key] || TRANSLATIONS.en[key] || key;
}

export function formatMoney(amount: number | null | undefined, currency = 'USD'): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export function formatDatePreference(ymd: string | null | undefined, format = 'YYYY-MM-DD'): string {
  if (!ymd) return 'No date';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) return ymd;
  const [, yyyy, mm, dd] = match;
  if (format === 'DD/MM/YYYY') return `${dd}/${mm}/${yyyy}`;
  if (format === 'MM/DD/YYYY') return `${mm}/${dd}/${yyyy}`;
  return `${yyyy}-${mm}-${dd}`;
}

export function formatTimestampInTz(iso: string | null | undefined, timezone: string): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat(undefined, {
      timeZone: timezone,
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return new Date(iso).toLocaleString();
  }
}
