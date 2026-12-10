export interface UserProfile {
  id: string;
  accountId: string;
  fullName: string;
  email?: string | null;
  recoveryEmail: string | null;
  avatarUrl: string | null;
  authProvider?: 'password' | 'google';
  isCreator?: boolean;
  createdAt: string;
}

export interface UserSettings {
  theme: 'light' | 'dark';
  language: string;
  currency: string;
  timezone: string;
  dateFormat: string;
  remindDays: number[];
  inAppNotifications: boolean;
  browserPushEnabled: boolean;
  emailNotificationsEnabled: boolean;
  familyAlertSharing: boolean;
  privacySharePrices: boolean;
  privacyShareNotes: boolean;
  onboardingCompleted: boolean;
}

export type ExpiryStatus =
  | 'missing'
  | 'expired'
  | 'expiring_today'
  | 'expiring_very_soon'
  | 'expiring_soon'
  | 'safe';

export interface ExpiryInfo {
  status: ExpiryStatus;
  daysRemaining: number | null;
  label: string;
}

export interface Product {
  id: string;
  userId: string;
  name: string;
  brand: string | null;
  category: string;
  quantity: number;
  unit: string;
  barcode: string | null;
  imageUrl: string | null;
  manufacturingDate: string | null;
  purchaseDate: string | null;
  expiryDate: string | null;
  purchasePrice: number | null;
  currency: string;
  storageLocation: string;
  description: string | null;
  notes: string | null;
  status: 'active' | 'consumed' | 'expired_discarded' | 'archived' | 'deleted';
  consumedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  expiry: ExpiryInfo;
  isLowStock: boolean;
}

export interface ProductHistoryEntry {
  id: string;
  action: string;
  details: string;
  created_at: string;
  actor_name: string;
}

export type FamilyRole = 'owner' | 'manager' | 'viewer';

export interface FamilyMember {
  id: string;
  userId: string;
  fullName: string;
  accountId: string;
  role: FamilyRole;
  relationshipLabel: string | null;
  isParentMonitored: boolean;
  timezone: string;
  currency: string;
  joinedAt: string;
}

export interface FamilyInvitation {
  id: string;
  inviteCode: string;
  inviteToken: string;
  defaultRole: FamilyRole;
  relationshipLabel: string | null;
  status: string;
  expiresAt: string;
  createdAt: string;
}

export interface FamilyGroup {
  id: string;
  ownerUserId: string;
  ownerName: string;
  ownerAccountId: string;
  name: string;
  groupType: 'family' | 'parent_care';
  description: string | null;
  createdAt: string;
  myRole: FamilyRole;
  myRelationship: string | null;
  members: FamilyMember[];
  invitations: FamilyInvitation[];
}

export interface ParentCareData {
  parent: {
    id: string;
    fullName: string;
    accountId: string;
    timezone: string;
    currency: string;
    familyAlertSharing: boolean;
  };
  viewerRole: FamilyRole;
  statusIndicator: 'GREEN' | 'YELLOW' | 'RED';
  statusReason: string;
  metrics: {
    totalProducts: number;
    safeCount: number;
    nearingExpiryCount: number;
    expiredCount: number;
    missingExpiryCount: number;
    lowStockCount: number;
    lastInventoryUpdate: string | null;
    weeklyUpdatesCount: number;
  };
  weeklySummaryText: string;
  recentlyAdded: Array<{
    id: string;
    name: string;
    brand: string | null;
    category: string;
    quantity: number;
    unit: string;
    expiryDate: string | null;
    storageLocation: string;
    createdAt: string;
    updatedAt: string;
    expiry: ExpiryInfo;
  }>;
  urgentItems: Array<{
    id: string;
    name: string;
    brand: string | null;
    category: string;
    quantity: number;
    unit: string;
    expiryDate: string | null;
    storageLocation: string;
    createdAt: string;
    updatedAt: string;
    expiry: ExpiryInfo;
  }>;
  recentActivities: Array<{
    id: string;
    action: string;
    summary: string;
    actorName: string;
    originTimezone: string;
    createdAt: string;
  }>;
}

export interface NotificationItem {
  id: string;
  productId: string | null;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface ShoppingItem {
  id: string;
  listId: string;
  addedByUserId: string;
  addedByName: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  priority: 'high' | 'medium' | 'low';
  estimatedPrice: number | null;
  storageLocation: string;
  isPurchased: boolean;
  convertedToProductId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ShoppingList {
  id: string;
  ownerUserId: string;
  familyGroupId: string | null;
  familyGroupName: string | null;
  name: string;
  createdAt: string;
  items: ShoppingItem[];
}

export interface LowStockSuggestion {
  productId: string;
  name: string;
  category: string;
  currentQuantity: number;
  unit: string;
  storageLocation: string;
}

export interface AnalyticsData {
  period: 'weekly' | 'monthly' | 'yearly';
  currency: string;
  pricesVisible: boolean;
  summary: {
    totalManaged: number;
    activeProducts: number;
    nearingExpiry: number;
    expiredProducts: number;
    savedFromExpiry: number;
    estimatedMoneySaved: number;
    estimatedWasteValue: number;
  };
  methodologyNote: string;
  categoryDistribution: Array<{ category: string; count: number }>;
  locationDistribution: Array<{ location: string; count: number }>;
  monthlyTrends: Array<{ month: string; added: number; saved: number; wasted: number }>;
  familyComparison: Array<{
    ownerUserId: string;
    fullName: string;
    totalActive: number;
    safeCount: number;
    urgentCount: number;
    expiredCount: number;
  }>;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

export interface ActivityEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  actorName: string;
  originTimezone: string;
  createdAt: string;
}

export interface CreatorStatus {
  isCreator: boolean;
  hasCreator: boolean;
  passcodeRequired: boolean;
}

export interface CreatorLink {
  id: string;
  code: string;
  label: string;
  usesCount: number;
  isActive: boolean;
  createdAt: string;
}

export interface CreatorLoggedInMember {
  id: string;
  accountId: string;
  fullName: string;
  isCreator: boolean;
  joinedViaLinkCode: string | null;
  sessionCount: number;
  lastSignInAt: string;
  expiresAt: string;
  createdAt: string;
}

export interface CreatorRegisteredMember {
  id: string;
  accountId: string;
  fullName: string;
  isCreator: boolean;
  joinedViaLinkCode: string | null;
  isLoggedIn: boolean;
  activeSessions: number;
  createdAt: string;
}

export interface CreatorOverview {
  totalRegisteredMembers: number;
  loggedInMembersCount: number;
  activeSessionsCount: number;
  loggedInMembers: CreatorLoggedInMember[];
  allMembers: CreatorRegisteredMember[];
  links: CreatorLink[];
}
