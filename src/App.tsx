import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  Calendar,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { apiRequest, setMemoryToken } from './api.ts';
import { signOutFirebase } from './firebase.ts';
import { t } from './i18n.ts';
import type { CreatorStatus, FamilyGroup, FamilyRole, Product, UserProfile, UserSettings } from './types.ts';
import { BrandMark } from './components/BrandMark.tsx';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { DemoWorkspace } from './components/DemoWorkspace.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { InventoryView } from './components/InventoryView.tsx';
import { ExpiryCalendarView } from './components/ExpiryCalendarView.tsx';
import { FreshnessAIView } from './components/FreshnessAIView.tsx';
import { FamilyConnectView } from './components/FamilyConnectView.tsx';
import { ParentCareView } from './components/ParentCareView.tsx';
import { ShoppingListView } from './components/ShoppingListView.tsx';
import { AnalyticsView } from './components/AnalyticsView.tsx';
import { NotificationsView } from './components/NotificationsView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { ProductFormModal } from './components/ProductFormModal.tsx';
import { BarcodeScannerModal, type BarcodeLookupResult } from './components/BarcodeScannerModal.tsx';
import { ProductDetailModal } from './components/ProductDetailModal.tsx';
import { OnboardingModal } from './components/OnboardingModal.tsx';
import { CreatorView } from './components/CreatorView.tsx';

type NavTab =
  | 'dashboard'
  | 'inventory'
  | 'calendar'
  | 'ai'
  | 'family'
  | 'parentCare'
  | 'shopping'
  | 'analytics'
  | 'notifications'
  | 'creator'
  | 'settings';

export default function App() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [guestTheme, setGuestTheme] = useState<'light' | 'dark'>('light');
  const [pendingInviteToken, setPendingInviteToken] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('invite');
  });
  const [pendingJoinRef, setPendingJoinRef] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('join');
  });
  const [pendingCreatorIntent, setPendingCreatorIntent] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('creator') === '1';
  });
  const [demoMode, setDemoMode] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('demo') === '1' || window.location.pathname === '/demo';
  });
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | null>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('join') || params.get('invite')) return 'register';
    if (params.get('creator') === '1') return 'login';
    return null;
  });
  const [creatorStatus, setCreatorStatus] = useState<CreatorStatus>({
    isCreator: false,
    hasCreator: false,
    passcodeRequired: false,
  });

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [activeOwnerId, setActiveOwnerId] = useState<string>('');
  const [activeOwnerName, setActiveOwnerName] = useState<string>('');
  const [accessRole, setAccessRole] = useState<FamilyRole>('owner');
  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [familyGroups, setFamilyGroups] = useState<FamilyGroup[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [parentCareOwnerId, setParentCareOwnerId] = useState<string>('');

  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [barcodePrefill, setBarcodePrefill] = useState<BarcodeLookupResult | null>(null);
  const [showScanner, setShowScanner] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(false);

  const effectiveTheme = settings?.theme || guestTheme;

  useEffect(() => {
    const root = document.documentElement;
    if (effectiveTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [effectiveTheme]);

  // Restore session if cookie exists
  useEffect(() => {
    const init = async () => {
      try {
        const res = await apiRequest<{ user: UserProfile; settings: UserSettings }>('/api/auth/me');
        setUser(res.user);
        setSettings(res.settings);
        setActiveOwnerId(res.user.id);
        setActiveOwnerName(res.user.fullName);
        setParentCareOwnerId(res.user.id);
      } catch {
        // Not signed in
      } finally {
        setBooting(false);
      }
    };
    void init();
  }, []);

  const loadFamilyGroups = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiRequest<{ groups: FamilyGroup[] }>('/api/family/groups');
      setFamilyGroups(res.groups);
    } catch {
      // ignore
    }
  }, [user]);

  const loadProducts = useCallback(async () => {
    if (!user || !activeOwnerId) return;
    setProductsLoading(true);
    try {
      const res = await apiRequest<{
        owner: { id: string; fullName: string };
        accessRole: FamilyRole;
        items: Product[];
      }>(`/api/products?ownerId=${encodeURIComponent(activeOwnerId)}&status=all`);
      setProducts(res.items);
      setActiveOwnerName(res.owner.fullName);
      setAccessRole(res.accessRole);
    } finally {
      setProductsLoading(false);
    }
  }, [user, activeOwnerId]);

  const loadUnreadNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiRequest<{ unreadCount: number }>('/api/notifications');
      setUnreadCount(res.unreadCount);
    } catch {
      // ignore
    }
  }, [user]);

  const loadCreatorStatus = useCallback(async () => {
    if (!user) return;
    try {
      const status = await apiRequest<CreatorStatus>('/api/creator/status');
      setCreatorStatus(status);
      if (status.isCreator !== Boolean(user.isCreator)) {
        setUser((prev) => (prev ? { ...prev, isCreator: status.isCreator } : prev));
      }
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    void loadFamilyGroups();
    void loadUnreadNotifications();
    void loadCreatorStatus();
  }, [user, loadFamilyGroups, loadUnreadNotifications, loadCreatorStatus]);

  useEffect(() => {
    if (!user || !pendingCreatorIntent) return;
    setActiveTab('creator');
    setPendingCreatorIntent(false);
    window.history.replaceState({}, '', window.location.pathname);
  }, [user, pendingCreatorIntent]);

  useEffect(() => {
    if (!user || !activeOwnerId) return;
    void loadProducts();
  }, [user, activeOwnerId, loadProducts]);

  // Accept invite token automatically after sign in/register if present in URL
  useEffect(() => {
    if (!user || !pendingInviteToken) return;
    const acceptPending = async () => {
      try {
        await apiRequest('/api/family/invitations/accept', {
          method: 'POST',
          body: JSON.stringify({ codeOrToken: pendingInviteToken }),
        });
        setActiveTab('family');
        await loadFamilyGroups();
      } catch {
        // ignore if already accepted or expired
      } finally {
        setPendingInviteToken(null);
        const cleanUrl = window.location.pathname;
        window.history.replaceState({}, '', cleanUrl);
      }
    };
    void acceptPending();
  }, [user, pendingInviteToken, loadFamilyGroups]);

  const handleAuthenticated = (u: UserProfile, s: UserSettings) => {
    setUser(u);
    setSettings(s);
    setActiveOwnerId(u.id);
    setActiveOwnerName(u.fullName);
    setParentCareOwnerId(u.id);
    setAuthModalMode(null);
    setDemoMode(false);
    if (window.location.pathname === '/demo' || window.location.search.includes('demo=1')) {
      window.history.replaceState({}, '', '/');
    }
    if (pendingJoinRef) {
      setPendingJoinRef(null);
      window.history.replaceState({}, '', window.location.pathname);
    }
    if (pendingCreatorIntent) {
      setActiveTab('creator');
      setPendingCreatorIntent(false);
      window.history.replaceState({}, '', window.location.pathname);
    }
    if (!s.onboardingCompleted) {
      setShowOnboarding(true);
    }
  };

  const handleLogout = async () => {
    try {
      await Promise.all([
        apiRequest('/api/auth/logout', { method: 'POST' }),
        signOutFirebase(),
      ]);
    } catch {
      // ignore
    }
    setMemoryToken(null);
    setUser(null);
    setSettings(null);
    setCreatorStatus({ isCreator: false, hasCreator: false, passcodeRequired: false });
    setProducts([]);
    setFamilyGroups([]);
    setActiveTab('dashboard');
  };

  const openDemo = () => {
    setDemoMode(true);
    setAuthModalMode(null);
    if (!window.location.search.includes('demo=1')) {
      window.history.pushState({}, '', '/?demo=1');
    }
  };

  const exitDemo = () => {
    setDemoMode(false);
    if (window.location.search.includes('demo=1') || window.location.pathname === '/demo') {
      window.history.pushState({}, '', '/');
    }
  };

  const toggleTheme = async () => {
    const next = effectiveTheme === 'dark' ? 'light' : 'dark';
    if (user && settings) {
      setSettings({ ...settings, theme: next });
      try {
        await apiRequest('/api/settings', {
          method: 'PUT',
          body: JSON.stringify({ theme: next }),
        });
      } catch {
        // ignore
      }
    } else {
      setGuestTheme(next);
    }
  };

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-zinc-950 text-slate-600 dark:text-zinc-300 text-sm">
        Loading Freshness Pocket Keeper...
      </div>
    );
  }

  if (!user || !settings) {
    return (
      <>
        {demoMode ? (
          <DemoWorkspace
            theme={effectiveTheme}
            onToggleTheme={() => void toggleTheme()}
            onExitDemo={exitDemo}
            onOpenActualApp={(mode) => setAuthModalMode(mode)}
          />
        ) : (
          <LandingPage
            theme={effectiveTheme}
            onToggleTheme={() => void toggleTheme()}
            onOpenAuth={(mode) => setAuthModalMode(mode)}
            onOpenDemo={openDemo}
          />
        )}
        {authModalMode && (
          <AuthModal
            initialMode={authModalMode}
            inviteCodeFromUrl={pendingInviteToken}
            joinRefFromUrl={pendingJoinRef}
            onClose={() => setAuthModalMode(null)}
            onAuthenticated={handleAuthenticated}
          />
        )}
        <OfflineIndicator />
      </>
    );
  }

  const lang = settings.language || 'en';
  const showCreatorNav = Boolean(user.isCreator) || !creatorStatus.hasCreator || creatorStatus.passcodeRequired;
  const navItems: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { id: 'dashboard', label: t(lang, 'dashboard'), icon: LayoutDashboard },
    { id: 'inventory', label: t(lang, 'inventory'), icon: Package },
    { id: 'calendar', label: t(lang, 'calendar'), icon: Calendar },
    { id: 'ai', label: t(lang, 'ai'), icon: Sparkles },
    { id: 'family', label: t(lang, 'family'), icon: Users },
    { id: 'parentCare', label: t(lang, 'parentCare'), icon: HeartHandshake },
    { id: 'shopping', label: t(lang, 'shopping'), icon: ShoppingCart },
    { id: 'analytics', label: t(lang, 'analytics'), icon: BarChart3 },
    { id: 'notifications', label: t(lang, 'notifications'), icon: Bell, badge: unreadCount },
    ...(showCreatorNav ? [{ id: 'creator' as NavTab, label: t(lang, 'creator'), icon: ShieldCheck }] : []),
    { id: 'settings', label: t(lang, 'settings'), icon: Settings },
  ];

  const availableHouseholds = (() => {
    const map = new Map<string, string>();
    map.set(user.id, `${user.fullName} (My Household)`);
    for (const g of familyGroups) {
      if (!map.has(g.ownerUserId)) {
        map.set(g.ownerUserId, `${g.ownerName} (${g.myRole})`);
      }
    }
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  })();

  const refreshAll = () => {
    void loadProducts();
    void loadUnreadNotifications();
    void loadFamilyGroups();
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shrink-0">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-zinc-800">
          <BrandMark size="sm" />
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 font-semibold'
                    : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-900 hover:text-slate-900 dark:hover:text-zinc-100'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="font-mono text-xs tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-zinc-800 space-y-3">
          <div className="text-xs">
            <div className="font-semibold text-slate-900 dark:text-zinc-100 truncate">{user.fullName}</div>
            <div className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">{user.accountId}</div>
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-zinc-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-900 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            {t(lang, 'signOut')}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md px-4 lg:px-8 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden rounded-lg p-2 text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-medium text-slate-500 dark:text-zinc-400 truncate">
              Actual App · {navItems.find((i) => i.id === activeTab)?.label}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {availableHouseholds.length > 1 && (
              <select
                aria-label="Active household inventory"
                value={activeOwnerId}
                onChange={(e) => setActiveOwnerId(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-900 px-3 py-1.5 text-xs font-medium max-w-[190px] truncate"
              >
                {availableHouseholds.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.label}
                  </option>
                ))}
              </select>
            )}

            <PWAInstallButton compact />

            <button
              type="button"
              onClick={() => void toggleTheme()}
              aria-label="Toggle theme"
              className="rounded-xl border border-slate-200 dark:border-zinc-700 p-2 text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              {effectiveTheme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView
              user={user}
              settings={settings}
              activeOwnerId={activeOwnerId}
              activeOwnerName={activeOwnerName}
              accessRole={accessRole}
              products={products}
              familyGroups={familyGroups}
              loading={productsLoading}
              onAddProduct={() => {
                setEditingProduct(null);
                setBarcodePrefill(null);
                setShowProductForm(true);
              }}
              onOpenScanner={() => setShowScanner(true)}
              onSelectProduct={(id) => setSelectedProductId(id)}
              onNavigate={(tab) => setActiveTab(tab as NavTab)}
              onRefresh={refreshAll}
            />
          )}

          {activeTab === 'inventory' && (
            <InventoryView
              products={products}
              accessRole={accessRole}
              dateFormat={settings.dateFormat}
              onAddProduct={() => {
                setEditingProduct(null);
                setBarcodePrefill(null);
                setShowProductForm(true);
              }}
              onOpenScanner={() => setShowScanner(true)}
              onSelectProduct={(id) => setSelectedProductId(id)}
              onEditProduct={(p) => {
                setEditingProduct(p);
                setBarcodePrefill(null);
                setShowProductForm(true);
              }}
              onRefresh={refreshAll}
            />
          )}

          {activeTab === 'calendar' && (
            <ExpiryCalendarView
              products={products}
              dateFormat={settings.dateFormat}
              onSelectProduct={(id) => setSelectedProductId(id)}
            />
          )}

          {activeTab === 'ai' && (
            <FreshnessAIView
              user={user}
              timezone={settings.timezone}
              familyGroups={familyGroups}
            />
          )}

          {activeTab === 'family' && (
            <FamilyConnectView
              user={user}
              groups={familyGroups}
              activeOwnerId={activeOwnerId}
              onRefreshGroups={() => void loadFamilyGroups()}
              onSwitchInventory={(ownerId) => {
                setActiveOwnerId(ownerId);
                setActiveTab('inventory');
              }}
              onOpenParentCare={(ownerId) => {
                setParentCareOwnerId(ownerId);
                setActiveTab('parentCare');
              }}
            />
          )}

          {activeTab === 'parentCare' && (
            <ParentCareView
              user={user}
              viewerTimezone={settings.timezone}
              dateFormat={settings.dateFormat}
              groups={familyGroups}
              selectedParentId={parentCareOwnerId || user.id}
              onSelectParentId={setParentCareOwnerId}
              onSelectProduct={(id) => setSelectedProductId(id)}
            />
          )}

          {activeTab === 'shopping' && (
            <ShoppingListView onInventoryChanged={refreshAll} />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsView activeOwnerId={activeOwnerId} activeOwnerName={activeOwnerName} />
          )}

          {activeTab === 'notifications' && (
            <NotificationsView
              settings={settings}
              onSettingsUpdated={setSettings}
              onUnreadCountChanged={setUnreadCount}
            />
          )}

          {activeTab === 'creator' && (
            <CreatorView
              user={user}
              timezone={settings.timezone}
              creatorStatus={creatorStatus}
              onCreatorClaimed={async () => {
                setUser((prev) => (prev ? { ...prev, isCreator: true } : prev));
                await loadCreatorStatus();
              }}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              user={user}
              settings={settings}
              onUpdated={(u, s) => {
                setUser(u);
                setSettings(s);
              }}
              onOpenOnboarding={() => setShowOnboarding(true)}
              onAccountDeleted={() => {
                setMemoryToken(null);
                setUser(null);
                setSettings(null);
              }}
            />
          )}
        </main>
      </div>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileNavOpen(false)} />
          <div className="relative z-10 w-72 max-w-[85vw] bg-white dark:bg-zinc-950 border-r border-slate-200 dark:border-zinc-800 flex flex-col h-full">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between">
              <BrandMark size="sm" />
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation"
                className="p-1 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                      active
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 font-semibold'
                        : 'text-slate-600 dark:text-zinc-400'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="font-mono text-xs tabular-nums font-semibold text-emerald-600">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-zinc-700 py-2 text-xs font-semibold"
              >
                <LogOut className="h-3.5 w-3.5" />
                {t(lang, 'signOut')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      {showScanner && (
        <BarcodeScannerModal
          onClose={() => setShowScanner(false)}
          onUseProduct={(data) => {
            setShowScanner(false);
            setEditingProduct(null);
            setBarcodePrefill(data);
            setShowProductForm(true);
          }}
        />
      )}

      {showProductForm && (
        <ProductFormModal
          ownerId={activeOwnerId}
          currency={settings.currency}
          initialProduct={editingProduct}
          barcodePrefill={barcodePrefill}
          onClose={() => {
            setShowProductForm(false);
            setEditingProduct(null);
            setBarcodePrefill(null);
          }}
          onSaved={() => {
            setShowProductForm(false);
            setEditingProduct(null);
            setBarcodePrefill(null);
            refreshAll();
          }}
        />
      )}

      {selectedProductId && (
        <ProductDetailModal
          productId={selectedProductId}
          dateFormat={settings.dateFormat}
          viewerTimezone={settings.timezone}
          onClose={() => setSelectedProductId(null)}
          onEdit={(p) => {
            setEditingProduct(p);
            setBarcodePrefill(null);
            setShowProductForm(true);
          }}
          onChanged={refreshAll}
        />
      )}

      {showOnboarding && <OnboardingModal onClose={() => setShowOnboarding(false)} />}

      <OfflineIndicator />
    </div>
  );
}
