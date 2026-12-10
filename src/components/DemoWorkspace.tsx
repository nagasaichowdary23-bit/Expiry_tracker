import React, { useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  Download,
  HeartHandshake,
  LayoutDashboard,
  LogIn,
  Menu,
  Moon,
  Package,
  Plus,
  RotateCcw,
  Search,
  ShoppingCart,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { BrandMark } from './BrandMark.tsx';
import { PRODUCT_CATEGORIES, STORAGE_LOCATIONS } from '../i18n.ts';

interface DemoProduct {
  id: string;
  name: string;
  brand: string;
  category: string;
  quantity: number;
  unit: string;
  storageLocation: string;
  daysLeft: number;
  price: number;
  status: 'active' | 'consumed';
}

interface DemoShoppingItem {
  id: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  purchased: boolean;
}

interface DemoWorkspaceProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onExitDemo: () => void;
  onOpenActualApp: (mode: 'login' | 'register') => void;
}

type DemoTab = 'dashboard' | 'inventory' | 'calendar' | 'family' | 'shopping' | 'ai';

const INITIAL_DEMO_PRODUCTS: DemoProduct[] = [
  {
    id: 'demo-1',
    name: 'Fresh Baby Spinach',
    brand: 'GreenLeaf Farms',
    category: 'Vegetables',
    quantity: 250,
    unit: 'g',
    storageLocation: 'Refrigerator',
    daysLeft: 0,
    price: 3.49,
    status: 'active',
  },
  {
    id: 'demo-2',
    name: 'Organic Whole Milk',
    brand: 'MeadowPure',
    category: 'Dairy',
    quantity: 1,
    unit: 'L',
    storageLocation: 'Refrigerator',
    daysLeft: 2,
    price: 4.99,
    status: 'active',
  },
  {
    id: 'demo-3',
    name: 'Greek Plain Yogurt',
    brand: 'Aegean Dairy',
    category: 'Dairy',
    quantity: 500,
    unit: 'g',
    storageLocation: 'Refrigerator',
    daysLeft: 5,
    price: 5.29,
    status: 'active',
  },
  {
    id: 'demo-4',
    name: 'Vitamin D3 2000 IU',
    brand: 'NutriCare',
    category: 'Medicines',
    quantity: 1,
    unit: 'bottle',
    storageLocation: 'Medicine cabinet',
    daysLeft: 45,
    price: 14.5,
    status: 'active',
  },
  {
    id: 'demo-5',
    name: 'Sourdough Loaf',
    brand: 'Artisan Hearth',
    category: 'Packaged food',
    quantity: 1,
    unit: 'loaf',
    storageLocation: 'Pantry',
    daysLeft: -1,
    price: 5.99,
    status: 'active',
  },
  {
    id: 'demo-6',
    name: 'Almond Butter',
    brand: 'RoastCraft',
    category: 'Packaged food',
    quantity: 1,
    unit: 'jar',
    storageLocation: 'Pantry',
    daysLeft: 62,
    price: 9.99,
    status: 'active',
  },
];

const INITIAL_SHOPPING: DemoShoppingItem[] = [
  { id: 'shop-1', name: 'Organic Whole Milk', category: 'Dairy', quantity: 1, unit: 'L', purchased: false },
  { id: 'shop-2', name: 'Fresh Baby Spinach', category: 'Vegetables', quantity: 1, unit: 'pack', purchased: false },
  { id: 'shop-3', name: 'Honeycrisp Apples', category: 'Fruits', quantity: 6, unit: 'pcs', purchased: true },
];

function classifyDays(days: number): { label: string; tone: string; bucket: 'expired' | 'today' | 'very_soon' | 'soon' | 'safe' } {
  if (days < 0) return { label: `Expired (${Math.abs(days)}d ago)`, tone: 'text-rose-600 dark:text-rose-400', bucket: 'expired' };
  if (days === 0) return { label: 'Expires today', tone: 'text-amber-600 dark:text-amber-400', bucket: 'today' };
  if (days <= 3) return { label: `In ${days} day(s)`, tone: 'text-orange-600 dark:text-orange-400', bucket: 'very_soon' };
  if (days <= 7) return { label: `In ${days} days`, tone: 'text-amber-700 dark:text-amber-400', bucket: 'soon' };
  return { label: `Safe (${days}d left)`, tone: 'text-emerald-700 dark:text-emerald-400', bucket: 'safe' };
}

export const DemoWorkspace: React.FC<DemoWorkspaceProps> = ({
  theme,
  onToggleTheme,
  onExitDemo,
  onOpenActualApp,
}) => {
  const [tab, setTab] = useState<DemoTab>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [products, setProducts] = useState<DemoProduct[]>(INITIAL_DEMO_PRODUCTS);
  const [shopping, setShopping] = useState<DemoShoppingItem[]>(INITIAL_SHOPPING);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');

  // Add demo item form
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<string>(PRODUCT_CATEGORIES[0]);
  const [newLocation, setNewLocation] = useState<string>(STORAGE_LOCATIONS[0]);
  const [newDays, setNewDays] = useState('4');

  // Demo AI question state
  const [aiQuestion, setAiQuestion] = useState('What should I use first today?');

  // Demo shopping add
  const [newShopName, setNewShopName] = useState('');

  const activeProducts = useMemo(() => products.filter((p) => p.status === 'active'), [products]);
  const safeCount = activeProducts.filter((p) => p.daysLeft > 7).length;
  const todayCount = activeProducts.filter((p) => p.daysLeft === 0).length;
  const within3dCount = activeProducts.filter((p) => p.daysLeft >= 0 && p.daysLeft <= 3).length;
  const expiredCount = activeProducts.filter((p) => p.daysLeft < 0).length;
  const lowStockCount = activeProducts.filter((p) => p.quantity <= 1).length;

  const filteredProducts = activeProducts.filter((p) => {
    const matchesSearch =
      !search.trim() ||
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.brand.toLowerCase().includes(search.toLowerCase());
    const matchesCat = categoryFilter === 'All' || p.category === categoryFilter;
    return matchesSearch && matchesCat;
  });

  const parentStatus: 'GREEN' | 'YELLOW' | 'RED' =
    expiredCount > 0 ? 'RED' : within3dCount > 0 ? 'YELLOW' : 'GREEN';

  const handleAddDemoProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const days = Number.parseInt(newDays, 10);
    setProducts((prev) => [
      {
        id: `demo-${Date.now()}`,
        name: newName.trim(),
        brand: 'Sample Brand',
        category: newCategory,
        quantity: 1,
        unit: 'pcs',
        storageLocation: newLocation,
        daysLeft: Number.isNaN(days) ? 5 : days,
        price: 4.5,
        status: 'active',
      },
      ...prev,
    ]);
    setNewName('');
  };

  const handleResetDemo = () => {
    setProducts(INITIAL_DEMO_PRODUCTS);
    setShopping(INITIAL_SHOPPING);
    setSearch('');
    setCategoryFilter('All');
  };

  const handleExportDemoPdf = () => {
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    doc.setFillColor(5, 150, 105);
    doc.rect(0, 0, 210, 30, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.text('Freshness Pocket Keeper — Sample Summary', 14, 15);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(`Stay Fresh. Save More. Waste Less. · Generated ${new Date().toLocaleDateString()}`, 14, 22);

    let y = 40;
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(`Active Inventory (${activeProducts.length} items)`, 14, y);
    y += 7;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    activeProducts.forEach((p) => {
      if (y > 265) {
        doc.addPage();
        y = 20;
      }
      const status = classifyDays(p.daysLeft).label;
      doc.text(`• ${p.name} (${p.brand}) — ${p.category}, ${p.storageLocation} · ${p.quantity} ${p.unit} · ${status}`, 14, y);
      y += 6;
    });

    y += 6;
    if (y > 260) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(`Shopping List (${shopping.length} items)`, 14, y);
    y += 7;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    shopping.forEach((s) => {
      doc.text(`${s.purchased ? '[x]' : '[ ]'} ${s.name} (${s.quantity} ${s.unit})`, 14, y);
      y += 6;
    });

    doc.save('freshness-pocket-keeper.pdf');
  };

  const navItems: Array<{ id: DemoTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dashboard', label: 'Demo Overview', icon: LayoutDashboard },
    { id: 'inventory', label: 'Sample Inventory', icon: Package },
    { id: 'calendar', label: 'Expiry Calendar', icon: Calendar },
    { id: 'family', label: 'Parent Care Preview', icon: HeartHandshake },
    { id: 'shopping', label: 'Shopping List', icon: ShoppingCart },
    { id: 'ai', label: 'Freshness AI Sample', icon: Sparkles },
  ];

  const aiSampleAnswer = useMemo(() => {
    const urgent = activeProducts
      .filter((p) => p.daysLeft >= 0 && p.daysLeft <= 3)
      .sort((a, b) => a.daysLeft - b.daysLeft);
    const expired = activeProducts.filter((p) => p.daysLeft < 0);
    if (aiQuestion.toLowerCase().includes('cook') || aiQuestion.toLowerCase().includes('recipe')) {
      const safeIngredients = activeProducts
        .filter((p) => p.daysLeft >= 0 && ['Vegetables', 'Dairy', 'Fruits'].includes(p.category))
        .map((p) => p.name);
      return safeIngredients.length > 0
        ? `Based on safe sample ingredients (${safeIngredients.join(', ')}), you can make a spinach yogurt smoothie or warm spinach breakfast bowl today while avoiding expired items.`
        : 'Add or restore safe vegetables/dairy in the sample inventory to preview meal ideas.';
    }
    const parts: string[] = [];
    if (urgent.length > 0) {
      parts.push(`Use first: ${urgent.map((u) => `${u.name} (${classifyDays(u.daysLeft).label})`).join(', ')}.`);
    } else {
      parts.push('No sample items are expiring in the next 3 days.');
    }
    if (expired.length > 0) {
      parts.push(`Discard or inspect safely (do not consume): ${expired.map((e) => e.name).join(', ')}.`);
    }
    return parts.join(' ');
  }, [activeProducts, aiQuestion]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 flex flex-col">
      {/* Unmistakable Demo Sandbox Banner */}
      <div className="border-b border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-4 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-medium text-amber-950 dark:text-amber-200">
          <span className="font-semibold">Interactive Demo Environment</span>
          <span aria-hidden="true">·</span>
          <span>Exploring sample household data in browser memory (nothing is saved to a real account)</span>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <a
            href="/api/download-html"
            download="freshness-pocket-keeper.html"
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-zinc-900 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-amber-100/60"
          >
            <Download className="h-3.5 w-3.5" />
            Download HTML
          </a>
          <button
            type="button"
            onClick={handleExportDemoPdf}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-zinc-900 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-amber-100/60 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Download PDF
          </button>
          <button
            type="button"
            onClick={handleResetDemo}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-zinc-900 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-amber-100/60 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Sample Data
          </button>
          <button
            type="button"
            onClick={() => onOpenActualApp('login')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
          >
            <LogIn className="h-3.5 w-3.5" />
            Switch to Actual App
          </button>
        </div>
      </div>

      <div className="flex-1 flex min-w-0">
        {/* Sidebar */}
        <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shrink-0">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-zinc-800">
            <BrandMark size="sm" />
          </div>

          <nav className="flex-1 p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`w-full flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 font-semibold'
                      : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-900'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="p-4 border-t border-slate-200 dark:border-zinc-800 space-y-2.5">
            <button
              type="button"
              onClick={() => onOpenActualApp('register')}
              className="w-full rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
            >
              Open Actual App
            </button>
            <button
              type="button"
              onClick={onExitDemo}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-900 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Home
            </button>
          </div>
        </aside>

        {/* Main Viewport */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="border-b border-slate-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-950/90 px-4 lg:px-8 py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open demo menu"
                className="lg:hidden rounded-lg p-2 text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800"
              >
                <Menu className="h-5 w-5" />
              </button>
              <span className="text-sm font-medium text-slate-500 dark:text-zinc-400">
                Demo / {navItems.find((i) => i.id === tab)?.label}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onExitDemo}
                className="lg:hidden rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs font-semibold"
              >
                Home
              </button>
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label="Toggle theme"
                className="rounded-xl border border-slate-200 dark:border-zinc-700 p-2 text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </header>

          <main className="flex-1 p-4 lg:p-8 max-w-6xl w-full mx-auto space-y-6">
            {tab === 'dashboard' && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-zinc-100">
                      Sample Household Overview
                    </h1>
                    <p className="text-sm text-slate-600 dark:text-zinc-400">
                      Try consuming items, adding test groceries, or inspecting Parent Care alerts before signing in.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('inventory')}
                    className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer self-start sm:self-auto"
                  >
                    Manage Sample Items
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
                  {[
                    { label: 'Active Sample Items', value: activeProducts.length, tone: 'text-slate-900 dark:text-zinc-100' },
                    { label: 'Safe (>7d)', value: safeCount, tone: 'text-emerald-700 dark:text-emerald-400' },
                    { label: 'Expiring Today', value: todayCount, tone: 'text-amber-700 dark:text-amber-400' },
                    { label: 'Within 3 Days', value: within3dCount, tone: 'text-orange-700 dark:text-orange-400' },
                    { label: 'Expired', value: expiredCount, tone: 'text-rose-700 dark:text-rose-400' },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4"
                    >
                      <div className="text-xs text-slate-500 dark:text-zinc-400">{stat.label}</div>
                      <div className={`mt-1.5 font-display text-2xl font-bold tabular-nums ${stat.tone}`}>
                        {stat.value}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6">
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-zinc-100 mb-4">
                    Sample Upcoming Expiry Queue
                  </h2>
                  <div className="divide-y divide-slate-100 dark:divide-zinc-800">
                    {[...activeProducts]
                      .sort((a, b) => a.daysLeft - b.daysLeft)
                      .map((item) => {
                        const info = classifyDays(item.daysLeft);
                        return (
                          <div key={item.id} className="py-3 flex items-center justify-between gap-4">
                            <div>
                              <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100">{item.name}</div>
                              <div className="text-xs text-slate-500 dark:text-zinc-400">
                                {item.category} · {item.storageLocation} · {item.quantity} {item.unit}
                              </div>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <span className={`text-xs font-semibold tabular-nums ${info.tone}`}>
                                {info.label}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setProducts((prev) =>
                                    prev.map((p) => (p.id === item.id ? { ...p, status: 'consumed' } : p))
                                  )
                                }
                                className="rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                              >
                                Mark Used
                              </button>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              </div>
            )}

            {tab === 'inventory' && (
              <div className="space-y-6">
                <form
                  onSubmit={handleAddDemoProduct}
                  className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 grid grid-cols-1 sm:grid-cols-5 gap-3"
                >
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Add sample product name..."
                    className="sm:col-span-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm"
                  />
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-sm"
                  >
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <select
                    value={newLocation}
                    onChange={(e) => setNewLocation(e.target.value)}
                    className="rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-sm"
                  >
                    {STORAGE_LOCATIONS.map((l) => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      value={newDays}
                      onChange={(e) => setNewDays(e.target.value)}
                      title="Days until expiry"
                      className="w-20 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2.5 py-2 text-sm tabular-nums"
                    />
                    <button
                      type="submit"
                      className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add
                    </button>
                  </div>
                </form>

                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Filter sample products..."
                      className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 pl-10 pr-3.5 py-2 text-sm"
                    />
                  </div>
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2 text-sm"
                  >
                    <option value="All">All Categories</option>
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredProducts.map((item) => {
                    const info = classifyDays(item.daysLeft);
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 flex flex-col justify-between gap-4"
                      >
                        <div>
                          <div className="text-xs text-slate-500 dark:text-zinc-400">
                            {item.category} · {item.storageLocation}
                          </div>
                          <h3 className="mt-1 font-display text-base font-bold text-slate-900 dark:text-zinc-100">
                            {item.name}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                            {item.brand} · {item.quantity} {item.unit}
                          </p>
                          <p className={`mt-2.5 text-xs font-semibold tabular-nums ${info.tone}`}>
                            {info.label}
                          </p>
                        </div>

                        <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-zinc-800">
                          <button
                            type="button"
                            onClick={() =>
                              setProducts((prev) =>
                                prev.map((p) => (p.id === item.id ? { ...p, status: 'consumed' } : p))
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Consume
                          </button>
                          <button
                            type="button"
                            onClick={() => setProducts((prev) => prev.filter((p) => p.id !== item.id))}
                            aria-label={`Remove ${item.name}`}
                            className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === 'calendar' && (
              <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4">
                <h1 className="font-display text-xl font-bold text-slate-900 dark:text-zinc-100">
                  Sample Expiry Timeline Schedule
                </h1>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    { title: 'Action Required (Expired / Today)', items: activeProducts.filter((p) => p.daysLeft <= 0) },
                    { title: 'Expiring Within 7 Days', items: activeProducts.filter((p) => p.daysLeft > 0 && p.daysLeft <= 7) },
                    { title: 'Safe (> 7 Days)', items: activeProducts.filter((p) => p.daysLeft > 7) },
                  ].map((group) => (
                    <div key={group.title} className="rounded-xl border border-slate-200 dark:border-zinc-800 p-4 space-y-2.5">
                      <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-zinc-100">
                        {group.title}
                      </h2>
                      {group.items.length === 0 ? (
                        <p className="text-xs text-slate-500">No items in this window.</p>
                      ) : (
                        group.items.map((item) => (
                          <div key={item.id} className="text-xs flex justify-between gap-2 py-1 border-t border-slate-100 dark:border-zinc-800">
                            <span className="font-medium truncate">{item.name}</span>
                            <span className={`tabular-nums shrink-0 ${classifyDays(item.daysLeft).tone}`}>
                              {classifyDays(item.daysLeft).label}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'family' && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        Sample Cross-Border Care · Parent in Bengaluru (IST) · Viewer in Seattle (PST)
                      </p>
                      <h1 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-zinc-100">
                        Parent Care Status: {parentStatus}
                      </h1>
                    </div>
                    <span
                      className={`text-xs font-bold tabular-nums ${
                        parentStatus === 'RED'
                          ? 'text-rose-600'
                          : parentStatus === 'YELLOW'
                            ? 'text-amber-600'
                            : 'text-emerald-600'
                      }`}
                    >
                      {expiredCount} expired · {within3dCount} urgent · {lowStockCount} low stock
                    </span>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-zinc-400">
                    Try marking expired or urgent items as consumed in Sample Inventory — this Parent Care status updates automatically from GREEN, YELLOW, and RED rules.
                  </p>
                </div>
              </div>
            )}

            {tab === 'shopping' && (
              <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4">
                <h1 className="font-display text-xl font-bold text-slate-900 dark:text-zinc-100">
                  Sample Shopping Checklist
                </h1>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newShopName.trim()) return;
                    setShopping((prev) => [
                      { id: `shop-${Date.now()}`, name: newShopName.trim(), category: 'Other', quantity: 1, unit: 'pcs', purchased: false },
                      ...prev,
                    ]);
                    setNewShopName('');
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={newShopName}
                    onChange={(e) => setNewShopName(e.target.value)}
                    placeholder="Add item to sample list..."
                    className="flex-1 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    Add
                  </button>
                </form>

                <div className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {shopping.map((item) => (
                    <label key={item.id} className="flex items-center justify-between py-2.5 cursor-pointer">
                      <span className="flex items-center gap-3 text-sm">
                        <input
                          type="checkbox"
                          checked={item.purchased}
                          onChange={() =>
                            setShopping((prev) =>
                              prev.map((s) => (s.id === item.id ? { ...s, purchased: !s.purchased } : s))
                            )
                          }
                          className="h-4 w-4 accent-emerald-600"
                        />
                        <span className={item.purchased ? 'line-through text-slate-400' : 'font-medium'}>
                          {item.name}
                        </span>
                      </span>
                      <span className="text-xs text-slate-500 tabular-nums">
                        {item.quantity} {item.unit}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {tab === 'ai' && (
              <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4">
                <h1 className="font-display text-xl font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-emerald-600" />
                  Freshness AI Demo Preview
                </h1>
                <div className="flex flex-wrap gap-2">
                  {[
                    'What should I use first today?',
                    'What can I cook with safe sample ingredients?',
                  ].map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => setAiQuestion(prompt)}
                      className={`rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                        aiQuestion === prompt
                          ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-zinc-700'
                      }`}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 p-4 text-sm leading-relaxed text-slate-800 dark:text-zinc-200">
                  {aiSampleAnswer}
                </div>
                <div className="flex items-start gap-2 text-xs text-slate-500 dark:text-zinc-400">
                  <AlertCircle className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    In the Actual App, Freshness AI uses Gemini grounded strictly on your live household database and history.
                  </span>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileNavOpen(false)} />
          <div className="relative z-10 w-72 max-w-[85vw] bg-white dark:bg-zinc-950 border-r border-slate-200 dark:border-zinc-800 flex flex-col h-full">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between">
              <BrandMark size="sm" />
              <button type="button" onClick={() => setMobileNavOpen(false)} className="p-1 text-slate-500">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                      tab === item.id
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 font-semibold'
                        : 'text-slate-600 dark:text-zinc-400'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 dark:border-zinc-800 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  onOpenActualApp('login');
                }}
                className="w-full rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white"
              >
                Switch to Actual App
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  onExitDemo();
                }}
                className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 py-2 text-xs font-semibold"
              >
                Back to Home
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
