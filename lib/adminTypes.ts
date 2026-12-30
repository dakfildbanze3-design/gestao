export type AdminRole = 'owner' | 'admin';
export type AccountStatus = 'active' | 'suspended';
export type AccountPlan = 'free' | 'pro';
export type FeedbackStatus = 'published' | 'hidden';
export type AnnouncementSeverity = 'info' | 'warning' | 'success';

export interface AdminUserRow {
  id: string;
  email: string;
  fullName: string;
  businessName: string;
  avatarUrl?: string | null;
  phone?: string | null;
  role: AdminRole;
  status: AccountStatus;
  plan: AccountPlan;
  planExpiresAt?: string | null;
  suspendedReason?: string | null;
  suspendedAt?: string | null;
  createdAt: string;
  updatedAt?: string | null;
  metrics: {
    products: number;
    transactions: number;
    debts: number;
    aiMessages: number;
    aiReports: number;
  };
}

export interface AdminUserDetail extends AdminUserRow {
  currency: string;
  taxRate: number;
  storeName: string;
  aiUsage30d: number;
  lastActivityAt?: string | null;
}

export interface AdminFeedbackRow {
  id: string;
  userId?: string | null;
  authorName: string;
  role: string;
  comment: string;
  rating: number;
  avatarUrl?: string | null;
  status: FeedbackStatus;
  createdAt: string;
}

export interface AdminAuditLogRow {
  id: string;
  actorId?: string | null;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  targetLabel?: string | null;
  reason?: string | null;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface AdminMonthlyPoint {
  monthKey: string;
  label: string;
  users: number;
  aiEvents: number;
}

export interface AdminOverviewData {
  kpis: {
    totalUsers: number;
    activeUsers30d: number;
    activeUsers7d: number;
    suspendedUsers: number;
    proUsers: number;
    aiMessagesTotal: number;
    aiReportsTotal: number;
    avgRating: number;
    totalFeedbacks: number;
    hiddenFeedbacks: number;
  };
  series: AdminMonthlyPoint[];
  recentFeedbacks: AdminFeedbackRow[];
  recentUsers: AdminUserRow[];
  setupWarnings: string[];
}

export interface AdminAiUsageData {
  source: 'ai_usage_logs' | 'fallback_counts';
  total30d: number;
  total7d: number;
  errors30d: number;
  byScope: Array<{ scope: string; count: number }>;
  byModel: Array<{ model: string; count: number }>;
  daily: Array<{ date: string; count: number }>;
  topUsers: Array<{
    userId: string;
    name: string;
    email: string;
    businessName: string;
    count: number;
  }>;
  geminiConfigured: boolean;
  rateLimits: Array<{ scope: string; limit: string }>;
}

export interface SystemAnnouncementRow {
  id: string;
  title: string;
  message: string;
  severity: AnnouncementSeverity;
  isActive: boolean;
  expiresAt?: string | null;
  createdAt: string;
}

export interface AdminSystemData {
  services: Array<{
    name: string;
    status: 'ok' | 'warning' | 'missing';
    detail: string;
  }>;
  tables: Array<{
    name: string;
    label: string;
    rows: number | null;
    legacy?: boolean;
  }>;
  announcements: SystemAnnouncementRow[];
  migrationReady: boolean;
}
