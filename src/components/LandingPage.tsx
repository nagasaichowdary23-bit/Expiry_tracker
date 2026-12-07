import React, { useState } from 'react';
import {
  ArrowRight,
  Bell,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  Globe,
  Menu,
  Moon,
  Shield,
  ShoppingCart,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { BrandMark, ProductImage } from './BrandMark.tsx';
import { PWAInstallButton } from './PWAControls.tsx';
import { apiRequest } from '../api.ts';

interface LandingPageProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
}

const FAQS = [
  {
    q: 'Do I need an email address or phone number to create an account?',
    a: 'No. Registration only asks for your full name and a password. We generate a unique Account ID and a one-time Recovery Code so your privacy stays protected.',
  },
  {
    q: 'How does Family Connect work across countries like India and the USA?',
    a: 'Your parent creates their own account and generates a secure invitation link or code. You accept that invitation from your own separate account anywhere in the world—without ever needing their password. Timestamps automatically convert to your local timezone while preserving the original local time.',
  },
  {
    q: 'What permissions can I set for family members?',
    a: 'Viewer is the default permission for all invited members: they can monitor expiry status, products, and alerts without editing anything. You can also grant Manager access to trusted family members so they can add items or update quantities.',
  },
  {
    q: 'Does scanning a barcode automatically know the expiry date?',
    a: 'No. Standard retail barcodes identify the brand and product name via Open Food Facts, not batch-level expiry dates. After scanning, you always verify the details and enter the expiry date printed on the package.',
  },
  {
    q: 'How does Freshness AI keep food and medicine advice safe?',
    a: 'Freshness AI reads only your real inventory records—it never invents products or recommends consuming expired food or expired medicines. It reminds you to inspect perishables and follow storage labels.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  theme,
  onToggleTheme,
  onOpenAuth,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [previewTab, setPreviewTab] = useState<'expiry' | 'alerts' | 'family'>('expiry');

  const [contactName, setContactName] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [contactMsg, setContactMsg] = useState('');
  const [contactSending, setContactSending] = useState(false);
  const [contactStatus, setContactStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactStatus(null);
    setContactSending(true);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>('/api/support', {
        method: 'POST',
        body: JSON.stringify({
          name: contactName,
          contact: contactInfo,
          subject: 'Landing Page Inquiry',
          message: contactMsg,
          type: 'contact',
        }),
      });
      setContactStatus({ ok: true, text: res.message });
      setContactName('');
      setContactInfo('');
      setContactMsg('');
    } catch (err: unknown) {
      setContactStatus({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to send message right now.',
      });
    } finally {
      setContactSending(false);
    }
  };

  return (
    <div id="home" className="min-h-screen bg-slate-50 text-slate-900 dark:bg-zinc-950 dark:text-zinc-100">
      {/* Sticky Top Bar adhering to clean 3-zone layout */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-zinc-800/80 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-3.5">
          <a href="#home" className="shrink-0">
            <BrandMark />
          </a>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-zinc-300">
            <a href="#features" className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#family-connect" className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0">
              Family Connect
            </a>
            <a href="#freshness-ai" className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0">
              Freshness AI
            </a>
            <a href="#about" className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0">
              About Us
            </a>
            <a href="#contact" className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0">
              Contact
            </a>
          </nav>

          <div className="hidden md:flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-zinc-200 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Get Started
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle navigation menu"
            className="lg:hidden rounded-lg p-2 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-6 py-4 space-y-3">
            <div className="grid grid-cols-2 gap-3 text-sm font-medium text-slate-700 dark:text-zinc-200">
              <a href="#features" onClick={() => setMobileMenuOpen(false)}>Features</a>
              <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)}>How It Works</a>
              <a href="#family-connect" onClick={() => setMobileMenuOpen(false)}>Family Connect</a>
              <a href="#freshness-ai" onClick={() => setMobileMenuOpen(false)}>Freshness AI</a>
              <a href="#about" onClick={() => setMobileMenuOpen(false)}>About Us</a>
              <a href="#contact" onClick={() => setMobileMenuOpen(false)}>Contact</a>
            </div>
            <div className="flex items-center gap-3 pt-2 border-t border-slate-100 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAuth('login');
                }}
                className="flex-1 rounded-xl border border-slate-200 dark:border-zinc-700 py-2 text-sm font-medium"
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAuth('register');
                }}
                className="flex-1 rounded-xl bg-emerald-600 py-2 text-sm font-semibold text-white"
              >
                Get Started
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="mx-auto max-w-7xl px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-medium tracking-wide text-emerald-700 dark:text-emerald-400">
              Freshness Pocket Keeper · Stay Fresh. Save More. Waste Less.
            </p>
            <h1 className="mt-4 font-display font-bold tracking-tight text-slate-900 dark:text-zinc-50 text-[clamp(2.25rem,4vw,3.5rem)] leading-[1.08] text-balance">
              Take Control of Your Products. Care for Your Family. Reduce Waste.
            </h1>
            <p className="mt-5 max-w-xl text-base lg:text-lg leading-relaxed text-slate-600 dark:text-zinc-300">
              Your intelligent companion for expiry tracking, smart reminders, family inventory management and waste reduction.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Get Started
                <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href="#features"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-6 py-3 text-sm font-semibold text-slate-800 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
              >
                Explore Features
              </a>
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label="Toggle light or dark mode"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-3 text-sm font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500 dark:text-zinc-400">
              <span>Account ID sign-in (no phone or email required)</span>
              <span aria-hidden="true">·</span>
              <span>Global timezones &amp; currencies</span>
              <span aria-hidden="true">·</span>
              <span>Installable PWA</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[320px] overflow-hidden rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
              <ProductImage
                src="/src/assets/images/hero_fresh_kitchen_1796408226138.jpg"
                alt="Sunlit modern kitchen refrigerator and glass pantry stocked with fresh produce"
                className="h-full w-full object-cover aspect-16/10 lg:aspect-auto"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/45 to-transparent p-6 text-white">
                <p className="text-xs font-medium text-emerald-300">
                  Household Pantry &amp; Family Care Workspace
                </p>
                <p className="mt-1 text-sm text-slate-100">
                  Track perishables, medicines, and household essentials across refrigerators, freezers, and pantries worldwide.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Interactive Product, Notification & Family Preview */}
        <div className="mt-12 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 lg:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-slate-200 dark:border-zinc-800">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100">
                Interactive Platform Preview
              </h2>
              <p className="text-sm text-slate-500 dark:text-zinc-400">
                Explore how expiry tracking, smart alerts, and Parent Care monitoring work inside the app.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-zinc-800 self-start">
              <button
                type="button"
                onClick={() => setPreviewTab('expiry')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  previewTab === 'expiry'
                    ? 'bg-white dark:bg-zinc-900 text-slate-900 dark:text-zinc-100 shadow-xs'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                Product Cards
              </button>
              <button
                type="button"
                onClick={() => setPreviewTab('alerts')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  previewTab === 'alerts'
                    ? 'bg-white dark:bg-zinc-900 text-slate-900 dark:text-zinc-100 shadow-xs'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                Expiry Notifications
              </button>
              <button
                type="button"
                onClick={() => setPreviewTab('family')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  previewTab === 'family'
                    ? 'bg-white dark:bg-zinc-900 text-slate-900 dark:text-zinc-100 shadow-xs'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                Parent Care View
              </button>
            </div>
          </div>

          {previewTab === 'expiry' && (
            <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-5">
              {[
                {
                  name: 'Fresh Baby Spinach',
                  meta: 'Vegetables · Refrigerator · 250 g',
                  status: 'Expiring today',
                  tone: 'text-amber-700 dark:text-amber-400',
                  note: 'Inspect leaves before cooking',
                },
                {
                  name: 'Organic Whole Milk',
                  meta: 'Dairy · Refrigerator · 1 L',
                  status: 'Expires in 2 days',
                  tone: 'text-orange-700 dark:text-orange-400',
                  note: 'Scheduled 3-day & 1-day alerts',
                },
                {
                  name: 'Vitamin D3 2000 IU',
                  meta: 'Medicines · Medicine cabinet · 1 bottle',
                  status: 'Safe · 45 days left',
                  tone: 'text-emerald-700 dark:text-emerald-400',
                  note: 'Stored away from moisture',
                },
              ].map((item) => (
                <div
                  key={item.name}
                  className="rounded-xl border border-slate-200 dark:border-zinc-800 p-4 bg-slate-50/70 dark:bg-zinc-950/60 transition-transform duration-150 hover:-translate-y-0.5"
                >
                  <p className="text-xs text-slate-500 dark:text-zinc-400">{item.meta}</p>
                  <h3 className="mt-1.5 font-display text-base font-semibold text-slate-900 dark:text-zinc-100">
                    {item.name}
                  </h3>
                  <p className={`mt-2 text-xs font-semibold tabular-nums ${item.tone}`}>{item.status}</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">{item.note}</p>
                </div>
              ))}
            </div>
          )}

          {previewTab === 'alerts' && (
            <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                {
                  title: '7 Days Before Expiry · Greek Yogurt',
                  body: 'Automated schedule reminds you one week ahead so you can plan meals without last-minute waste.',
                },
                {
                  title: '1 Day Before Expiry · Family Care Alert',
                  body: 'When enabled by your parent, urgent 24-hour expiry alerts notify connected family viewers automatically.',
                },
              ].map((n) => (
                <div
                  key={n.title}
                  className="flex items-start gap-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 p-4 bg-slate-50/70 dark:bg-zinc-950/60"
                >
                  <Bell className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">{n.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">{n.body}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {previewTab === 'family' && (
            <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="rounded-xl border border-slate-200 dark:border-zinc-800 p-4 bg-slate-50/70 dark:bg-zinc-950/60">
                <p className="text-xs text-slate-500 dark:text-zinc-400">Parent Account · Bengaluru (IST)</p>
                <p className="mt-1 font-display font-semibold text-slate-900 dark:text-zinc-100">
                  Status: YELLOW · Attention Needed
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">
                  2 products nearing expiry within 3 days
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-zinc-800 p-4 bg-slate-50/70 dark:bg-zinc-950/60">
                <p className="text-xs text-slate-500 dark:text-zinc-400">Child Viewer · Seattle (PST)</p>
                <p className="mt-1 font-display font-semibold text-slate-900 dark:text-zinc-100">
                  Role: Viewer (Read-Only)
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">
                  Timestamps shown in Seattle time + parent&apos;s IST time
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-zinc-800 p-4 bg-slate-50/70 dark:bg-zinc-950/60">
                <p className="text-xs text-slate-500 dark:text-zinc-400">Privacy Controls</p>
                <p className="mt-1 font-display font-semibold text-slate-900 dark:text-zinc-100">
                  Separate Accounts
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">
                  No shared passwords; owner can revoke access anytime
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Key Features Bento Grid */}
      <section id="features" className="mx-auto max-w-7xl px-6 py-16 border-t border-slate-200 dark:border-zinc-800">
        <div className="max-w-2xl">
          <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-zinc-100 text-balance">
            Built for complete household clarity
          </h2>
          <p className="mt-3 text-base text-slate-600 dark:text-zinc-400">
            Every feature works together on a real database—from barcode scanning and expiry calendars to shared family shopping lists.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden flex flex-col">
            <ProductImage
              src="/src/assets/images/feature_smart_pantry_1796408226536.jpg"
              alt="Fresh produce, glass milk bottle, and airtight pantry jars organized neatly"
              className="h-64 w-full object-cover"
            />
            <div className="p-6 flex-1">
              <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-zinc-100">
                Timezone-Aware Expiry Tracking &amp; Interactive Calendar
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
                Automatically classifies every item into Safe, Expiring Soon, Expiring Very Soon, Expiring Today, or Expired using your exact local timezone. Inspect daily commitments in Monthly or Weekly calendar views.
              </p>
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-1 gap-6">
            <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6">
              <Camera className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
              <h3 className="mt-3 font-display text-lg font-semibold text-slate-900 dark:text-zinc-100">
                Camera Barcode Scanner
              </h3>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
                Scan EAN or UPC barcodes with your device camera to look up product names and brands via Open Food Facts, then verify and enter the package expiry date.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6">
              <ShoppingCart className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
              <h3 className="mt-3 font-display text-lg font-semibold text-slate-900 dark:text-zinc-100">
                Smart Shopping Lists &amp; Low-Stock Sync
              </h3>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
                Receive automatic restock suggestions when items dip low, share lists across family groups, and convert purchased items directly into inventory.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6">
              <Calendar className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
              <h3 className="mt-3 font-display text-lg font-semibold text-slate-900 dark:text-zinc-100">
                Transparent Waste &amp; Savings Analytics
              </h3>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
                Track items saved before expiry and actual purchase value preserved across weekly, monthly, and yearly CSV or PDF reports.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-6 py-16 border-t border-slate-200 dark:border-zinc-800">
        <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-zinc-100">
          How It Works
        </h2>
        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {[
            {
              step: '01. Create Your Account ID',
              desc: 'Register with only your full name and password. Receive a unique Account ID and Recovery Code instantly.',
            },
            {
              step: '02. Add or Scan Products',
              desc: 'Log groceries, medicines, and household essentials by storage location—or scan retail barcodes in seconds.',
            },
            {
              step: '03. Act on Timely Alerts',
              desc: 'Get deduplicated 7-day, 3-day, 1-day, and same-day reminders plus Freshness AI recipe and priority tips.',
            },
            {
              step: '04. Connect Your Family',
              desc: 'Invite loved ones with role-based permissions so they can monitor parent households from anywhere in the world.',
            },
          ].map((item) => (
            <div key={item.step} className="pt-4 border-t border-slate-200 dark:border-zinc-800">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-zinc-100">
                {item.step}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-zinc-400">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Family Connect Spotlight */}
      <section id="family-connect" className="mx-auto max-w-7xl px-6 py-16 border-t border-slate-200 dark:border-zinc-800">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 overflow-hidden rounded-2xl border border-slate-200 dark:border-zinc-800">
            <ProductImage
              src="/src/assets/images/feature_family_connect_1796408226455.jpg"
              alt="Mother in a sunlit kitchen organizing fresh vegetables while checking her tablet"
              className="h-full w-full object-cover min-h-[300px]"
            />
          </div>
          <div className="lg:col-span-6 flex flex-col justify-center">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <Users className="h-4 w-4" />
              Signature Feature · Family Connect &amp; Parent Care
            </div>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-zinc-100 text-balance">
              Care for parents living abroad without sharing passwords
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-zinc-300">
              Whether your parents live in India and you live in the United States, UK, Canada, or Australia, Family Connect bridges time zones seamlessly. Parents generate an invite code or link, and children monitor expiry status, medicines, and weekly inventory updates using their own separate account.
            </p>
            <ul className="mt-6 space-y-2.5 text-sm text-slate-700 dark:text-zinc-300">
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>Viewer (read-only) default permission protects parent control over their own household.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>Green, Yellow, and Red Parent Care status calculated directly from real inventory records.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>Dual timezone timestamps display both your local time and your parent&apos;s original time.</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Freshness AI Spotlight */}
      <section id="freshness-ai" className="mx-auto max-w-7xl px-6 py-16 border-t border-slate-200 dark:border-zinc-800">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center order-2 lg:order-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <Sparkles className="h-4 w-4" />
              Freshness AI Assistant
            </div>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-zinc-100 text-balance">
              Intelligent answers grounded strictly in your real inventory
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-zinc-300">
              Ask natural questions like &ldquo;What should I use first?&rdquo; or &ldquo;What can I cook using my available vegetables?&rdquo; Freshness AI inspects your live inventory, suggests meals from safe ingredients, flags low-stock essentials, and strictly blocks unsafe recommendations for expired items.
            </p>
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              {[
                'Use-first priority sequencing',
                'Safe ingredient recipe ideas',
                'Low-stock restock planning',
                'Weekly waste-reduction summary',
              ].map((cap) => (
                <div
                  key={cap}
                  className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3 font-medium text-slate-800 dark:text-zinc-200"
                >
                  {cap}
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 order-1 lg:order-2 overflow-hidden rounded-2xl border border-slate-200 dark:border-zinc-800">
            <ProductImage
              src="/src/assets/images/feature_ai_kitchen_1796408227698.jpg"
              alt="Fresh kitchen ingredients beside a tablet showing meal planning"
              className="h-full w-full object-cover min-h-[300px]"
            />
          </div>
        </div>
      </section>

      {/* Why Freshness Pocket Keeper & Benefits + About */}
      <section id="about" className="mx-auto max-w-7xl px-6 py-16 border-t border-slate-200 dark:border-zinc-800">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-5">
            <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-zinc-100 text-balance">
              Why Freshness Pocket Keeper?
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-zinc-300">
              Our mission is to help families prevent unnecessary waste, manage products intelligently, and take care of loved ones from anywhere in the world—without intrusive sign-up barriers or unnecessary data collection.
            </p>
          </div>
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
            {[
              {
                icon: Shield,
                title: 'Privacy-First Identity',
                body: 'No mandatory email or phone number. Passwords are salted and hashed with scrypt, with rate-limited login protection.',
              },
              {
                icon: Globe,
                title: 'International by Design',
                body: 'Supports multiple currencies (USD, INR, GBP, EUR, CAD, AUD), date formats, languages, and global IANA timezones.',
              },
              {
                icon: Bell,
                title: 'Deduplicated Reminders',
                body: 'Backend scheduled checks send timely 7, 3, 1, and 0-day alerts without flooding your notification feed.',
              },
              {
                icon: Users,
                title: 'Granular Family Roles',
                body: 'Separate Owner, Manager, and Viewer roles ensure everyone has the exact level of access they need.',
              },
            ].map((b) => (
              <div
                key={b.title}
                className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5"
              >
                <b.icon className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-zinc-100">
                  {b.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-zinc-400">{b.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-4xl px-6 py-16 border-t border-slate-200 dark:border-zinc-800">
        <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-zinc-100 text-center">
          Frequently Asked Questions
        </h2>
        <div className="mt-8 divide-y divide-slate-200 dark:divide-zinc-800 border-y border-slate-200 dark:border-zinc-800">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="py-4">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-4 text-left font-display text-base font-semibold text-slate-900 dark:text-zinc-100 cursor-pointer"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-5 w-5 text-slate-400 shrink-0 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-zinc-400">{item.a}</p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Contact */}
      <section id="contact" className="mx-auto max-w-4xl px-6 py-16 border-t border-slate-200 dark:border-zinc-800">
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 lg:p-10">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-zinc-100">
            Contact &amp; Support
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-zinc-400">
            Have questions about Family Connect, accessibility, or enterprise household setups? Send us a message directly.
          </p>

          <form onSubmit={handleContactSubmit} className="mt-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-zinc-200 mb-1">
                  Your name
                </label>
                <input
                  type="text"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Enter your name"
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-zinc-200 mb-1">
                  Optional reply contact (email or note)
                </label>
                <input
                  type="text"
                  value={contactInfo}
                  onChange={(e) => setContactInfo(e.target.value)}
                  placeholder="Optional"
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-zinc-200 mb-1">
                Message
              </label>
              <textarea
                required
                rows={3}
                value={contactMsg}
                onChange={(e) => setContactMsg(e.target.value)}
                placeholder="How can we help?"
                className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm"
              />
            </div>

            {contactStatus && (
              <div
                className={`rounded-xl p-3 text-sm ${
                  contactStatus.ok
                    ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
                    : 'bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200'
                }`}
              >
                {contactStatus.text}
              </div>
            )}

            <button
              type="submit"
              disabled={contactSending}
              className="rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {contactSending ? 'Sending...' : 'Send Message'}
            </button>
          </form>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <div className="mx-auto max-w-7xl px-6 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <BrandMark size="sm" />
            <p className="mt-2 text-xs text-slate-500 dark:text-zinc-400">
              Stay Fresh. Save More. Waste Less.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs text-slate-600 dark:text-zinc-400">
            <a href="#features" className="hover:text-emerald-600">Features</a>
            <a href="#family-connect" className="hover:text-emerald-600">Family Connect</a>
            <a href="#freshness-ai" className="hover:text-emerald-600">Freshness AI</a>
            <a href="#contact" className="hover:text-emerald-600">Contact</a>
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-1.5 hover:text-emerald-600 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
            </button>
            <PWAInstallButton compact />
          </div>
        </div>
      </footer>
    </div>
  );
};
