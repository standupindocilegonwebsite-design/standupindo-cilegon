import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, BadgePercent, BarChart3, Building2, CalendarDays, Camera, Check, CheckCircle2, ChevronDown, ChevronRight, Clock3, Copy, Crown, DoorOpen, Eye, EyeOff, FileText, FolderOpen, Handshake, History, ImagePlus, Instagram, Info, KeyRound, LayoutDashboard, Link2, LogOut, MapPin, Mic, Minus, MoreHorizontal, Pencil, Plus, Power, Printer, RefreshCw, Search, Send, Settings, Share2, ShieldPlus, Shuffle, Store, Ticket as TicketIcon, Trash2, Trophy, Undo2, UserCheck, UserPlus, UserRound, Users, X, ExternalLink, Youtube } from 'lucide-react';
import type { Router } from '@/lib/router';
import type { ApplicationStatus, AttendanceStatus, CommunityApplication, EventItem, EventPartnership, EventParticipant, EventTicket, EvaluatorAssignment, Komika, MemberOpenMicHistoryStatus, MemberOpenMicHistorySubmission, OpenMic, OpenMicHost, OpenMicRegistration, Partner, SiteSettings, TicketOrder, TicketOrderStatus } from '@/lib/types';
import { supabase } from '@/lib/supabase';
import { getFunctionErrorMessage } from '@/lib/function-errors';
import { useAuth } from '@/lib/auth-context';
import { formatDate, formatPrice, getEventStatus, getOpenMicNumbers, getOpenMicStatus, normalizeWhatsappNumber, slugify, waLink } from '@/lib/format';
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon';
import { buildKomikaLifetimeActivity, buildKomikaYearActivity } from '@/lib/komika-recap';
import type { KomikaLifetimeActivity, RecapOfficialLineup, RecapSources, RecapStageExperience } from '@/lib/komika-recap';
import { generateTicketOrderWhatsAppUrl } from '@/lib/whatsapp';
import { AdminModal as Modal } from '@/components/admin/AdminModal';
import { SlidingTabIndicator } from '@/components/ui/SlidingTabIndicator';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ImageUpload } from '@/components/ui/ImageUpload';
import { ImageLightbox } from '@/components/ui/ImageLightbox';
import { LogoWithLightLeak } from '@/components/ui/LogoWithLightLeak';
import { MultiImageUpload } from '@/components/ui/MultiImageUpload';
import { SocialIconButton } from '@/components/ui/SocialIconButton';
import { NotificationInbox } from '@/components/nav/NotificationInbox';
import { StatusBanner, type StatusBannerVariant } from '@/components/ui/StatusBanner';
import { useAppDialog } from '@/components/ui/AppDialogProvider';
import { LOGO_URL } from '@/lib/types';
import { useNotifications } from '@/lib/notification-context';
import { useSiteSettings } from '@/lib/useSiteSettings';
import type { NotificationRecord } from '@/lib/notification-context';
import { MemberAccountsPage } from '@/pages/admin/MemberAccountsPage';
import { AdminAccountsPage } from '@/pages/admin/AdminAccountsPage';
import { AdminProfileSettingsPage } from '@/pages/admin/AdminProfileSettingsPage';
import { TicketAdminOrdersPage } from '@/pages/admin/TicketAdminOrdersPage';
import { TicketPaymentMethodsPage } from '@/pages/admin/TicketPaymentMethodsPage';
import { TicketQrScannerPage } from '@/pages/admin/TicketQrScannerPage';
import { TicketAudiencePage } from '@/pages/admin/TicketAudiencePage';
import { TicketMaintenancePage } from '@/pages/admin/TicketMaintenancePage';
import { TicketAdminTicketsPage } from '@/pages/admin/TicketAdminTicketsPage';
import { TicketSalesReportPage } from '@/pages/admin/TicketSalesReportPage';
import { TicketCheckInReportPage } from '@/pages/admin/TicketCheckInReportPage';
import { TicketGateSettingsPage } from '@/pages/admin/TicketGateSettingsPage';
import { TicketPricingPage } from '@/pages/admin/TicketPricingPage';
import { EventLineupManagementModal } from '@/pages/admin/EventLineupManagementModal';
import { OpenMicHostManagementModal } from '@/pages/admin/OpenMicHostManagementModal';
import { SearchableEventSelect } from '@/components/ui/SearchableEventSelect';
import { AdminFormSelect } from '@/components/ui/AdminFormSelect';
import { CommunityCombobox } from '@/components/ui/CommunityCombobox';
import { AppCredit } from '@/components/AppCredit';
import { AnimatedBottomNav } from '@/components/nav/AnimatedBottomNav';
import { WorkspacePageHeader } from '@/components/admin/WorkspacePageHeader';
import { AnnualRecapAdminPage } from '@/pages/admin/AnnualRecapAdminPage';
import { CcsScheduleAdminPage } from '@/pages/admin/CcsScheduleAdminPage';
import { HomeOpenMicRanking } from '@/components/HomeOpenMicRanking';

import { MerchAdminPage } from '@/pages/admin/MerchAdminPage';
import { EventProposalsAdminPage } from '@/pages/admin/EventProposalsAdminPage';
const TimeQueueAdminPage = lazy(() => import('@/pages/admin/TimeQueueAdminPage').then(({ TimeQueueAdminPage }) => ({ default: TimeQueueAdminPage })));

interface Props { router: Router; settings: SiteSettings; onSettingsUpdated: () => Promise<void>; }
type AdminNoticeHandler = (message: string, variant: StatusBannerVariant) => void;
const ADMIN_CARD_ACTION_CLASS = 'flex h-10 min-w-0 flex-1 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:border-blue-700 hover:bg-blue-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2';
const ADMIN_CARD_DELETE_ACTION_CLASS = 'flex h-10 min-w-0 flex-1 items-center justify-center rounded-lg border border-slate-200 bg-white text-red-700 shadow-sm transition hover:border-red-700 hover:bg-red-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2';
const ADMIN_COMPACT_CARD_ACTION_CLASS = 'flex h-8 min-w-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:border-blue-700 hover:bg-blue-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2';
const ADMIN_COMPACT_CARD_CONTACT_ACTION_CLASS = 'flex h-8 min-w-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-emerald-700 transition hover:border-emerald-700 hover:bg-emerald-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2';
const ADMIN_COMPACT_CARD_DELETE_ACTION_CLASS = 'flex h-8 min-w-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-red-700 transition hover:border-red-700 hover:bg-red-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2';

type DashboardMode = 'admin' | 'event_admin' | 'admin_ticket' | 'open_mic_admin' | 'admin_qr';
type AdminDashboardOption = { id: DashboardMode; label: string; description: string; icon: typeof BarChart3 };
type Section = 'dashboard' | 'dashboard-switcher' | 'account-management' | 'open-mic' | 'registrants' | 'open-mic-list' | 'open-mic-performers' | 'open-mic-history' | 'event-participants' | 'events' | 'applications' | 'komika' | 'partners' | 'member-accounts' | 'admin-accounts' | 'evaluator' | 'annual-recap' | 'home-ranking' | 'settings' | 'profile-settings' | 'ticket-orders' | 'tickets' | 'scan' | 'payment-info' | 'ticket-report' | 'ticket-gates' | 'ticket-fees' | 'ticket-vouchers' | 'check-in-report' | 'maintenance' | 'ccs-schedule' | 'merch' | 'proposals' | 'time-queue' | 'more';
type RecapOfficialLineupQuery = Omit<RecapOfficialLineup, 'event'> & { event: RecapOfficialLineup['event'] | NonNullable<RecapOfficialLineup['event']>[] };
const ADMIN_DASHBOARD_CONTEXT_KEY = 'standupindo-admin-dashboard-context';
const ADMIN_DASHBOARDS: AdminDashboardOption[] = [
  { id: 'admin', label: 'Admin Penuh', description: 'Akses seluruh modul dan pengaturan administrasi.', icon: Crown },
  { id: 'event_admin', label: 'Admin Event', description: 'Kelola event, peserta, partner, dan operasional event.', icon: CalendarDays },
  { id: 'admin_ticket', label: 'Admin Tiket', description: 'Kelola order, tiket, pembayaran, biaya, dan gate.', icon: TicketIcon },
  { id: 'open_mic_admin', label: 'Admin Open Mic', description: 'Kelola Open Mic, pendaftar, performer, dan evaluator.', icon: Mic },
  { id: 'admin_qr', label: 'Admin QR Scanner', description: 'Pindai tiket dan lihat laporan check-in.', icon: Camera },
];

function dashboardContextStorageKey(userId: string | undefined) {
  return `${ADMIN_DASHBOARD_CONTEXT_KEY}:${userId ?? 'unknown'}`;
}

function isDashboardMode(value: string | null): value is DashboardMode {
  return ADMIN_DASHBOARDS.some((dashboard) => dashboard.id === value);
}

function readDashboardContext(userId: string | undefined): DashboardMode {
  try {
    const storedMode = window.sessionStorage.getItem(dashboardContextStorageKey(userId));
    if (isDashboardMode(storedMode)) return storedMode;
  } catch (error) {
    console.warn('Konteks dashboard admin tidak dapat dibaca dari sesi browser.', error);
  }
  return 'admin';
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return 'Kesalahan tidak diketahui.';
}

function getMediaStoragePath(posterUrl: string, folder: 'events' | 'open-mic'): string | null {
  try {
    const publicUrl = new URL(supabase.storage.from('standupindo-media').getPublicUrl(`${folder}/`).data.publicUrl);
    const candidateUrl = new URL(posterUrl);
    if (candidateUrl.origin !== publicUrl.origin || !candidateUrl.pathname.startsWith(publicUrl.pathname)) return null;

    const relativePath = decodeURIComponent(candidateUrl.pathname.slice(publicUrl.pathname.length));
    if (!relativePath || relativePath.split('/').some((segment) => !segment || segment === '.' || segment === '..')) return null;
    return `${folder}/${relativePath}`;
  } catch {
    return null;
  }
}

async function removePosterFromStorage(posterUrl: string, folder: 'events' | 'open-mic'): Promise<string | null> {
  const path = getMediaStoragePath(posterUrl, folder);
  if (!path) return null;
  try {
    const { error } = await supabase.storage.from('standupindo-media').remove([path]);
    if (!error) return null;
    console.error(`Gagal membersihkan file poster ${folder === 'events' ? 'Event' : 'Open Mic'} dari Storage.`, { path, error });
    return getErrorMessage(error);
  } catch (error) {
    console.error(`Gagal membersihkan file poster ${folder === 'events' ? 'Event' : 'Open Mic'} dari Storage.`, { path, error });
    return getErrorMessage(error);
  }
}

async function removePosterIfUnused(posterUrl: string, folder: 'events' | 'open-mic', currentId: string): Promise<string | null> {
  if (!getMediaStoragePath(posterUrl, folder)) return null;
  try {
    const { data, error } = await supabase
      .from(folder === 'events' ? 'events' : 'open_mics')
      .select('id')
      .eq('poster', posterUrl)
      .neq('id', currentId)
      .limit(1);
    if (error) {
      console.error(`Tidak dapat memeriksa apakah poster lama ${folder === 'events' ? 'Event' : 'Open Mic'} masih digunakan.`, { posterUrl, error });
      return getErrorMessage(error);
    }
    if (data?.length) {
      console.info(`Poster lama tidak dihapus karena masih digunakan ${folder === 'events' ? 'Event' : 'Open Mic'} lain.`, posterUrl);
      return null;
    }
    return removePosterFromStorage(posterUrl, folder);
  } catch (error) {
    console.error(`Tidak dapat memeriksa apakah poster lama ${folder === 'events' ? 'Event' : 'Open Mic'} masih digunakan.`, { posterUrl, error });
    return getErrorMessage(error);
  }
}

const NAV: { key: Section; label: string; icon: typeof BarChart3 }[] = [
  { key: 'dashboard', label: 'Dashboard', icon: BarChart3 },
  { key: 'open-mic', label: 'Open Mic', icon: Mic },
  { key: 'open-mic-history', label: 'Riwayat Member', icon: History },
  { key: 'events', label: 'Events', icon: CalendarDays },
  { key: 'applications', label: 'Gabung Komunitas', icon: UserPlus },
  { key: 'komika', label: 'Komika', icon: Users },
  { key: 'member-accounts', label: 'Akun Member', icon: UserPlus },
  { key: 'admin-accounts', label: 'Akun Admin', icon: ShieldPlus },
  { key: 'partners', label: 'Partners', icon: Users },
  { key: 'evaluator', label: 'Evaluator', icon: Users },
  { key: 'annual-recap', label: 'Annual Recap', icon: BarChart3 },
  { key: 'ticket-orders', label: 'Data Penonton', icon: TicketIcon },
  { key: 'ticket-gates', label: 'Pengaturan Gate', icon: DoorOpen },
  { key: 'settings', label: 'Settings', icon: Settings },
];

const BOTTOM_NAV: { key: Section; label: string; icon: typeof BarChart3 }[] = [
  { key: 'dashboard', label: 'Ringkasan', icon: BarChart3 },
  { key: 'komika', label: 'Komika', icon: Users },
  { key: 'account-management', label: 'Manajemen Akun', icon: ShieldPlus },
  { key: 'partners', label: 'Partner', icon: Users },
  { key: 'more', label: 'More', icon: MoreHorizontal },
];

const SUPERADMIN_NAV: { key: Section; label: string; icon: typeof BarChart3 }[] = [...BOTTOM_NAV];

const COMPACT_BOTTOM_NAV_LABELS: Partial<Record<Section, string>> = {
  'account-management': 'Akun',
  'open-mic-list': 'Daftar',
  'open-mic-performers': 'Perform.',
};

function getSection(path: string): Section {
  const parts = path.split('/').filter(Boolean);
  if (parts[1] === 'pendaftar' && parts[2]) return 'registrants';
  if (parts[1] === 'open-mic-list') return 'open-mic-list';
  if (parts[1] === 'open-mic-performers') return 'open-mic-performers';
  if (parts[1] === 'open-mic-history') return 'open-mic-history';
  if (parts[1] === 'event-pendaftar' && parts[2]) return 'event-participants';
  if (parts[1] === 'data-penonton' || parts[1] === 'ticket-orders') return 'ticket-orders';
  if (parts[1] === 'tickets') return 'tickets';
  if (parts[1] === 'scan') return 'scan';
  if (parts[1] === 'payment-info') return 'payment-info';
  if (parts[1] === 'ticket-report') return 'ticket-report';
  if (parts[1] === 'ticket-gates') return 'ticket-gates';
  if (parts[1] === 'ticket-fees') return 'ticket-fees';
  if (parts[1] === 'ticket-vouchers') return 'ticket-vouchers';
  if (parts[1] === 'check-in-report') return 'check-in-report';
  if (parts[1] === 'maintenance') return 'maintenance';
  if (parts[1] === 'annual-recap') return 'annual-recap';
  if (parts[1] === 'ccs-schedule') return 'ccs-schedule';
  if (parts[1] === 'merch') return 'merch';
  if (parts[1] === 'profile-settings') return 'profile-settings';
  if (parts[1] === 'applications') return 'applications';
  if (parts[1] === 'proposals') return 'proposals';
  if (parts[1] === 'time-queue') return 'time-queue';
  if (parts[1] === 'account-management') return 'account-management';
  const part = parts[1] as Section | undefined;
  if (part === 'more') return 'more';
  if (part === 'dashboard-switcher') return 'dashboard-switcher';
  if (part === 'home-ranking') return 'home-ranking';
  if (NAV.some((n) => n.key === part)) return part as Section;
  return 'dashboard';
}

function canAccessSection(section: Section, isAdmin: boolean, isOpenMicAdmin: boolean, isEventAdmin: boolean, isTicketAdmin: boolean, isQrScanner: boolean): boolean {
  if (isAdmin) return true;
  if (section === 'ticket-fees' || section === 'ticket-vouchers') return isTicketAdmin;
  if (section === 'time-queue') return true;
  if (section === 'proposals') return isEventAdmin;
  if (section === 'ccs-schedule') return isOpenMicAdmin;
  if (section === 'annual-recap') return isAdmin;
  if (isTicketAdmin) return section === 'dashboard' || section === 'ticket-orders' || section === 'tickets' || section === 'events' || section === 'payment-info' || section === 'ticket-report' || section === 'ticket-gates' || (isQrScanner && section === 'check-in-report') || section === 'profile-settings' || section === 'more';
  if (isQrScanner) return section === 'dashboard' || section === 'scan' || section === 'events' || section === 'check-in-report' || section === 'profile-settings' || section === 'more';
  if (section === 'maintenance') return isAdmin || isEventAdmin;
  if (isOpenMicAdmin) return section === 'dashboard' || section === 'open-mic' || section === 'registrants' || section === 'open-mic-list' || section === 'open-mic-performers' || section === 'open-mic-history' || section === 'member-accounts' || section === 'evaluator' || section === 'profile-settings' || section === 'more';
  if (isEventAdmin) return section === 'dashboard' || section === 'events' || section === 'event-participants' || section === 'ticket-orders' || section === 'partners' || section === 'admin-accounts' || section === 'profile-settings' || section === 'more';
  return false;
}

async function loadAllTicketOrders() {
  const orders: TicketOrder[] = [];
  const pageSize = 500;

  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase.from('ticket_orders').select('*')
      .neq('status', 'Draft Pembayaran')
      .order('created_at', { ascending: false }).order('id', { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) return { data: null, error };

    const page = (data as TicketOrder[] | null) ?? [];
    orders.push(...page);
    if (page.length < pageSize) break;
  }

  return { data: orders, error: null };
}

async function loadAllAdminRows<T>(fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const rows: T[] = [];
  const pageSize = 500;

  for (let from = 0; ; from += pageSize) {
    const { data, error } = await fetchPage(from, from + pageSize - 1);
    if (error) return { data: null, error };
    const page = data ?? [];
    rows.push(...page);
    if (page.length < pageSize) break;
  }

  return { data: rows, error: null };
}

function getWorkspaceNav(isAdmin: boolean, isOpenMicAdmin: boolean, isEventAdmin: boolean, isTicketAdmin: boolean, isQrScanner: boolean) {
  if (isAdmin) return SUPERADMIN_NAV;
  if (isTicketAdmin) return [
    { key: 'dashboard' as Section, label: 'Ringkasan', icon: BarChart3 },
    { key: 'ticket-orders' as Section, label: 'Order', icon: TicketIcon },
    { key: 'tickets' as Section, label: 'Tiket', icon: TicketIcon },
    { key: 'events' as Section, label: 'Event', icon: CalendarDays },
    { key: 'ticket-gates' as Section, label: 'Gate', icon: DoorOpen },
    { key: 'more' as Section, label: 'Lainnya', icon: MoreHorizontal },
  ];
  if (isQrScanner) return [
    { key: 'scan' as Section, label: 'Scan', icon: Camera },
    { key: 'events' as Section, label: 'Event', icon: CalendarDays },
    { key: 'dashboard' as Section, label: 'Ringkasan', icon: BarChart3 },
    { key: 'more' as Section, label: 'Lainnya', icon: MoreHorizontal },
  ];
  if (isOpenMicAdmin) return NAV.filter((item) => ['dashboard', 'open-mic'].includes(item.key)).concat([
    { key: 'open-mic-list' as Section, label: 'Pendaftar', icon: UserPlus },
    { key: 'open-mic-performers' as Section, label: 'Performer', icon: UserCheck },
    { key: 'open-mic-history' as Section, label: 'Riwayat Member', icon: History },
    { key: 'more' as Section, label: 'Lainnya', icon: MoreHorizontal },
  ]);
  if (isEventAdmin) return NAV.filter((item) => ['dashboard', 'events', 'ticket-orders', 'partners'].includes(item.key)).map((item) => item.key === 'ticket-orders' ? { ...item, label: 'Penonton' } : item).concat([
    { key: 'more' as Section, label: 'Lainnya', icon: MoreHorizontal },
  ]);
  return NAV.filter((item) => isAdmin || canAccessSection(item.key, isAdmin, isOpenMicAdmin, isEventAdmin, isTicketAdmin, isQrScanner));
}

function getWorkspaceBottomNav(isAdmin: boolean, isOpenMicAdmin: boolean, isEventAdmin: boolean, isTicketAdmin: boolean, isQrScanner: boolean) {
  if (isAdmin) return BOTTOM_NAV;
  if (isTicketAdmin) return [
    { key: 'dashboard' as Section, label: 'Ringkasan', icon: BarChart3 },
    { key: 'ticket-orders' as Section, label: 'Order', icon: TicketIcon },
    { key: 'tickets' as Section, label: 'Tiket', icon: TicketIcon },
    { key: 'events' as Section, label: 'Event', icon: CalendarDays },
    { key: 'ticket-gates' as Section, label: 'Gate', icon: DoorOpen },
    { key: 'more' as Section, label: 'Lainnya', icon: MoreHorizontal },
  ];
  if (isQrScanner) return [
    { key: 'events' as Section, label: 'Event', icon: CalendarDays },
    { key: 'scan' as Section, label: 'Scan', icon: Camera },
    { key: 'dashboard' as Section, label: 'Ringkasan', icon: BarChart3 },
    { key: 'more' as Section, label: 'Lainnya', icon: MoreHorizontal },
  ];
  if (isOpenMicAdmin) return [
    { key: 'dashboard' as Section, label: 'Ringkasan', icon: BarChart3 },
    { key: 'open-mic' as Section, label: 'Open Mic', icon: Mic },
    { key: 'open-mic-list' as Section, label: 'Pendaftar', icon: UserPlus },
    { key: 'open-mic-performers' as Section, label: 'Performer', icon: UserCheck },
    { key: 'open-mic-history' as Section, label: 'Riwayat', icon: History },
    { key: 'more' as Section, label: 'Lainnya', icon: MoreHorizontal },
  ];
  if (isEventAdmin) return [
    { key: 'dashboard' as Section, label: 'Ringkasan', icon: BarChart3 },
    { key: 'events' as Section, label: 'Event', icon: CalendarDays },
    { key: 'ticket-orders' as Section, label: 'Penonton', icon: TicketIcon },
    { key: 'partners' as Section, label: 'Partner', icon: Users },
    { key: 'more' as Section, label: 'Lainnya', icon: MoreHorizontal },
  ];
  return [];
}

function isMoreNavigationActive(section: Section, isAdmin: boolean, isOpenMicAdmin: boolean, isEventAdmin: boolean, isTicketAdmin: boolean, isQrScanner: boolean) {
  return section === 'more' || section === 'dashboard-switcher'
    || (isAdmin && ['settings', 'annual-recap', 'applications', 'profile-settings', 'ccs-schedule', 'merch', 'proposals', 'time-queue', 'ticket-orders', 'tickets', 'scan', 'check-in-report', 'payment-info', 'ticket-report', 'ticket-fees', 'ticket-vouchers', 'ticket-gates', 'maintenance', 'home-ranking', 'open-mic', 'open-mic-list', 'open-mic-performers', 'open-mic-history', 'evaluator', 'events'].includes(section))
    || (isOpenMicAdmin && ['ccs-schedule', 'member-accounts', 'evaluator'].includes(section))
    || (isEventAdmin && ['admin-accounts', 'proposals'].includes(section))
    || section === 'profile-settings'
    || (isTicketAdmin && ['payment-info', 'ticket-report', 'ticket-fees', 'ticket-vouchers'].includes(section))
    || (isQrScanner && (section === 'check-in-report' || section === 'tickets'));
}

function StatCard({ label, value, icon: Icon, tone, onClick, loading }: { label: string; value: number; icon: typeof BarChart3; tone: string; onClick?: () => void; loading?: boolean }) {
  return (
    <button onClick={onClick} className="flex flex-col items-start rounded-2xl border border-slate-200/80 bg-white p-3.5 text-left shadow-sm transition hover:border-blue-200 hover:shadow-md active:scale-[0.98] sm:p-4">
      <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tone}`}><Icon className="h-4.5 w-4.5" /></span>
      <p className="mt-2.5 text-xs font-medium leading-tight text-slate-500 sm:text-[13px]">{label}</p>
      {loading ? <div className="mt-1 h-7 w-10 skeleton" /> : <p className="mt-0.5 text-2xl font-extrabold leading-none text-slate-900 sm:text-[26px]">{value}</p>}
    </button>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <div className="h-7 w-40 skeleton" />
        <div className="h-4 w-56 skeleton" />
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">{[1,2,3,4].map((n) => <div key={n} className="h-[110px] skeleton rounded-2xl" />)}</div>
      <div className="space-y-2.5">{[1,2].map((n) => <div key={n} className="h-14 skeleton rounded-2xl" />)}</div>
      <div className="grid gap-3 xl:grid-cols-2">
        <div className="space-y-2">{[1,2,3].map((n) => <div key={n} className="h-14 skeleton rounded-xl" />)}</div>
        <div className="space-y-2">{[1,2,3].map((n) => <div key={n} className="h-14 skeleton rounded-xl" />)}</div>
      </div>
    </div>
  );
}

function AdminEmptyState({ title }: { title: string }) {
  return <div className="rounded-2xl bg-white p-10 text-center text-sm text-slate-400 ring-1 ring-slate-200/70">{title}</div>;
}

function ticketOrderStatusTone(status: TicketOrderStatus) {
  if (status === 'Lunas' || status === 'Terverifikasi') return 'bg-emerald-50 text-emerald-700';
  if (status === 'Selesai') return 'bg-slate-100 text-slate-700';
  return 'bg-blue-50 text-blue-700';
}

function ScopedEventList({ events, loading, onManageTickets }: { events: EventItem[]; loading: boolean; onManageTickets?: (event: EventItem) => void }) {
  const { settings } = useSiteSettings();
  const [eventFilter, setEventFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'upcoming' | 'completed' | 'cancelled'>('upcoming');
  const statusTabsRef = useRef<HTMLDivElement>(null);
  const [selectedEvent, setSelectedEvent] = useState<EventItem | null>(null);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [rulesExpanded, setRulesExpanded] = useState(false);
  const eventOptions = useMemo(() => events.map((event) => ({
    id: event.id,
    title: event.title,
    subtitle: `${event.venue}${event.location ? ` · ${event.location}` : ''}`,
    poster: event.poster,
  })), [events]);
  const filteredEvents = useMemo(() => events.filter((event) => {
    if (eventFilter !== 'all') return event.id === eventFilter;
    const status = getEventStatus(event.status, event.date);
    return status === statusFilter;
  }).sort((first, second) => statusFilter === 'completed'
    ? second.date.localeCompare(first.date)
    : first.date.localeCompare(second.date)), [eventFilter, events, statusFilter]);
  const filters: Array<{ value: typeof statusFilter; label: string }> = [
    { value: 'upcoming', label: 'Mendatang' },
    { value: 'completed', label: 'Selesai' },
    { value: 'cancelled', label: 'Dibatalkan' },
  ];

  if (selectedEvent) {
    const eventStatus = getEventStatus(selectedEvent.status, selectedEvent.date);
    return (
      <div className="space-y-4">
        <button type="button" onClick={() => setSelectedEvent(null)} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-sm font-bold text-blue-700 shadow-sm transition hover:border-blue-700 hover:bg-blue-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2">
          <ArrowLeft className="h-4 w-4" /> Daftar Event
        </button>
        <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="relative aspect-[16/9] max-h-[360px] overflow-hidden bg-slate-100">
            <img src={selectedEvent.poster || settings.logo_url || LOGO_URL} alt={`Poster ${selectedEvent.title}`} className={`h-full w-full ${selectedEvent.poster ? 'object-cover' : 'object-contain p-8'}`} />
            <span className="absolute left-3 top-3"><StatusBadge status={eventStatus} /></span>
          </div>
          <div className="space-y-5 p-4 sm:p-6">
            <header className="border-b border-slate-200 pb-4">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-blue-700">Detail Ticketing Event</p>
              <h1 className="mt-1 text-xl font-black leading-tight text-slate-950 sm:text-2xl">{selectedEvent.title}</h1>
              <div className="mt-3 grid gap-2 text-sm text-slate-700 sm:grid-cols-2">
                <p className="flex items-start gap-2"><CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" /><span>{formatDate(selectedEvent.date)}</span></p>
                {selectedEvent.time && <p className="flex items-start gap-2"><Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" /><span>{selectedEvent.time}</span></p>}
                <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" /><span>{selectedEvent.venue}{selectedEvent.location ? ` · ${selectedEvent.location}` : ''}</span></p>
              </div>
            </header>
            {selectedEvent.description && <section className="overflow-hidden rounded-xl border border-slate-200">
              <button type="button" aria-expanded={descriptionExpanded} onClick={() => setDescriptionExpanded((expanded) => !expanded)} className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-slate-50">
                <span><span className="block text-sm font-extrabold text-slate-900">Tentang Event</span><span className="mt-0.5 block text-xs text-slate-500">{descriptionExpanded ? 'Sembunyikan deskripsi' : 'Ketuk untuk membaca deskripsi'}</span></span>
                <ChevronDown className={`h-5 w-5 shrink-0 text-slate-600 transition-transform ${descriptionExpanded ? 'rotate-180' : ''}`} />
              </button>
              {descriptionExpanded && <p className="whitespace-pre-line border-t border-slate-200 px-4 py-3 text-sm leading-6 text-slate-700">{selectedEvent.description}</p>}
            </section>}
            {selectedEvent.event_rules && <section className="overflow-hidden rounded-xl border border-slate-200">
              <button type="button" aria-expanded={rulesExpanded} onClick={() => setRulesExpanded((expanded) => !expanded)} className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-slate-50">
                <span><span className="block text-sm font-extrabold text-slate-900">Informasi & Ketentuan</span><span className="mt-0.5 block text-xs text-slate-500">{rulesExpanded ? 'Sembunyikan ketentuan' : 'Ketuk untuk membaca ketentuan'}</span></span>
                <ChevronDown className={`h-5 w-5 shrink-0 text-slate-600 transition-transform ${rulesExpanded ? 'rotate-180' : ''}`} />
              </button>
              {rulesExpanded && <p className="whitespace-pre-line border-t border-slate-200 px-4 py-3 text-sm leading-6 text-slate-700">{selectedEvent.event_rules}</p>}
            </section>}
            {selectedEvent.maps_url && <a href={selectedEvent.maps_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-800 transition hover:border-blue-700 hover:text-blue-700"><MapPin className="h-4 w-4" /> Buka lokasi Event</a>}
            {onManageTickets && eventStatus !== 'completed' && <div className="border-t border-slate-200 pt-4"><button type="button" onClick={() => onManageTickets(selectedEvent)} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-sm font-bold text-white transition hover:bg-blue-800"><TicketIcon className="h-4 w-4" /> Kelola Tiket</button></div>}
          </div>
        </article>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <WorkspacePageHeader title="Event" subtitle="Event yang berada dalam scope akun ini." eyebrow="Ticketing" />
      {!loading && events.length > 0 && <>
        <SearchableEventSelect options={eventOptions} value={eventFilter} onChange={setEventFilter} allLabel="Cari nama Event atau lokasi..." ariaLabel="Cari Event berdasarkan nama atau lokasi" />
        <div ref={statusTabsRef} data-sliding-indicator-theme="blue-700" role="tablist" aria-label="Filter status Event" className="relative isolate grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
          {eventFilter === 'all' && <SlidingTabIndicator trackRef={statusTabsRef} activeId={statusFilter} className="rounded-lg bg-blue-700 shadow-sm" />}
          {filters.map((filter) => {
            const count = events.filter((event) => getEventStatus(event.status, event.date) === filter.value).length;
            const active = statusFilter === filter.value && eventFilter === 'all';
            return <button key={filter.value} type="button" role="tab" aria-selected={active} data-sliding-tab={filter.value} onClick={() => { setStatusFilter(filter.value); setEventFilter('all'); }} className={`relative z-10 min-w-0 rounded-lg px-2 py-2 text-[11px] font-bold uppercase transition sm:px-3 sm:text-xs ${active ? 'bg-transparent text-white shadow-none' : 'bg-white/70 text-slate-700 hover:bg-white'}`}>{filter.label} <span className={active ? 'ml-1 text-blue-100' : 'ml-1 text-slate-500'}>{count}</span></button>;
          })}
        </div>
      </>}
      {loading ? <div className="space-y-3"><div className="h-24 skeleton rounded-2xl" /><div className="h-24 skeleton rounded-2xl" /></div>
        : events.length === 0 ? <AdminEmptyState title="Belum ada Event dalam scope akun ini." />
          : filteredEvents.length === 0 ? <AdminEmptyState title="Event tidak ditemukan untuk filter ini." />
            : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{filteredEvents.map((event) => {
              const eventStatus = getEventStatus(event.status, event.date);
              return <button key={event.id} type="button" onClick={() => setSelectedEvent(event)} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700">
                <div className="relative aspect-[16/8] overflow-hidden bg-slate-100">
                  <img src={event.poster || settings.logo_url || LOGO_URL} alt={`Poster ${event.title}`} className={`h-full w-full transition duration-300 group-hover:scale-[1.02] ${event.poster ? 'object-cover' : 'object-contain p-8'}`} loading="lazy" />
                  <span className="absolute left-3 top-3"><StatusBadge status={eventStatus} /></span>
                </div>
                <div className="space-y-2 p-4">
                  <div className="min-w-0">
                    <h2 className="line-clamp-2 min-h-10 font-extrabold text-slate-950">{event.title}</h2>
                    <p className="mt-1 text-xs font-medium text-slate-600">{formatDate(event.date)} <span className="mx-1 text-slate-400">·</span> {event.venue}</p>
                  </div>
                </div>
                <div className="px-4 pb-4">
                  <span className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-3 py-2 text-xs font-bold text-white shadow-sm transition group-hover:bg-blue-800">
                    <Eye className="h-4 w-4" /> Lihat Detail
                  </span>
                </div>
              </button>;
            })}</div>}
    </div>
  );
}

function TicketAdminDashboard({ orders, events, loading, ordersUnavailable, eventFilter, setEventFilter, ticketSummary, ticketSummaryLoading, ticketSummaryError, onNavigate }: {
  orders: TicketOrder[];
  events: EventItem[];
  loading: boolean;
  ordersUnavailable: boolean;
  eventFilter: string;
  setEventFilter: (eventId: string) => void;
  ticketSummary: TicketAdminScannerSummary | null;
  ticketSummaryLoading: boolean;
  ticketSummaryError: string;
  onNavigate: (section: Section) => void;
}) {
  const selectableEvents = useMemo(() => [...events]
    .sort((first, second) => second.date.localeCompare(first.date) || second.id.localeCompare(first.id))
    .map((event) => ({
      id: event.id,
      title: event.title,
      subtitle: `${formatDate(event.date)} · ${event.venue}`,
      poster: event.poster,
      statusLabel: getEventStatus(event.status, event.date) === 'completed' ? 'SELESAI' : undefined,
    })), [events]);
  const effectiveEventFilter = eventFilter === 'all' || selectableEvents.some((event) => event.id === eventFilter)
    ? eventFilter
    : 'all';
  const visibleOrders = useMemo(() => orders.filter((order) => (
    order.status !== 'Draft Pembayaran'
    && (effectiveEventFilter === 'all' || order.event_id === effectiveEventFilter)
  )), [effectiveEventFilter, orders]);
  const totalOrders = visibleOrders.length;
  const waitingPayment = visibleOrders.filter((order) => order.status === 'Menunggu Pembayaran').length;
  const waitingVerification = visibleOrders.filter((order) => order.status === 'Menunggu Verifikasi' || order.status === 'Sudah Bayar').length;
  const paidOrders = visibleOrders.filter((order) => (
    ['Lunas', 'Terverifikasi', 'Selesai'].includes(order.status)
    && order.order_type !== 'free_pass'
    && ((order.sale_channel !== 'ots' && order.sale_channel !== 'community') || order.ots_payment_status === 'confirmed')
  ));
  const selectedEventSummary = ticketSummary?.events.find((event) => event.id === effectiveEventFilter);
  const selectedEventStats = effectiveEventFilter === 'all'
    ? ticketSummary
      ? { total: ticketSummary.total_tickets, checkedIn: ticketSummary.checked_in }
      : null
    : selectedEventSummary
      ? { total: selectedEventSummary.total, checkedIn: selectedEventSummary.checked_in }
      : null;
  const notCheckedInValue = selectedEventStats
    ? Math.max(0, selectedEventStats.total - selectedEventStats.checkedIn)
    : null;
  const attendancePercent = selectedEventStats && selectedEventStats.total > 0
    ? Math.min(100, (selectedEventStats.checkedIn / selectedEventStats.total) * 100)
    : 0;

  useEffect(() => {
    if (!loading && eventFilter !== 'all' && !selectableEvents.some((event) => event.id === eventFilter)) {
      setEventFilter('all');
    }
  }, [eventFilter, loading, selectableEvents, setEventFilter]);

  const orderMetricLoading = loading && !ordersUnavailable;
  const scannerMetricLoading = ticketSummaryLoading;
  const orderMetricError = ordersUnavailable;
  const scannerMetricError = Boolean(ticketSummaryError) || (!ticketSummaryLoading && !selectedEventStats);
  const issuedTicketsValue = scannerMetricError ? null : selectedEventStats?.total ?? null;
  const checkedInValue = scannerMetricError ? null : selectedEventStats?.checkedIn ?? null;

  return (
    <div className="space-y-6">
      <WorkspacePageHeader title="Ringkasan Ticketing" subtitle="Pantau transaksi, distribusi tiket, dan kehadiran sesuai Event." eyebrow="Admin Tiket" />
      <section className="space-y-2" aria-label="Filter Event">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Cakupan Event</p>
        <SearchableEventSelect
          options={selectableEvents}
          value={effectiveEventFilter}
          onChange={setEventFilter}
          allLabel="Semua Event"
          ariaLabel="Pilih cakupan Event"
          emptyLabel="Pilih Event"
          searchPlaceholder="Cari Event..."
        />
        {!selectableEvents.length && !loading && <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">Belum ada Event dalam scope akun.</p>}
      </section>

      <section className="space-y-3" aria-labelledby="ticket-transaction-heading">
        <h2 id="ticket-transaction-heading" className="text-sm font-extrabold text-slate-900">Monitoring Transaksi</h2>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <TicketDashboardStatCard label="Total Order" value={orderMetricError ? null : totalOrders} icon={TicketIcon} tone="bg-blue-50 text-blue-700" loading={orderMetricLoading} onClick={() => onNavigate('ticket-orders')} />
          <TicketDashboardStatCard label="Order Lunas" value={orderMetricError ? null : paidOrders.length} icon={Check} tone="bg-emerald-50 text-emerald-700" loading={orderMetricLoading} onClick={() => onNavigate('ticket-orders')} />
          <TicketDashboardStatCard label="Menunggu Pembayaran" value={orderMetricError ? null : waitingPayment} icon={Clock3} tone="bg-amber-50 text-amber-700" loading={orderMetricLoading} onClick={() => onNavigate('ticket-orders')} />
          <TicketDashboardStatCard label="Menunggu Verifikasi" value={orderMetricError ? null : waitingVerification} icon={Eye} tone="bg-orange-50 text-orange-700" loading={orderMetricLoading} onClick={() => onNavigate('ticket-orders')} />
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="ticket-distribution-heading">
        <h2 id="ticket-distribution-heading" className="text-sm font-extrabold text-slate-900">Distribusi Tiket</h2>
        <div className="grid grid-cols-2 gap-3">
          <TicketDashboardStatCard label="Tiket Diterbitkan" value={issuedTicketsValue} icon={TicketIcon} tone="bg-blue-50 text-blue-700" loading={scannerMetricLoading} onClick={() => onNavigate('tickets')} />
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="ticket-attendance-heading">
        <h2 id="ticket-attendance-heading" className="text-sm font-extrabold text-slate-900">Kehadiran Penonton</h2>
        <div className="grid grid-cols-2 gap-3">
          <TicketDashboardStatCard label="Sudah Check-in" value={checkedInValue} icon={UserCheck} tone="bg-emerald-50 text-emerald-700" loading={scannerMetricLoading} onClick={() => onNavigate('tickets')} />
          <TicketDashboardStatCard label="Belum Check-in" value={scannerMetricError ? null : notCheckedInValue} icon={Clock3} tone="bg-sky-50 text-sky-700" loading={scannerMetricLoading} onClick={() => onNavigate('tickets')} />
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" aria-labelledby="ticket-checkin-progress-heading">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 id="ticket-checkin-progress-heading" className="text-sm font-extrabold text-slate-900">Progress Kehadiran</h2>
            <p className="mt-1 text-xs text-slate-500">
              {scannerMetricLoading
                ? 'Memuat ringkasan kehadiran.'
                : scannerMetricError
                  ? 'Persentase kehadiran tidak tersedia.'
                  : `${attendancePercent.toLocaleString('id-ID', { maximumFractionDigits: 2 })}% tiket terhitung sudah check-in.`}
            </p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${scannerMetricError ? 'bg-slate-100 text-slate-600' : 'bg-emerald-50 text-emerald-700'}`}>
            {scannerMetricLoading ? 'Memuat' : scannerMetricError ? 'Tidak tersedia' : `${attendancePercent.toLocaleString('id-ID', { maximumFractionDigits: 2 })}%`}
          </span>
        </div>
        <div
          className="h-3 overflow-hidden rounded-full bg-slate-100"
          role="img"
          aria-label={scannerMetricError ? 'Progress check-in tidak tersedia' : `Progress check-in ${attendancePercent.toLocaleString('id-ID', { maximumFractionDigits: 2 })}%`}
        >
          <div
            className={`h-full rounded-full transition-[width] ${scannerMetricError ? 'bg-slate-200' : 'bg-emerald-500'}`}
            style={{ width: scannerMetricError ? '0%' : `${attendancePercent}%` }}
          />
        </div>
        <p className="text-xs leading-relaxed text-slate-600">
          Sudah check-in: {scannerMetricLoading ? 'Memuat…' : checkedInValue ?? 'Tidak tersedia'}
          {' · '}Belum check-in: {scannerMetricLoading ? 'Memuat…' : scannerMetricError ? 'Tidak tersedia' : notCheckedInValue}
        </p>
      </section>

      {(ticketSummaryError || ordersUnavailable) && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-800">
        {ordersUnavailable && 'Data order gagal dimuat lengkap. Statistik transaksi tidak ditampilkan. '}
        {ticketSummaryError && `Statistik tiket gagal dimuat: ${ticketSummaryError}`}
      </p>}
      <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600">
        Cakupan statistik: {effectiveEventFilter === 'all' ? `semua ${events.length} Event dalam scope akun` : selectableEvents.find((event) => event.id === effectiveEventFilter)?.title ?? 'Event terpilih'}.
        {' '}Tiket dan kehadiran mengikuti agregat scanner (status active/expired dan tiket dengan waktu check-in); QR revoked tanpa check-in tidak disertakan.
      </p>
    </div>
  );
}

function TicketDashboardStatCard({ label, value, icon: Icon, tone, loading = false, onClick }: {
  label: string;
  value: number | null;
  icon: typeof BarChart3;
  tone: string;
  loading?: boolean;
  onClick?: () => void;
}) {
  const content = (
    <>
      <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tone}`}><Icon className="h-4.5 w-4.5" /></span>
      <span className="mt-2.5 block text-xs font-medium leading-tight text-slate-500 sm:text-[13px]">{label}</span>
      {loading
        ? <span className="mt-1 block h-7 w-10 skeleton" />
        : <span className={`mt-0.5 block leading-tight text-slate-900 ${value === null ? 'text-sm font-bold text-slate-500' : 'text-2xl font-extrabold sm:text-[26px]'}`}>
          {value === null ? 'Tidak tersedia' : value.toLocaleString('id-ID')}
        </span>}
    </>
  );

  return onClick
    ? <button type="button" onClick={onClick} className="flex min-h-[116px] flex-col items-start rounded-2xl border border-slate-200/80 bg-white p-3.5 text-left shadow-sm transition hover:border-blue-200 hover:shadow-md active:scale-[0.98] sm:p-4">{content}</button>
    : <div className="flex min-h-[116px] flex-col items-start rounded-2xl border border-slate-200/80 bg-white p-3.5 text-left shadow-sm sm:p-4">{content}</div>;
}

interface TicketAdminScannerSummary {
  total_tickets: number;
  checked_in: number;
  not_checked_in: number;
  events: Array<{ id: string; total: number; checked_in: number }>;
  error?: string;
}

interface QrScannerAttendee {
  full_name: string;
  order_number: string | null;
  sequence_no: number;
  checked_in_at: string | null;
}

interface QrScannerSummary {
  total_tickets: number;
  checked_in: number;
  not_checked_in: number;
  attendees: QrScannerAttendee[];
  error?: string;
}

function QrScannerDashboard({ events, onNavigate }: { events: EventItem[]; onNavigate: (section: Section) => void }) {
  const selectableEvents = useMemo(() => [...events]
    .sort((first, second) => {
      const firstCompleted = getEventStatus(first.status, first.date) === 'completed';
      const secondCompleted = getEventStatus(second.status, second.date) === 'completed';
      if (firstCompleted !== secondCompleted) return Number(firstCompleted) - Number(secondCompleted);
      return firstCompleted ? second.date.localeCompare(first.date) : first.date.localeCompare(second.date);
    })
    .map((event) => ({ id: event.id, title: event.title, subtitle: `${formatDate(event.date)} · ${event.venue}`, poster: event.poster })), [events]);
  const attendeeListRef = useRef<HTMLElement | null>(null);
  const [stats, setStats] = useState<{ total_tickets: number; checked_in: number; not_checked_in: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [statsLoading, setStatsLoading] = useState(true);
  const [error, setError] = useState('');
  const [statsError, setStatsError] = useState('');
  const [statsRefresh, setStatsRefresh] = useState(0);
  const [attendeesRefresh, setAttendeesRefresh] = useState(0);
  const [selectedEventId, setSelectedEventId] = useState(() => selectableEvents[0]?.id ?? '');
  const [attendees, setAttendees] = useState<QrScannerAttendee[]>([]);
  const [attendeeFilter, setAttendeeFilter] = useState<'all' | 'checked-in' | 'not-checked-in'>('all');
  const [attendeeSearch, setAttendeeSearch] = useState('');
  const [selectedAttendee, setSelectedAttendee] = useState<QrScannerAttendee | null>(null);
  const [copiedOrderNumber, setCopiedOrderNumber] = useState('');

  useEffect(() => {
    if (!selectableEvents.some((event) => event.id === selectedEventId)) {
      setSelectedEventId(selectableEvents[0]?.id ?? '');
      setAttendees([]);
    }
  }, [selectableEvents, selectedEventId]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const { data, error: requestError } = await supabase.functions.invoke<QrScannerSummary>('ticketing-admin', {
          body: { action: 'scanner-summary', scope_role: 'admin_qr' },
        });
        if (!active) return;
        if (requestError || !data || data.error) {
          setStatsError(requestError?.message ?? data?.error ?? 'Ringkasan check-in gagal dimuat.');
          return;
        }
        setStatsError('');
        setStats({
          total_tickets: data.total_tickets ?? 0,
          checked_in: data.checked_in ?? 0,
          not_checked_in: data.not_checked_in ?? 0,
        });
      } catch (requestError) {
        if (!active) return;
        setStatsError(requestError instanceof Error ? requestError.message : 'Ringkasan check-in gagal dimuat.');
      } finally {
        if (active) setStatsLoading(false);
      }
    })();
    return () => { active = false; };
  }, [statsRefresh]);

  useEffect(() => {
    let active = true;
    if (!selectedEventId) {
      setAttendees([]);
      setLoading(false);
      setError('');
      return () => { active = false; };
    }

    setLoading(true);
    setError('');
    void (async () => {
      try {
        const { data, error: requestError } = await supabase.functions.invoke<QrScannerSummary>('ticketing-admin', {
          body: { action: 'scanner-summary', scope_role: 'admin_qr', event_id: selectedEventId, include_stats: false },
        });
        if (!active) return;
        if (requestError || !data || data.error) {
          setError(requestError?.message ?? data?.error ?? 'Daftar peserta gagal dimuat.');
          return;
        }
        setAttendees(data.attendees ?? []);
      } catch (requestError) {
        if (!active) return;
        setError(requestError instanceof Error ? requestError.message : 'Daftar peserta gagal dimuat.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [selectedEventId, attendeesRefresh]);

  useEffect(() => {
    if (!selectedEventId) return;
    const channel = supabase.channel(`ticket-checkins-${selectedEventId}`)
      .on('broadcast', { event: 'check-in-updated' }, () => {
        setAttendeesRefresh((refresh) => refresh + 1);
        setStatsLoading(true);
        setStatsRefresh((refresh) => refresh + 1);
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [selectedEventId]);

  const filteredAttendees = useMemo(() => {
    const query = attendeeSearch.trim().toLocaleLowerCase('id-ID');
    return attendees.filter((attendee) => {
      const isCheckedIn = Boolean(attendee.checked_in_at);
      const matchesStatus = attendeeFilter === 'all'
        || (attendeeFilter === 'checked-in' ? isCheckedIn : !isCheckedIn);
      const matchesQuery = !query
        || `${attendee.full_name} ${attendee.order_number ?? ''}`.toLocaleLowerCase('id-ID').includes(query);
      return matchesStatus && matchesQuery;
    });
  }, [attendeeFilter, attendeeSearch, attendees]);

  async function copyOrderNumber(orderNumber: string) {
    try {
      await navigator.clipboard.writeText(orderNumber);
      setCopiedOrderNumber(orderNumber);
      window.setTimeout(() => setCopiedOrderNumber(''), 1800);
    } catch (copyError) {
      console.error('Kode order gagal disalin.', copyError);
      setError('Kode order tidak dapat disalin. Silakan salin secara manual.');
    }
  }

  return <div className="space-y-5">
    <WorkspacePageHeader title="Ringkasan Check-in" subtitle="Pantau tiket terjual dan progres check-in Event dalam scope scanner." eyebrow="Admin QR Scanner" />
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
      <StatCard label="Tiket Terjual" value={stats?.total_tickets ?? 0} icon={TicketIcon} tone="bg-blue-50 text-blue-700" onClick={() => onNavigate('scan')} loading={statsLoading} />
      <StatCard label="Sudah Check-in" value={stats?.checked_in ?? 0} icon={UserCheck} tone="bg-emerald-50 text-emerald-700" onClick={() => onNavigate('scan')} loading={statsLoading} />
      <StatCard label="Belum Check-in" value={stats?.not_checked_in ?? 0} icon={Clock3} tone="bg-sky-50 text-sky-700" onClick={() => {
        setAttendeeFilter('not-checked-in');
        attendeeListRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }} loading={statsLoading} />
    </div>
    {(error || statsError) && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">{error || statsError}</p>}
    <section ref={attendeeListRef} className="scroll-mt-4 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div>
        <h2 className="text-base font-extrabold text-slate-950">Daftar Check-in Event</h2>
        <p className="mt-1 text-sm leading-5 text-slate-500">Lihat siapa yang sudah hadir dan siapa yang belum check-in.</p>
      </div>
      <SearchableEventSelect
        options={selectableEvents}
        value={selectedEventId || 'all'}
        onChange={(value) => {
          setLoading(true);
          setSelectedEventId(value === 'all' ? '' : value);
          setAttendees([]);
        }}
        allLabel="Pilih Event"
        ariaLabel="Pilih Event untuk daftar check-in"
      />
      {(loading && selectedEventId)
        ? <div className="flex min-h-28 items-center justify-center text-sm font-medium text-slate-500"><span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-blue-200 border-t-blue-700" />Memuat daftar peserta...</div>
        : !selectedEventId
            ? <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">Belum ada Event tersedia untuk ditampilkan.</p>
            : <>
              <div className="grid grid-cols-3 gap-2">
                {([
                  ['all', 'Semua', attendees.length],
                  ['checked-in', 'Sudah hadir', attendees.filter((attendee) => attendee.checked_in_at).length],
                  ['not-checked-in', 'Belum hadir', attendees.filter((attendee) => !attendee.checked_in_at).length],
                ] as const).map(([value, label, count]) => <button
                  key={value}
                  type="button"
                  onClick={() => setAttendeeFilter(value)}
                  className={`rounded-xl border px-2 py-2.5 text-center transition ${attendeeFilter === value ? 'border-blue-700 bg-blue-50 text-blue-800 shadow-sm' : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300'}`}
                >
                  <span className="block text-sm font-extrabold">{count}</span>
                  <span className="mt-0.5 block text-[10px] font-semibold sm:text-xs">{label}</span>
                </button>)}
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input value={attendeeSearch} onChange={(event) => setAttendeeSearch(event.target.value)} className="input-field pl-10" placeholder="Cari nama atau nomor order..." aria-label="Cari peserta check-in" />
              </div>
              {filteredAttendees.length
                ? <div className="overflow-hidden rounded-xl border border-slate-200">
                  <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_minmax(0,6.5rem)_1rem] items-center gap-2 bg-slate-100 px-2.5 py-2.5 text-[10px] font-extrabold uppercase tracking-wide text-slate-600 sm:grid-cols-[3.25rem_minmax(0,1fr)_minmax(0,9rem)_1.25rem] sm:gap-3 sm:px-4">
                    <span className="text-center">No.</span>
                    <span>Nama</span>
                    <span>Kode</span>
                    <span className="sr-only">Detail</span>
                  </div>
                  <ul className="divide-y divide-slate-200">
                    {filteredAttendees.map((attendee, index) => <li
                      key={`${attendee.order_number ?? attendee.full_name}-${attendee.sequence_no}-${index}`}
                      className={index % 2 === 0 ? 'bg-white' : 'bg-blue-50/60'}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedAttendee(attendee)}
                        className="grid min-h-[3.75rem] w-full grid-cols-[2.75rem_minmax(0,1fr)_minmax(0,6.5rem)_1rem] items-center gap-2 px-2.5 py-2.5 text-left transition hover:bg-blue-100/80 focus:outline-none focus-visible:bg-blue-100 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-700 sm:grid-cols-[3.25rem_minmax(0,1fr)_minmax(0,9rem)_1.25rem] sm:gap-3 sm:px-4"
                        aria-label={`Lihat detail tiket nomor ${index + 1}, ${attendee.full_name}`}
                      >
                        <span className="mx-auto inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-slate-100 px-1 text-xs font-bold tabular-nums text-slate-600 ring-1 ring-inset ring-slate-200">
                          {index + 1}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-bold text-slate-900">{attendee.full_name}</span>
                          <span className={`mt-0.5 block text-[10px] font-bold ${attendee.checked_in_at ? 'text-emerald-700' : 'text-amber-700'}`}>
                            {attendee.checked_in_at ? 'Sudah hadir' : 'Belum hadir'}
                          </span>
                        </span>
                        <span className="inline-flex min-w-0 items-center gap-1 font-mono text-[9px] text-slate-600 sm:text-xs">
                          <span className="min-w-0 truncate">{attendee.order_number ?? '—'}</span>
                          {attendee.order_number && <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              void copyOrderNumber(attendee.order_number!);
                            }}
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 transition hover:bg-blue-100 hover:text-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                            aria-label={copiedOrderNumber === attendee.order_number ? 'Kode order berhasil disalin' : `Salin kode order ${attendee.order_number}`}
                            title={copiedOrderNumber === attendee.order_number ? 'Tersalin' : 'Salin kode order'}
                          >
                            {copiedOrderNumber === attendee.order_number
                              ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                              : <Copy className="h-3.5 w-3.5" />}
                          </button>}
                        </span>
                        <ChevronRight className="h-4 w-4 justify-self-end text-slate-400" />
                      </button>
                    </li>)}
                  </ul>
                </div>
                : <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">{attendees.length ? 'Tidak ada peserta yang cocok dengan pencarian atau filter ini.' : 'Belum ada tiket lunas untuk Event ini.'}</p>}
            </>}
    </section>
    <Modal open={Boolean(selectedAttendee)} onClose={() => setSelectedAttendee(null)} title="Detail Tiket" size="sm">
      {selectedAttendee && <div className="space-y-3">
        <p className="text-sm text-slate-600">{selectedAttendee.full_name}</p>
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-[10px] font-extrabold uppercase tracking-wide text-slate-500">
              <tr><th className="w-12 px-3 py-2.5 text-right">No.</th><th className="px-3 py-2.5">Detail</th><th className="px-3 py-2.5">Informasi</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[
                ['Nama', selectedAttendee.full_name],
                ['Kode Order', selectedAttendee.order_number ?? '—'],
                ['Nomor Tiket', `Tiket ${selectedAttendee.sequence_no}`],
                ['Status', selectedAttendee.checked_in_at ? 'Sudah hadir' : 'Belum hadir'],
                ['Waktu Check-in', selectedAttendee.checked_in_at
                  ? new Date(selectedAttendee.checked_in_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' })
                  : '—'],
              ].map(([label, value], index) => <tr key={label}>
                <td className="px-3 py-3 text-right text-xs tabular-nums text-slate-400">{index + 1}</td>
                <th scope="row" className="px-3 py-3 text-xs font-semibold text-slate-500">{label}</th>
                <td className="px-3 py-3 text-right text-xs font-bold text-slate-900">
                  {label === 'Kode Order' && selectedAttendee.order_number
                    ? <span className="inline-flex max-w-full items-center justify-end gap-1.5">
                      <span className="break-all">{value}</span>
                      <button
                        type="button"
                        onClick={() => void copyOrderNumber(selectedAttendee.order_number!)}
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 transition hover:bg-blue-50 hover:text-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                        aria-label={copiedOrderNumber === selectedAttendee.order_number ? 'Kode order berhasil disalin' : 'Salin kode order'}
                        title={copiedOrderNumber === selectedAttendee.order_number ? 'Tersalin' : 'Salin kode order'}
                      >
                        {copiedOrderNumber === selectedAttendee.order_number
                          ? <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          : <Copy className="h-4 w-4" />}
                      </button>
                    </span>
                    : value}
                </td>
              </tr>)}
            </tbody>
          </table>
        </div>
      </div>}
    </Modal>
  </div>;
}

function NotificationBell({
  notifications,
  unreadCount,
  error,
  onMarkAsRead,
  onMarkAllAsRead,
  onClearAll,
  onDeleteRead,
  onClearRead,
  onRetry,
  onNavigate,
  inverse = false,
}: {
  notifications: NotificationRecord[];
  unreadCount: number;
  error: string | null;
  onNavigate: (path: string) => void;
  onMarkAsRead: (id: string) => Promise<void>;
  onMarkAllAsRead: () => Promise<void>;
  onClearAll: () => Promise<void>;
  onDeleteRead: (id: string) => Promise<void>;
  onClearRead: () => Promise<void>;
  onRetry: () => Promise<void>;
  inverse?: boolean;
}) {
  return (
    <NotificationInbox
      items={notifications}
      unreadCount={unreadCount}
      error={error ?? undefined}
      inverse={inverse}
      label="Notifikasi admin"
      onMarkRead={onMarkAsRead}
      onMarkAllRead={onMarkAllAsRead}
      onClearAll={onClearAll}
      onDeleteRead={onDeleteRead}
      onClearRead={onClearRead}
      onRetry={onRetry}
      onNavigate={onNavigate}
    />
  );
}

function FullAdminIndicator() {
  return (
    <span className="inline-flex h-9 w-7 shrink-0 items-center justify-center text-amber-300" role="img" aria-label="Akun Admin Penuh" title="Akun Admin Penuh">
      <Crown className="h-5 w-5" />
    </span>
  );
}

function AttendanceBadge({ status }: { status?: AttendanceStatus }) {
  const current = status ?? 'unmarked';
  const label = current === 'attended' ? 'Hadir' : current === 'absent' ? 'Tidak Hadir' : 'Belum Dicek';
  const style = current === 'attended' ? 'bg-green-50 text-green-700 ring-green-200' : current === 'absent' ? 'bg-red-50 text-red-700 ring-red-200' : 'bg-slate-100 text-slate-500 ring-slate-200';
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${style}`}>{label}</span>;
}

export function AdminPage({ router, settings, onSettingsUpdated }: Props) {
  const { user, signOut, isAdmin, isOpenMicAdmin, isEventAdmin, isTicketAdmin, isQrScanner } = useAuth();
  const { unreadCount, notifications, counts: notificationCounts, revision, resync: resyncNotifications, error: notificationError, markAsRead, markAllAsRead, clearAll: clearNotifications, deleteReadNotification, clearRead } = useNotifications();
  const [savedDashboardMode, setSavedDashboardMode] = useState<DashboardMode>(() => readDashboardContext(user?.id));
  useEffect(() => setSavedDashboardMode(readDashboardContext(user?.id)), [user?.id]);
  const activeDashboard = isAdmin
    ? savedDashboardMode
    : isOpenMicAdmin ? 'open_mic_admin' : isEventAdmin ? 'event_admin' : isTicketAdmin ? 'admin_ticket' : isQrScanner ? 'admin_qr' : 'admin';
  const viewIsAdmin = isAdmin ? activeDashboard === 'admin' : isAdmin;
  const viewIsOpenMicAdmin = isAdmin ? activeDashboard === 'open_mic_admin' : isOpenMicAdmin;
  const viewIsEventAdmin = isAdmin ? activeDashboard === 'event_admin' : isEventAdmin;
  const viewIsTicketAdmin = isAdmin ? activeDashboard === 'admin_ticket' : isTicketAdmin;
  const viewIsQrScanner = isAdmin ? activeDashboard === 'admin_qr' : isQrScanner;
  const requestedSection = getSection(router.path);
  const section = canAccessSection(requestedSection, isAdmin, isOpenMicAdmin, isEventAdmin, isTicketAdmin, isQrScanner)
    ? requestedSection
    : isOpenMicAdmin ? 'open-mic' : isEventAdmin ? 'events' : isQrScanner ? 'scan' : isTicketAdmin ? 'ticket-orders' : 'dashboard';
  const visibleNav = getWorkspaceNav(viewIsAdmin, viewIsOpenMicAdmin, viewIsEventAdmin, viewIsTicketAdmin, viewIsQrScanner);
  const visibleBottomNav = getWorkspaceBottomNav(viewIsAdmin, viewIsOpenMicAdmin, viewIsEventAdmin, viewIsTicketAdmin, viewIsQrScanner);
  const isOpenMicWorkspaceSection = ['open-mic', 'open-mic-list', 'open-mic-performers', 'open-mic-history', 'registrants'].includes(section);
  const workspaceTitle = isOpenMicWorkspaceSection && (viewIsAdmin || viewIsOpenMicAdmin) ? 'OPEN MIC WORKSPACE' : viewIsOpenMicAdmin ? 'OPEN MIC WORKSPACE' : viewIsEventAdmin ? 'EVENT WORKSPACE' : viewIsTicketAdmin ? 'TICKET WORKSPACE' : viewIsQrScanner ? 'SCANNER WORKSPACE' : 'ADMIN PANEL';

  function switchDashboard(next: DashboardMode) {
    if (!isAdmin) return;
    try {
      window.sessionStorage.setItem(dashboardContextStorageKey(user?.id), next);
    } catch (error) {
      console.warn('Konteks dashboard admin tidak dapat disimpan ke sesi browser.', error);
    }
    setSavedDashboardMode(next);
    router.navigate('/admin');
  }
  const [openMics, setOpenMics] = useState<OpenMic[]>([]);
  const [registrations, setRegistrations] = useState<OpenMicRegistration[]>([]);
    const [events, setEvents] = useState<EventItem[]>([]); // This line is unchanged
  const [komika, setKomika] = useState<Komika[]>([]);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [eventPartnerships, setEventPartnerships] = useState<EventPartnership[]>([]);
  const [communityApplications, setCommunityApplications] = useState<CommunityApplication[]>([]);
  const [ticketOrders, setTicketOrders] = useState<TicketOrder[]>([]);
  const [ticketOrdersUnavailable, setTicketOrdersUnavailable] = useState(false);
  const [ticketDashboardEventId, setTicketDashboardEventId] = useState('all');
  const [ticketDashboardSummary, setTicketDashboardSummary] = useState<TicketAdminScannerSummary | null>(null);
  const [ticketDashboardSummaryLoading, setTicketDashboardSummaryLoading] = useState(true);
  const [ticketDashboardSummaryError, setTicketDashboardSummaryError] = useState('');
  const [evaluatorAssignments, setEvaluatorAssignments] = useState<EvaluatorAssignment[]>([]);
  const [memberHistory, setMemberHistory] = useState<MemberOpenMicHistorySubmission[]>([]);
  const [eventPendingCounts, setEventPendingCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<'open-mic' | 'event' | 'komika' | 'partner' | null>(null);
  const [editing, setEditing] = useState<OpenMic | EventItem | Komika | Partner | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ message: string; variant: StatusBannerVariant } | null>(null);
  const notify = (message: string, variant: StatusBannerVariant) => setNotice({ message, variant });
  const [savingHomeRankingVisibility, setSavingHomeRankingVisibility] = useState(false);
  async function updateHomeRankingVisibility(enabled: boolean) {
    if (savingHomeRankingVisibility) return;
    setSavingHomeRankingVisibility(true);
    try {
      const { error } = await supabase.from('site_settings')
        .update({ home_open_mic_ranking_enabled: enabled })
        .eq('id', 1);
      if (error) {
        console.error('Gagal mengubah visibilitas ranking Komika Terajin Open Mic.', error);
        notify('Visibilitas ranking Komika Terajin Open Mic gagal diperbarui.', 'error');
        return;
      }
      await onSettingsUpdated();
      notify(enabled ? 'Ranking Komika Terajin Open Mic ditampilkan di Home.' : 'Ranking Komika Terajin Open Mic disembunyikan dari Home.', 'success');
    } catch (error) {
      console.error('Gagal mengubah visibilitas ranking Komika Terajin Open Mic.', error);
      notify('Visibilitas ranking Komika Terajin Open Mic gagal diperbarui.', 'error');
    } finally {
      setSavingHomeRankingVisibility(false);
    }
  }
  const [deleteTarget, setDeleteTarget] = useState<{ table: 'open_mics' | 'events' | 'komika' | 'partners'; id: string } | null>(null);
  const [ticketDeleteTarget, setTicketDeleteTarget] = useState<string | null>(null);
  const [ticketEvent, setTicketEvent] = useState<EventItem | null>(null);
  const [partnershipEvent, setPartnershipEvent] = useState<EventItem | null>(null);
  const [lineupEvent, setLineupEvent] = useState<EventItem | null>(null);
  const [documentationEvent, setDocumentationEvent] = useState<EventItem | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [dashboardPickerOpen, setDashboardPickerOpen] = useState(false);
  const dashboardPickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!dashboardPickerOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !dashboardPickerRef.current?.contains(event.target)) {
        setDashboardPickerOpen(false);
      }
    };
    window.addEventListener('pointerdown', closeOnOutsideClick);
    return () => window.removeEventListener('pointerdown', closeOnOutsideClick);
  }, [dashboardPickerOpen]);

  useEffect(() => {
    if (!viewIsTicketAdmin) return;
    let active = true;
    void (async () => {
      setTicketDashboardSummaryLoading(true);
      setTicketDashboardSummaryError('');
      try {
        const { data, error } = await supabase.functions.invoke<TicketAdminScannerSummary>('ticketing-admin', {
          body: { action: 'scanner-summary', scope_role: 'admin_ticket' },
        });
        if (!active) return;
        if (error || !data || data.error) {
          setTicketDashboardSummary(null);
          setTicketDashboardSummaryError(error?.message ?? data?.error ?? 'Statistik tiket gagal dimuat.');
          return;
        }
        setTicketDashboardSummary(data);
      } catch (error) {
        if (!active) return;
        setTicketDashboardSummary(null);
        setTicketDashboardSummaryError(error instanceof Error ? error.message : 'Statistik tiket gagal dimuat.');
      } finally {
        if (active) setTicketDashboardSummaryLoading(false);
      }
    })();
    return () => { active = false; };
  }, [viewIsTicketAdmin]);

  const load = useCallback(async () => {
    setLoading(true);
    const isDashboard = section === 'dashboard';
    const isEventWorkspacePage = section === 'events' || section === 'partners';
    const needsOpenMicWorkspaceData = (isDashboard && (isAdmin || isOpenMicAdmin))
      || (['open-mic', 'open-mic-list', 'open-mic-performers', 'komika', 'evaluator'].includes(section) && (isAdmin || isOpenMicAdmin));
    const needsOpenMics = needsOpenMicWorkspaceData;
    const needsRegistrations = needsOpenMicWorkspaceData;
    const needsKomika = (isDashboard && isAdmin)
      || (['open-mic', 'open-mic-list', 'open-mic-performers', 'registrants', 'komika', 'member-accounts', 'evaluator', 'open-mic-history'].includes(section) && (isAdmin || isOpenMicAdmin));
    const needsEvents = (isDashboard && (isAdmin || isEventAdmin || isTicketAdmin || isQrScanner))
      || ['events', 'partners', 'ticket-orders', 'ticket-report', 'scan', 'payment-info', 'ticket-fees', 'ticket-vouchers', 'ticket-gates', 'maintenance'].includes(section);
    const needsApplications = section === 'applications' && isAdmin;
    const needsParticipants = (isDashboard || section === 'events') && (isAdmin || isEventAdmin);
    const needsPartners = isEventWorkspacePage && (isAdmin || isEventAdmin);
    const needsEventPartnerships = needsPartners;
    const needsTicketOrders = (isDashboard && (isAdmin || isEventAdmin || isTicketAdmin))
      || (['ticket-orders', 'ticket-report'].includes(section) && (isAdmin || isTicketAdmin));
    const needsEvaluatorAssignments = section === 'evaluator' && (isAdmin || isOpenMicAdmin);
    const needsMemberHistory = (isDashboard && isAdmin) || (section === 'open-mic-history' && (isAdmin || isOpenMicAdmin));

    if (needsTicketOrders && (isAdmin || isTicketAdmin)) {
      await supabase.functions.invoke('ticketing-admin', { body: { action: 'expire-orders' } });
    }
    const ticketOrdersRequest = needsTicketOrders
      ? loadAllTicketOrders()
      : Promise.resolve({ data: [] as TicketOrder[], error: null });
    const [m, r, e, k, a, p, pt, ep, to, ea, mh] = await Promise.all([
      needsOpenMics ? supabase.from('open_mics').select('*').order('date', { ascending: false }) : Promise.resolve({ data: null, error: null }),
      needsRegistrations ? supabase.from('open_mic_registrations').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: null, error: null }),
      needsEvents ? supabase.from('events').select('*').order('date', { ascending: false }) : Promise.resolve({ data: null, error: null }),
      needsKomika ? supabase.from('komika').select('*') : Promise.resolve({ data: null, error: null }),
      needsApplications ? supabase.from('community_applications').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: null, error: null }),
      needsParticipants ? supabase.from('event_participants').select('event_id, status') : Promise.resolve({ data: null, error: null }),
      needsPartners ? supabase.from('partners').select('*').order('sort_order', { ascending: true }).order('name', { ascending: true }) : Promise.resolve({ data: null, error: null }),
      needsEventPartnerships ? supabase.from('event_partnerships').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: true }) : Promise.resolve({ data: null, error: null }),
      ticketOrdersRequest,
      needsEvaluatorAssignments ? supabase.from('evaluator_assignments').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: null, error: null }),
      needsMemberHistory ? supabase.from('member_open_mic_history_submissions').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: null, error: null }),
    ]);
    if (needsOpenMics) setOpenMics((m.data as OpenMic[]) ?? []);
    if (needsRegistrations) setRegistrations((r.data as OpenMicRegistration[]) ?? []);
    if (needsEvents) setEvents((e.data as EventItem[]) ?? []);
    if (needsKomika) {
      const komikaRows = ((k.data as Komika[]) ?? []).sort((a, b) => {
        const aOrder = a.featured_order ?? Number.MAX_SAFE_INTEGER;
        const bOrder = b.featured_order ?? Number.MAX_SAFE_INTEGER;
        if (aOrder !== bOrder) return aOrder - bOrder;
        return a.stage_name.localeCompare(b.stage_name, 'id', { sensitivity: 'base' });
      });
      setKomika(komikaRows);
    }
    if (needsApplications) setCommunityApplications((a.data as CommunityApplication[]) ?? []);
    if (needsPartners) setPartners((pt.data as Partner[]) ?? []);
    if (needsEventPartnerships) setEventPartnerships((ep.data as EventPartnership[]) ?? []);
    if (needsTicketOrders) {
      if (to.error) notify('Data order tiket gagal dimuat lengkap.', 'warning');
      setTicketOrdersUnavailable(Boolean(to.error));
      setTicketOrders(to.data ?? []);
    }
    if (needsEvaluatorAssignments) setEvaluatorAssignments((ea.data as EvaluatorAssignment[]) ?? []);
    if (needsMemberHistory) setMemberHistory((mh.data as MemberOpenMicHistorySubmission[]) ?? []);
    if (needsParticipants) {
      const pendingByEvent: Record<string, number> = {};
      (p.data as { event_id: string; status: ApplicationStatus }[] ?? []).forEach((participant) => {
        if (participant.status === 'pending') pendingByEvent[participant.event_id] = (pendingByEvent[participant.event_id] ?? 0) + 1;
      });
      setEventPendingCounts(pendingByEvent);
    }
    setLoading(false);
  }, [isAdmin, isEventAdmin, isOpenMicAdmin, isQrScanner, isTicketAdmin, section]);

  async function reloadEvaluatorAssignments() {
    const { data, error } = await supabase.from('evaluator_assignments').select('*').order('created_at', { ascending: false });
    if (error) {
      notify('Daftar assignment evaluator gagal dimuat ulang.', 'error');
      return;
    }
    setEvaluatorAssignments((data as EvaluatorAssignment[]) ?? []);
  }

  useEffect(() => { void load(); }, [load, revision]);

  async function togglePublish(table: 'open_mics' | 'events', id: string, current: boolean) {
    const payload = { published: !current, updated_at: new Date().toISOString() };

    try {
      const { error } = await supabase.from(table).update(payload).eq('id', id);
      if (error) throw error;
      notify(!current ? 'Konten dipublikasikan.' : 'Konten disembunyikan.', 'success');
      await load();
    } catch (publishError) {
      const detail = getErrorMessage(publishError);
      console.error('Status publish gagal diperbarui.', publishError);
      notify(`Gagal mengubah status publish: ${detail}`, 'error');
    }
  }

  async function updatePartnerVisibility(id: string, field: PartnerVisibilityField, enabled: boolean) {
    const payload = field === 'is_active'
      ? { is_active: enabled }
      : field === 'show_on_home'
        ? { show_on_home: enabled }
        : { show_on_partnership_page: enabled };

    try {
      const { error } = await supabase.from('partners').update(payload).eq('id', id);
      if (error) throw error;
      await load();
      notify('Pengaturan tampilan partner diperbarui.', 'success');
      return true;
    } catch (updateError) {
      const detail = getErrorMessage(updateError);
      console.error('Pengaturan tampilan partner gagal diperbarui.', updateError);
      notify(`Gagal memperbarui pengaturan partner: ${detail}`, 'error');
      return false;
    }
  }

  function deleteRow(table: 'open_mics' | 'events' | 'komika' | 'partners', id: string) {
    setDeleteTarget({ table, id });
  }

  async function confirmDeleteRow() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    const { error } = await supabase.from(target.table).delete().eq('id', target.id);
    if (error) { notify('Gagal menghapus data.', 'error'); return; }
    notify('Data berhasil dihapus.', 'success');
    await load();
  }

  function navigateSection(next: Section, query = '') {
    router.navigate(`${next === 'dashboard' ? '/admin' : `/admin/${next}`}${query}`);
  }

  function returnToPreviousAdminMenu() {
    const previousPath = window.history.state?.appPreviousPath;
    if (typeof previousPath === 'string' && previousPath.startsWith('/admin/') && previousPath !== router.path) {
      window.history.back();
      return;
    }
    navigateSection('dashboard');
  }

  const sectionHasOwnBackButton = ['registrants', 'event-participants'].includes(section);

  async function updateTicketOrderStatus(id: string, status: TicketOrderStatus) {
    const { error } = await supabase.from('ticket_orders').update({ status, updated_at: new Date().toISOString() }).eq('id', id);
    if (error) {
      notify('Status pemesanan gagal diperbarui.', 'error');
      return;
    }
    notify('Status pemesanan berhasil diperbarui.', 'success');
    await resyncNotifications();
    await load();
  }

  function deleteTicketOrder(id: string) {
    setTicketDeleteTarget(id);
  }

  async function confirmDeleteTicketOrder() {
    if (!ticketDeleteTarget) return;
    const id = ticketDeleteTarget;
    setTicketDeleteTarget(null);
    const { error } = await supabase.from('ticket_orders').delete().eq('id', id);
    if (error) {
      notify('Data pemesanan gagal dihapus.', 'error');
      return;
    }
    notify('Data pemesanan berhasil dihapus.', 'success');
    await resyncNotifications();
    await load();
  }

  const pendingRegistrationCount = notificationCounts['open-mic'];
  const pendingHistoryCount = memberHistory.filter((item) => item.status === 'pending').length;
  const activeDashboardLabel = ADMIN_DASHBOARDS.find((dashboard) => dashboard.id === activeDashboard)?.label ?? 'Admin Penuh';
  const komikaAttendanceCounts = useMemo(() => registrations.reduce<Record<string, number>>((counts, registration) => {
    if (registration.komika_id && registration.attendance_status === 'attended') counts[registration.komika_id] = (counts[registration.komika_id] ?? 0) + 1;
    return counts;
  }, {}), [registrations]);
  const komikaExternalOpenMicCounts = useMemo(() => memberHistory.reduce<Record<string, number>>((counts, submission) => {
    if (submission.komika_id && submission.status === 'approved' && (!submission.activity_type || submission.activity_type === 'performance')) {
      counts[submission.komika_id] = (counts[submission.komika_id] ?? 0) + 1;
    }
    return counts;
  }, {}), [memberHistory]);
  const registrantOpenMicId = section === 'registrants' ? router.path.split('/').filter(Boolean)[2] ?? '' : '';

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      {/* Desktop Header */}
      <header className="sticky top-0 z-40 hidden border-b border-blue-800 bg-blue-700 text-white lg:block">
        <div className="flex h-16 items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <LogoWithLightLeak
              src={settings.logo_url ?? LOGO_URL}
              alt={settings.site_name}
              className="site-brand-logo-light-leak relative isolate block h-10 w-auto shrink-0 overflow-hidden lg:h-12"
            />
            <span className="text-sm font-extrabold text-white">{viewIsAdmin && !isOpenMicWorkspaceSection ? <>ADMIN <span className="text-amber-300">PANEL</span></> : workspaceTitle}</span>
          </div>
          <div className="flex items-center gap-3">
            {isAdmin && <FullAdminIndicator />}
            <NotificationBell inverse notifications={notifications} unreadCount={unreadCount} error={notificationError} onRetry={resyncNotifications} onNavigate={(path) => router.navigate(path)} onMarkAsRead={markAsRead} onMarkAllAsRead={markAllAsRead} onClearAll={clearNotifications} onDeleteRead={deleteReadNotification} onClearRead={clearRead} />
            <span className="text-sm text-blue-100">{user?.email}</span>
            <button type="button" onClick={async () => { await signOut(); router.navigate('/admin/login'); }} className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-3 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-red-700" title="Keluar dari Admin Panel">
              <LogOut className="h-4 w-4" />
              Keluar
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Header */}
      <header className="sticky top-0 z-40 border-b border-blue-800 bg-blue-700 text-white lg:hidden">
        <div className="flex h-14 items-center justify-between px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <LogoWithLightLeak
              src={settings.logo_url ?? LOGO_URL}
              alt={settings.site_name}
              className="site-brand-logo-light-leak relative isolate block h-10 w-auto shrink-0 overflow-hidden"
            />
            <span className="truncate text-sm font-extrabold tracking-tight text-white">{viewIsAdmin && !isOpenMicWorkspaceSection ? 'ADMIN PANEL' : workspaceTitle}</span>
          </div>
          <div className="flex items-center gap-2">
            {isAdmin && <FullAdminIndicator />}
            <NotificationBell inverse notifications={notifications} unreadCount={unreadCount} error={notificationError} onRetry={resyncNotifications} onNavigate={(path) => router.navigate(path)} onMarkAsRead={markAsRead} onMarkAllAsRead={markAllAsRead} onClearAll={clearNotifications} onDeleteRead={deleteReadNotification} onClearRead={clearRead} />
          </div>
        </div>
      </header>

      <Modal open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} title={deleteTarget?.table === 'open_mics' ? 'Hapus Open Mic?' : deleteTarget?.table === 'events' ? 'Hapus Event?' : 'Hapus Data?'} size="sm">
        <div className="space-y-4">
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-semibold leading-6 text-red-700">
            Data {deleteTarget?.table === 'open_mics' ? 'Open Mic' : deleteTarget?.table === 'events' ? 'Event' : 'ini'} akan dihapus permanen dan tidak dapat dikembalikan.
          </div>
          <div className="flex gap-3">
            <button type="button" onClick={() => setDeleteTarget(null)} className="btn-secondary flex-1">Batal</button>
            <button type="button" onClick={() => void confirmDeleteRow()} className="flex-1 rounded-xl bg-red-600 px-4 py-3 text-sm font-extrabold text-white transition hover:bg-red-700">Ya, Hapus {deleteTarget?.table === 'open_mics' ? 'Open Mic' : deleteTarget?.table === 'events' ? 'Event' : 'Data'}</button>
          </div>
        </div>
      </Modal>
      <Modal open={Boolean(ticketDeleteTarget)} onClose={() => setTicketDeleteTarget(null)} title="Hapus Pesanan Tiket?" size="sm">
        <div className="space-y-4">
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-semibold leading-6 text-red-700">Data pesanan tiket ini akan dihapus permanen dan tidak dapat dikembalikan.</div>
          <div className="flex gap-3">
            <button type="button" onClick={() => setTicketDeleteTarget(null)} className="btn-secondary flex-1">Batal</button>
            <button type="button" onClick={() => void confirmDeleteTicketOrder()} className="flex-1 rounded-xl bg-red-600 px-4 py-3 text-sm font-extrabold text-white transition hover:bg-red-700">Ya, Hapus Pesanan</button>
          </div>
        </div>
      </Modal>

      <div className="flex">
        {/* Desktop Sidebar */}
        <aside className={`hidden overflow-x-hidden lg:sticky lg:top-16 lg:block lg:h-[calc(100vh-4rem)] lg:shrink-0 lg:overflow-y-auto lg:border-r lg:border-slate-200 lg:bg-white lg:p-3 lg:transition-[width] lg:duration-300 lg:ease-in-out motion-reduce:transition-none ${sidebarCollapsed ? 'lg:w-[4.5rem]' : 'lg:w-60'}`}>
          {(!isAdmin || sidebarCollapsed) && <div className={`mb-3 flex justify-end transition-[padding] duration-300 ease-in-out motion-reduce:transition-none ${sidebarCollapsed ? 'pr-1.5' : ''}`}>
            <button type="button" onClick={() => { setSidebarCollapsed((current) => !current); setDashboardPickerOpen(false); }} className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600 transition-colors duration-200 hover:bg-blue-50 hover:text-blue-700" title={sidebarCollapsed ? 'Buka sidebar' : 'Kecilkan sidebar'} aria-label={sidebarCollapsed ? 'Buka sidebar' : 'Kecilkan sidebar'} aria-expanded={!sidebarCollapsed}><ChevronRight className={`h-4 w-4 transition-transform duration-300 ease-in-out motion-reduce:transition-none ${sidebarCollapsed ? '' : 'rotate-180'}`} /></button>
          </div>}
          {isAdmin && (
            <div ref={dashboardPickerRef} className={`relative mb-3 rounded-xl border border-amber-100 bg-amber-50/70 ${sidebarCollapsed ? 'p-1.5' : 'p-3'}`}>
              <div className={`flex min-w-0 items-center ${sidebarCollapsed ? 'justify-center' : 'gap-2.5'}`}>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                  <Crown className="h-4 w-4" />
                </span>
                {!sidebarCollapsed && (
                  <span className="min-w-0">
                  <span className="block truncate text-xs font-extrabold text-slate-800">{activeDashboardLabel}</span>
                  </span>
                )}
                {!sidebarCollapsed && (
                  <button type="button" onClick={() => { setSidebarCollapsed(true); setDashboardPickerOpen(false); }} className="ml-auto flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/80 text-slate-500 transition hover:bg-white hover:text-blue-700" title="Kecilkan sidebar" aria-label="Kecilkan sidebar" aria-expanded="true">
                    <ChevronRight className="h-4 w-4 rotate-180" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  if (sidebarCollapsed) {
                    setDashboardPickerOpen(false);
                    navigateSection('dashboard-switcher');
                  } else {
                    setDashboardPickerOpen((open) => !open);
                  }
                }}
                className={`mt-2 flex min-h-9 w-full items-center rounded-lg bg-white text-xs font-bold text-blue-700 shadow-sm ring-1 ring-slate-200/70 transition hover:bg-blue-50 ${sidebarCollapsed ? 'justify-center px-1' : 'gap-2 px-2.5'}`}
                title={sidebarCollapsed ? 'Admin Penuh - Ganti Dashboard' : undefined}
                aria-label="Admin Penuh - Ganti Dashboard"
                aria-expanded={dashboardPickerOpen}
                aria-controls="admin-dashboard-options"
              >
                <LayoutDashboard className="h-4 w-4 shrink-0" />
                {!sidebarCollapsed && (
                  <>
                    <span className="min-w-0 flex-1 truncate text-left">Ganti Dashboard</span>
                    <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${dashboardPickerOpen ? 'rotate-180' : ''}`} />
                  </>
                )}
              </button>
              {dashboardPickerOpen && !sidebarCollapsed && (
                <div
                  id="admin-dashboard-options"
                  className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg shadow-slate-900/10"
                >
                  {ADMIN_DASHBOARDS.map((dashboard) => {
                    const Icon = dashboard.icon;
                    const isActive = dashboard.id === activeDashboard;
                    return (
                      <button
                        key={dashboard.id}
                        type="button"
                        onClick={() => {
                          setDashboardPickerOpen(false);
                          switchDashboard(dashboard.id);
                        }}
                        className={`flex min-h-9 w-full items-center gap-2 px-2.5 text-left text-xs font-semibold transition ${isActive ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-50'}`}
                        aria-current={isActive ? 'true' : undefined}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="min-w-0 flex-1 truncate">{dashboard.label}</span>
                        {isActive && <Check className="h-4 w-4 shrink-0" aria-label="Dashboard aktif" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
          <nav className="space-y-1">
            {visibleNav.map((item) => {
              const Icon = item.icon;
              const pendingEventCount = notificationCounts['event-participants'];
              const communityPendingCount = notificationCounts.applications;
              const menuBadgeCount = item.key === 'ticket-orders'
                ? notificationCounts['ticket-orders']
                : item.key === 'open-mic-list'
                  ? pendingRegistrationCount
                  : item.key === 'open-mic-history'
                    ? pendingHistoryCount
                    : item.key === 'events'
                      ? pendingEventCount
                      : item.key === 'applications' ? communityPendingCount : 0;
              const showPendingBadge = menuBadgeCount > 0;
              return (
                <button key={item.key} onClick={() => navigateSection(item.key)} className={`relative flex w-full items-center rounded-xl py-3 text-sm font-semibold transition-all duration-300 ease-in-out motion-reduce:transition-none ${sidebarCollapsed ? 'gap-0 px-2' : 'gap-3 px-3'} ${(item.key === 'more' ? isMoreNavigationActive(section, viewIsAdmin, viewIsOpenMicAdmin, viewIsEventAdmin, viewIsTicketAdmin, viewIsQrScanner) : item.key === 'account-management' ? ['account-management', 'member-accounts', 'admin-accounts'].includes(section) : section === item.key) ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-100'}`} title={sidebarCollapsed ? item.label : undefined}>
                  <Icon className={`h-5 w-5 shrink-0 transition-transform duration-300 ease-in-out motion-reduce:transition-none ${sidebarCollapsed ? 'translate-x-1.5' : ''}`} />
                  <span aria-hidden={sidebarCollapsed} className={`min-w-0 overflow-hidden whitespace-nowrap text-left transition-[max-width,opacity,transform] duration-200 ease-in-out motion-reduce:transition-none ${sidebarCollapsed ? 'pointer-events-none max-w-0 -translate-x-1 opacity-0' : 'max-w-[12rem] flex-1 translate-x-0 opacity-100'}`}>{item.label}</span>
                  {showPendingBadge && <span className={`flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-extrabold leading-none text-white ${sidebarCollapsed ? 'absolute right-1 top-1' : 'shrink-0'}`} aria-label="Data menunggu review">{menuBadgeCount > 99 ? '99+' : menuBadgeCount}</span>}
                </button>
              );
            })}
          </nav>
          <div className="mt-8 border-t border-slate-100 pt-4">
            <button onClick={() => router.navigate('/')} className={`flex w-full items-center rounded-xl py-3 text-sm font-semibold text-slate-500 transition-all duration-300 ease-in-out hover:bg-slate-100 hover:text-blue-700 motion-reduce:transition-none ${sidebarCollapsed ? 'gap-0 px-2' : 'gap-3 px-3'}`} title={sidebarCollapsed ? 'Lihat Website' : undefined}>
              <ExternalLink className={`h-5 w-5 shrink-0 transition-transform duration-300 ease-in-out motion-reduce:transition-none ${sidebarCollapsed ? 'translate-x-1.5' : ''}`} />
              <span aria-hidden={sidebarCollapsed} className={`overflow-hidden whitespace-nowrap transition-[max-width,opacity,transform] duration-200 ease-in-out motion-reduce:transition-none ${sidebarCollapsed ? 'pointer-events-none max-w-0 -translate-x-1 opacity-0' : 'max-w-[12rem] translate-x-0 opacity-100'}`}>Lihat Website</span>
            </button>
            <button onClick={async () => { await signOut(); router.navigate('/admin/login'); }} className={`mt-2 flex w-full items-center rounded-xl bg-red-600 py-3 text-sm font-semibold text-white transition-all duration-300 ease-in-out hover:bg-red-700 motion-reduce:transition-none ${sidebarCollapsed ? 'gap-0 px-2' : 'gap-3 px-3'}`} title={sidebarCollapsed ? 'Keluar' : undefined} aria-label="Keluar dari Admin Panel">
              <LogOut className={`h-5 w-5 shrink-0 transition-transform duration-300 ease-in-out motion-reduce:transition-none ${sidebarCollapsed ? 'translate-x-1.5' : ''}`} />
              <span aria-hidden={sidebarCollapsed} className={`overflow-hidden whitespace-nowrap transition-[max-width,opacity,transform] duration-200 ease-in-out motion-reduce:transition-none ${sidebarCollapsed ? 'pointer-events-none max-w-0 -translate-x-1 opacity-0' : 'max-w-[12rem] translate-x-0 opacity-100'}`}>Keluar</span>
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <main data-pull-refresh-content className="min-w-0 flex-1 p-4 lg:p-8">
          {notice && (
            <StatusBanner message={notice.message} variant={notice.variant} onDismiss={() => setNotice(null)} floating />
          )}
          {section !== 'dashboard' && !sectionHasOwnBackButton && <button type="button" onClick={section === 'profile-settings' ? () => navigateSection('more') : returnToPreviousAdminMenu} className="mb-4 inline-flex min-h-10 items-center gap-2 rounded-xl border border-blue-100 bg-white px-3 text-sm font-bold text-blue-700 shadow-sm transition hover:border-blue-200 hover:bg-blue-50">
            <ArrowLeft className="h-4 w-4" /> Kembali
          </button>}

          {section === 'dashboard-switcher' && isAdmin && <DashboardSwitcherPage activeDashboard={activeDashboard} onSelect={switchDashboard} />}
          {section === 'dashboard' && (viewIsAdmin ? <Dashboard openMics={openMics} events={events} komika={komika} registrations={registrations} memberHistory={memberHistory} ticketOrders={ticketOrders} ticketOrdersUnavailable={ticketOrdersUnavailable} loading={loading} adminName={typeof user?.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim() ? user.user_metadata.full_name.trim() : user?.email?.split('@')[0] || 'Admin Penuh'} adminPhoto={typeof user?.user_metadata?.avatar_url === 'string' ? user.user_metadata.avatar_url : ''} onNavigate={navigateSection} /> : viewIsTicketAdmin ? <TicketAdminDashboard orders={ticketOrders} events={events} loading={loading} ordersUnavailable={ticketOrdersUnavailable} eventFilter={ticketDashboardEventId} setEventFilter={setTicketDashboardEventId} ticketSummary={ticketDashboardSummary} ticketSummaryLoading={ticketDashboardSummaryLoading} ticketSummaryError={ticketDashboardSummaryError} onNavigate={navigateSection} /> : viewIsQrScanner ? <QrScannerDashboard events={events} onNavigate={navigateSection} /> : <OperationalDashboard kind={viewIsOpenMicAdmin ? 'open-mic' : 'event'} openMics={openMics} registrations={registrations} events={events} eventPendingCounts={eventPendingCounts} ticketOrders={ticketOrders} loading={loading} onNavigate={navigateSection} />)}
          {section === 'account-management' && isAdmin && <AccountManagementLanding onNavigate={navigateSection} />}
          {section === 'ccs-schedule' && (isAdmin || isOpenMicAdmin) && <CcsScheduleAdminPage />}
          {section === 'open-mic' && <OpenMicManagement rows={openMics} registrations={registrations} loading={loading} showRegistrants={viewIsAdmin} onAdd={() => { setEditing(null); setModal('open-mic'); }} onEdit={(row) => { setEditing(row); setModal('open-mic'); }} onDelete={(id) => deleteRow('open_mics', id)} onTogglePublish={(id, val) => togglePublish('open_mics', id, val)} onViewRegistrants={(m) => router.navigate(`/admin/pendaftar/${m.id}`)} />}
          {section === 'open-mic-list' && <PolishedOpenMicRosterView mode="registrants" openMics={openMics} registrations={registrations} komika={komika} loading={loading} onReload={load} initialRegistrationId={router.query.get('notificationRegistrationId')} />}
          {section === 'open-mic-performers' && <PolishedOpenMicRosterView mode="performers" openMics={openMics} registrations={registrations} komika={komika} loading={loading} onReload={load} />}
          {section === 'registrants' && <RegistrantsView openMicId={registrantOpenMicId} komika={komika} onBack={() => router.navigate(isAdmin ? '/admin/open-mic' : '/admin/open-mic-list')} initialRegistrationId={router.query.get('notificationRegistrationId')} />}
          {section === 'event-participants' && <EventParticipantsView eventId={router.path.split('/').filter(Boolean)[2] ?? ''} onBack={() => router.navigate('/admin/events')} initialParticipantId={router.query.get('notificationParticipantId')} />}
          {section === 'events' && (isAdmin || isEventAdmin
            ? <EventManagement rows={events} loading={loading} pendingCounts={eventPendingCounts} canManageTickets={isAdmin} initialStatus={router.query.get('status') === 'completed' ? 'completed' : 'upcoming'} onAdd={() => { setEditing(null); setModal('event'); }} onEdit={(row) => { setEditing(row); setModal('event'); }} onManagePhotos={setDocumentationEvent} onDelete={(id) => deleteRow('events', id)} onTogglePublish={(id, val) => togglePublish('events', id, val)} onManageTickets={(row) => setTicketEvent(row)} onManagePartnerships={(row) => setPartnershipEvent(row)} onManageLineup={setLineupEvent} onViewParticipants={(row) => router.navigate(`/admin/event-pendaftar/${row.id}`)} />
            : <ScopedEventList events={events} loading={loading} onManageTickets={isTicketAdmin ? setTicketEvent : undefined} />)}
          {section === 'applications' && <ApplicationsView community={communityApplications} loading={loading} onNotice={notify} onReload={load} initialApplicationId={router.query.get('notificationApplicationId')} />}
          {section === 'open-mic-history' && <MemberOpenMicHistoryReview rows={memberHistory} komika={komika} onNotice={notify} onReload={load} />}
          {section === 'komika' && <KomikaManagement isAdmin={isAdmin} rows={komika} attendanceCounts={komikaAttendanceCounts} externalOpenMicCounts={komikaExternalOpenMicCounts} loading={loading} onReload={load} onNotice={notify} onAdd={() => { setEditing(null); setModal('komika'); }} onEdit={(row) => { setEditing(row); setModal('komika'); }} onDelete={(id) => deleteRow('komika', id)} />}
          {section === 'member-accounts' && <MemberAccountsPage komika={komika} onNotice={notify} onAssignmentsChanged={reloadEvaluatorAssignments} />}
          {section === 'admin-accounts' && (isAdmin || isEventAdmin) && <AdminAccountsPage onNotice={notify} creatorRole={isAdmin ? 'admin' : 'event_admin'} />}
          {section === 'profile-settings' && <AdminProfileSettingsPage onNotice={notify} />}
          {section === 'partners' && <PartnerManagement rows={partners} events={events} partnerships={eventPartnerships} loading={loading} onAdd={() => { setEditing(null); setModal('partner'); }} onEdit={(row) => { setEditing(row); setModal('partner'); }} onDelete={(id) => deleteRow('partners', id)} onToggleVisibility={updatePartnerVisibility} />}
          {section === 'evaluator' && <EvaluatorAssignmentView openMics={openMics} komika={komika} assignments={evaluatorAssignments} currentUserId={user?.id ?? null} onReload={load} onNotice={notify} />}
          {section === 'ticket-orders' && (isAdmin || isEventAdmin) && <TicketAudiencePage events={events} />}
          {section === 'ticket-orders' && (isAdmin || isTicketAdmin
            ? <TicketAdminOrdersPage orders={ticketOrders} events={events} loading={loading} onReload={load} initialOrderId={router.query.get('notificationOrderId')} />
            : !isEventAdmin && <TicketOrdersPage orders={ticketOrders} events={events} loading={loading} onStatusChange={updateTicketOrderStatus} onDelete={deleteTicketOrder} />)}
          {section === 'tickets' && (isAdmin || isTicketAdmin) && <TicketAdminTicketsPage />}
          {section === 'scan' && (isAdmin || isQrScanner) && <TicketQrScannerPage events={events} />}
          {section === 'payment-info' && (isAdmin || isTicketAdmin) && <TicketPaymentMethodsPage events={events} />}
          {section === 'ticket-fees' && (isAdmin || isTicketAdmin) && <TicketPricingPage events={events} initialTab="fees" />}
          {section === 'ticket-vouchers' && (isAdmin || isTicketAdmin) && <TicketPricingPage events={events} initialTab="vouchers" />}
          {section === 'ticket-gates' && (isAdmin || isTicketAdmin) && <TicketGateSettingsPage events={events} />}
          {section === 'ticket-report' && (isAdmin || isTicketAdmin) && <TicketSalesReportPage events={events} orders={ticketOrders} onReload={load} />}
          {section === 'check-in-report' && (isAdmin || isQrScanner) && <TicketCheckInReportPage />}
          {section === 'maintenance' && (isAdmin || isEventAdmin) && <TicketMaintenancePage events={events} />}
          {section === 'annual-recap' && isAdmin && <AnnualRecapAdminPage onNotice={notify} />}
          {section === 'home-ranking' && isAdmin && (
            <div className="space-y-4 pb-6 sm:space-y-6">
              <WorkspacePageHeader eyebrow="Menu Komunitas" title="Komika Terajin Open Mic" subtitle="Tinjau ranking tahun berjalan, lalu atur apakah ranking ditampilkan di Home publik." />
              <HomeOpenMicRanking
                adminPublished={Boolean(settings.home_open_mic_ranking_enabled)}
                publishing={savingHomeRankingVisibility}
                onPublicationChange={updateHomeRankingVisibility}
              />
            </div>
          )}
          {section === 'merch' && isAdmin && <MerchAdminPage settings={settings} onSaved={onSettingsUpdated} />}
          {section === 'proposals' && (isAdmin || isEventAdmin) && <EventProposalsAdminPage events={events} onNotice={notify} />}
          {section === 'time-queue' && <Suspense fallback={<div className="flex min-h-48 items-center justify-center text-sm text-slate-500">Memuat Time Queue...</div>}><TimeQueueAdminPage router={router} sessionId={router.path.split('/').filter(Boolean)[2] ?? null} /></Suspense>}
          {section === 'settings' && <SettingsPanel settings={settings} onSaved={load} onNotice={notify} />}
          {section === 'more' && <MorePage onNavigate={navigateSection} onSignOut={async () => { await signOut(); router.navigate('/admin/login'); }} ticketOrderUnreadCount={notificationCounts['ticket-orders']} applicationUnreadCount={notificationCounts.applications} isAdmin={viewIsAdmin} isOpenMicAdmin={viewIsOpenMicAdmin} isEventAdmin={viewIsEventAdmin} isTicketAdmin={viewIsTicketAdmin} isQrScanner={viewIsQrScanner} canSwitchDashboard={isAdmin} />}
        </main>
      </div>

      <footer className="mt-auto border-t border-slate-200 bg-white px-4 pt-2 pb-safe-nav lg:py-3 lg:pb-3">
        <AppCredit />
      </footer>

      <AnimatedBottomNav
        ariaLabel="Navigasi admin mobile"
        hideAt="lg"
        items={visibleBottomNav.map((item) => {
          const pendingEventCount = notificationCounts['event-participants'];
          const communityPendingCount = notificationCounts.applications;
          const moreUnreadCount = isAdmin
            ? communityPendingCount
            : 0;
          const menuBadgeCount = item.key === 'ticket-orders'
            ? notificationCounts['ticket-orders']
            : item.key === 'open-mic-list'
              ? pendingRegistrationCount
              : item.key === 'open-mic-history'
                ? pendingHistoryCount
                : item.key === 'events'
                  ? pendingEventCount
                  : item.key === 'applications'
                    ? communityPendingCount
                    : item.key === 'more' ? moreUnreadCount : 0;
          const isActive = item.key === 'dashboard'
            ? section === 'dashboard'
            : item.key === 'open-mic'
              ? section === 'open-mic' || section === 'registrants'
              : item.key === 'events'
                ? section === 'events' || section === 'event-participants'
                : item.key === 'komika'
                  ? section === 'komika'
                  : item.key === 'partners'
                    ? section === 'partners'
                      : item.key === 'account-management'
                        ? ['account-management', 'member-accounts', 'admin-accounts'].includes(section)
                        : item.key === 'more'
                          ? isMoreNavigationActive(section, viewIsAdmin, viewIsOpenMicAdmin, viewIsEventAdmin, viewIsTicketAdmin, viewIsQrScanner)
                          : section === item.key;
          return {
            id: item.key,
            label: item.label,
            compactLabel: COMPACT_BOTTOM_NAV_LABELS[item.key],
            icon: item.icon,
            active: isActive,
            onSelect: () => navigateSection(item.key),
            badge: menuBadgeCount > 0 ? menuBadgeCount : undefined,
          };
        })}
      />

      {/* Ticket Management Modal */}
      <TicketManagementModal event={ticketEvent} onClose={() => setTicketEvent(null)} onNotice={notify} />
      <EventPartnershipManagementModal event={partnershipEvent} partners={partners} partnerships={eventPartnerships} onClose={() => setPartnershipEvent(null)} onNotice={notify} onReload={load} />
      <EventLineupManagementModal event={lineupEvent} onClose={() => setLineupEvent(null)} />

      {/* Form Modal */}
      <EventDocumentationPhotosModal event={documentationEvent} onClose={() => setDocumentationEvent(null)} onNotice={notify} onSaved={async () => { setDocumentationEvent(null); await load(); }} />
      <AdminFormModal kind={modal} editing={editing} komika={komika} venueHistory={openMics} eventVenueHistory={events} saving={saving} onClose={() => setModal(null)} onSaving={setSaving} onNotice={notify} onPhotoSaved={load} onSaved={async () => { setModal(null); await load(); notify('Perubahan berhasil disimpan.', 'success'); }} />

    </div>
  );
}

function MemberOpenMicHistoryReview({ rows, komika, onNotice, onReload }: { rows: MemberOpenMicHistorySubmission[]; komika: Komika[]; onNotice: AdminNoticeHandler; onReload: () => Promise<void> }) {
  const [category, setCategory] = useState<'performance' | 'mc'>('performance');
  const categoryTabsRef = useRef<HTMLDivElement>(null);
  const [folder, setFolder] = useState<MemberOpenMicHistoryStatus>('pending');
  const [query, setQuery] = useState('');
  const [memberQuery, setMemberQuery] = useState('');
  const [selectedKomikaId, setSelectedKomikaId] = useState('');
  const [memberPickerOpen, setMemberPickerOpen] = useState(false);
  const [selected, setSelected] = useState<MemberOpenMicHistorySubmission | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const komikaById = useMemo(() => new Map(komika.map((item) => [item.id, item])), [komika]);
  const categoryRows = useMemo(() => rows.filter((row) => category === 'mc'
    ? row.activity_type === 'mc_internal' || row.activity_type === 'mc_external'
    : !row.activity_type || row.activity_type === 'performance'), [category, rows]);
  const categoryCounts = {
    performance: rows.filter((row) => !row.activity_type || row.activity_type === 'performance').length,
    mc: rows.filter((row) => row.activity_type === 'mc_internal' || row.activity_type === 'mc_external').length,
  };
  const komikaSubmissionCounts = useMemo(() => categoryRows.reduce<Record<string, number>>((result, row) => {
    result[row.komika_id] = (result[row.komika_id] ?? 0) + 1;
    return result;
  }, {}), [categoryRows]);
  const memberOptions = useMemo(() => komika
    .filter((member) => komikaSubmissionCounts[member.id])
    .filter((member) => `${member.stage_name} ${member.full_name}`.toLowerCase().includes(memberQuery.trim().toLowerCase()))
    .sort((first, second) => first.stage_name.localeCompare(second.stage_name, 'id')), [komika, komikaSubmissionCounts, memberQuery]);
  const folders: { key: MemberOpenMicHistoryStatus; label: string }[] = [{ key: 'pending', label: 'Menunggu' }, { key: 'approved', label: 'Disetujui' }, { key: 'rejected', label: 'Ditolak' }];
  const counts = folders.reduce<Record<string, number>>((result, item) => ({ ...result, [item.key]: categoryRows.filter((row) => row.status === item.key).length }), {});
  const filtered = categoryRows.filter((row) => {
    if (row.status !== folder) return false;
    if (selectedKomikaId && row.komika_id !== selectedKomikaId) return false;
    const member = komikaById.get(row.komika_id);
    const haystack = `${member?.stage_name ?? ''} ${member?.full_name ?? ''} ${row.title} ${row.organizer_name}`.toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  });

  function openDetail(row: MemberOpenMicHistorySubmission) {
    setSelected(row);
    setNote(row.admin_note ?? '');
  }

  async function updateStatus(status: MemberOpenMicHistoryStatus) {
    if (!selected || selected.status !== 'pending') return;
    setSaving(true);
    const { error } = await supabase.from('member_open_mic_history_submissions').update({
      status,
      admin_note: note.trim() || null,
      reviewed_by: (await supabase.auth.getUser()).data.user?.id ?? null,
      reviewed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }).eq('id', selected.id);
    setSaving(false);
    if (error) { onNotice('Status riwayat gagal diperbarui.', 'error'); return; }
    setSelected(null);
    onNotice(status === 'approved' ? 'Riwayat disetujui.' : 'Riwayat ditolak.', 'success');
    await onReload();
  }

  return (
    <div className="space-y-5">
      <WorkspacePageHeader title="Pengajuan Riwayat Member" subtitle="Pilih kategori pengajuan agar proses verifikasi lebih terorganisasi." />
      <div ref={categoryTabsRef} data-sliding-indicator-theme={category === 'mc' ? 'violet-700' : 'blue-600'} className="relative isolate grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-1.5" role="tablist" aria-label="Kategori pengajuan riwayat">
        <SlidingTabIndicator trackRef={categoryTabsRef} activeId={category} className={`rounded-xl shadow-sm ${category === 'mc' ? 'bg-violet-700' : 'bg-blue-600'}`} />
        <button type="button" data-sliding-tab="performance" className={`relative z-10 rounded-xl px-3 py-3 text-left transition ${category === 'performance' ? 'bg-transparent text-white shadow-none' : 'text-slate-600 hover:bg-slate-50'}`} role="tab" aria-selected={category === 'performance'} onClick={() => { setCategory('performance'); setSelectedKomikaId(''); setMemberQuery(''); }}><span className="block text-sm font-extrabold">Pengajuan Open Mic</span><span className={`mt-0.5 block text-xs ${category === 'performance' ? 'text-blue-100' : 'text-slate-500'}`}>{categoryCounts.performance} pengajuan</span></button>
        <button type="button" data-sliding-tab="mc" className={`relative z-10 rounded-xl px-3 py-3 text-left transition ${category === 'mc' ? 'bg-transparent text-white shadow-none' : 'text-slate-600 hover:bg-slate-50'}`} role="tab" aria-selected={category === 'mc'} onClick={() => { setCategory('mc'); setSelectedKomikaId(''); setMemberQuery(''); }}><span className="block text-sm font-extrabold">Pengajuan MC</span><span className={`mt-0.5 block text-xs ${category === 'mc' ? 'text-violet-100' : 'text-slate-500'}`}>{categoryCounts.mc} pengajuan</span></button>
      </div>
      <div className="grid grid-cols-3 gap-2">{folders.map((item) => <button key={item.key} onClick={() => setFolder(item.key)} className={`rounded-2xl border p-3 text-left transition ${folder === item.key ? 'border-blue-200 bg-blue-50 text-blue-700 shadow-sm' : 'border-slate-200 bg-white text-slate-600 hover:border-blue-100'}`}><span className="block text-xs font-semibold uppercase tracking-wide opacity-70">{item.label}</span><span className="mt-1 block text-2xl font-extrabold">{counts[item.key]}</span></button>)}</div>
      <div className="relative">
        <button type="button" onClick={() => setMemberPickerOpen((open) => !open)} className={`flex w-full items-center gap-3 rounded-2xl border bg-white px-3.5 py-3 text-left shadow-sm transition ${memberPickerOpen ? 'border-blue-400 ring-4 ring-blue-100' : 'border-slate-200 hover:border-blue-300'}`}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-sm font-black text-blue-700">{selectedKomikaId ? (komikaById.get(selectedKomikaId)?.stage_name?.charAt(0).toUpperCase() ?? 'K') : 'K'}</span>
          <span className="min-w-0 flex-1">{selectedKomikaId ? <><span className="block truncate text-sm font-bold text-slate-900">{komikaById.get(selectedKomikaId)?.stage_name}</span><span className="block text-xs text-slate-500">{komikaSubmissionCounts[selectedKomikaId]} pengajuan</span></> : <span className="text-sm font-semibold text-slate-500">Filter berdasarkan komika</span>}</span>
          {selectedKomikaId && <span onClick={(event) => { event.stopPropagation(); setSelectedKomikaId(''); setMemberQuery(''); }} className="rounded-lg px-2 py-1 text-xs font-bold text-slate-400 hover:bg-slate-100 hover:text-slate-700">Reset</span>}
          <ChevronDown className={`h-5 w-5 shrink-0 text-slate-400 transition ${memberPickerOpen ? 'rotate-180 text-blue-600' : ''}`} />
        </button>
        {memberPickerOpen && <div className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-[0_16px_40px_rgba(15,23,42,0.16)]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input autoFocus value={memberQuery} onChange={(event) => setMemberQuery(event.target.value)} placeholder="Cari nama komika..." className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />
          </div>
          <div className="mt-2 max-h-64 overflow-y-auto">
            <button type="button" onClick={() => { setSelectedKomikaId(''); setMemberPickerOpen(false); setMemberQuery(''); }} className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm transition hover:bg-blue-50 ${!selectedKomikaId ? 'bg-blue-50 text-blue-700' : 'text-slate-600'}`}><span className="font-semibold">Semua komika</span>{!selectedKomikaId && <Check className="h-4 w-4" />}</button>
            {memberOptions.map((member) => <button type="button" key={member.id} onClick={() => { setSelectedKomikaId(member.id); setMemberPickerOpen(false); setMemberQuery(''); }} className={`mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-blue-50 ${selectedKomikaId === member.id ? 'bg-blue-50' : ''}`}><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-black text-slate-600">{member.stage_name.charAt(0).toUpperCase()}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-slate-800">{member.stage_name}</span><span className="block truncate text-xs text-slate-500">{member.full_name} · {komikaSubmissionCounts[member.id]} pengajuan {category === 'mc' ? 'MC' : 'Open Mic'}</span></span>{selectedKomikaId === member.id && <Check className="h-4 w-4 text-blue-600" />}</button>)}
            {memberOptions.length === 0 && <p className="px-3 py-5 text-center text-sm text-slate-500">Komika tidak ditemukan.</p>}
          </div>
        </div>}
      </div>
      <div className="relative"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={category === 'mc' ? 'Cari member atau acara MC...' : 'Cari member, judul, atau penyelenggara...'} className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" /></div>
      <div className="space-y-3">
        {filtered.map((row) => {
          const member = komikaById.get(row.komika_id);
          const activityLabel = row.activity_type === 'mc_internal' ? 'MC Internal' : row.activity_type === 'mc_external' ? 'MC Eksternal' : 'Tampil Open Mic';
          return <button key={row.id} onClick={() => openDetail(row)} className="block w-full rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-slate-200/70 transition hover:ring-blue-200"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate font-bold text-slate-900">{row.title}</p><p className="mt-1 truncate text-sm text-slate-500">{member?.stage_name ?? 'Member'} · {row.organizer_name}</p><span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${row.activity_type === 'mc_internal' || row.activity_type === 'mc_external' ? 'bg-violet-50 text-violet-700' : 'bg-blue-50 text-blue-700'}`}>{activityLabel}</span></div><span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-600">{formatDate(row.event_date)}</span></div><p className="mt-3 line-clamp-2 text-sm text-slate-600">{row.venue}{row.city ? `, ${row.city}` : ''}{row.event_time ? ` · ${row.event_time}` : ''}</p></button>;
        })}
        {filtered.length === 0 && <AdminEmptyState title={`Belum ada pengajuan ${category === 'mc' ? 'MC' : 'Open Mic'} ${folders.find((item) => item.key === folder)?.label.toLowerCase()}.`} />}
      </div>
      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title={selected?.activity_type === 'mc_internal' || selected?.activity_type === 'mc_external' ? 'Detail Riwayat MC' : 'Detail Riwayat Open Mic'} size="lg">
        {selected && <div className="space-y-4 text-sm">
          <div className={`rounded-2xl bg-gradient-to-br p-4 text-white shadow-[0_10px_24px_rgba(37,99,235,0.18)] ${selected.status === 'rejected' ? 'from-red-700 via-red-600 to-rose-500' : 'from-blue-700 via-blue-600 to-sky-500'}`}>
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-blue-100">{selected.activity_type === 'mc_internal' ? 'Review MC Internal' : selected.activity_type === 'mc_external' ? 'Review MC Eksternal' : 'Review jam terbang member'}</p>
            <div className="mt-1 flex items-start justify-between gap-3"><div><h4 className="text-lg font-black">{komikaById.get(selected.komika_id)?.stage_name ?? selected.komika_id}</h4><p className="mt-0.5 text-xs text-blue-100">{selected.title} · {selected.organizer_name}</p></div><span className="rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-bold uppercase">{selected.status}</span></div>
          </div>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {[['Tanggal', formatDate(selected.event_date)], ...(selected.event_time ? [['Waktu', selected.event_time]] : []), ['Venue', selected.venue], ['Kota/Lokasi', selected.city || '-'], ['Dikirim', selected.created_at ? new Date(selected.created_at).toLocaleString('id-ID') : '-']].map(([label, value]) => <div key={label} className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2"><p className="text-[9px] font-bold uppercase tracking-wide text-slate-500">{label}</p><p className="mt-0.5 text-xs font-semibold leading-5 text-slate-700">{value}</p></div>)}
          </div>
          {selected.proof_url && <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50"><div className="flex items-center justify-between px-3 py-2"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">{selected.activity_type === 'mc_external' ? 'Bukti Dokumentasi' : 'Bukti Penampilan'}</p><a href={selected.proof_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:underline">Buka penuh <ExternalLink className="h-3.5 w-3.5" /></a></div><a href={selected.proof_url} target="_blank" rel="noreferrer" className="block max-h-64 bg-slate-100"><img src={selected.proof_url} alt={`Bukti ${selected.title}`} className="mx-auto max-h-64 w-full object-contain" /></a></div>}
          {selected.notes && <div className="rounded-xl bg-slate-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Catatan Member</p><p className="mt-1 whitespace-pre-wrap text-slate-700">{selected.notes}</p></div>}
          <div><label className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Catatan Admin <span className="font-normal normal-case text-slate-400">(opsional)</span></label><textarea value={note} onChange={(event) => setNote(event.target.value)} readOnly={selected.status !== 'pending'} rows={2} placeholder="Tambahkan catatan untuk member..." className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm outline-none read-only:bg-slate-50 read-only:text-slate-500 focus:border-blue-400 focus:ring-2 focus:ring-blue-100" /></div>
          {selected.status === 'pending' && <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3"><button disabled={saving} onClick={() => void updateStatus('rejected')} className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-bold text-red-700 disabled:opacity-50">Tolak</button><button disabled={saving} onClick={() => void updateStatus('approved')} className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm disabled:opacity-50">Setujui</button></div>}
        </div>}
      </Modal>
    </div>
  );
}

function ApplicationsView({ community, loading, onNotice, onReload, initialApplicationId }: { community: CommunityApplication[]; loading: boolean; onNotice: AdminNoticeHandler; onReload: () => Promise<void>; initialApplicationId?: string | null }) {
  const { confirm } = useAppDialog();
  const [folder, setFolder] = useState<ApplicationStatus>('pending');
  const [viewApplication, setViewApplication] = useState<CommunityApplication | null>(null);
  const [handledApplicationId, setHandledApplicationId] = useState<string | null>(null);

  useEffect(() => {
    if (!initialApplicationId || loading || handledApplicationId === initialApplicationId) return;
    setHandledApplicationId(initialApplicationId);
    const application = community.find((row) => row.id === initialApplicationId);
    if (!application) {
      onNotice('Pendaftar komunitas dari notifikasi sudah tidak tersedia atau tidak dapat diakses.', 'warning');
      return;
    }
    setFolder(application.status);
    setViewApplication(application);
  }, [community, handledApplicationId, initialApplicationId, loading, onNotice]);

  async function updateStatus(id: string, status: ApplicationStatus) {
    const { error } = await supabase.from('community_applications').update({ status, updated_at: new Date().toISOString() }).eq('id', id);
    if (error) { onNotice('Gagal mengubah status pendaftar.', 'error'); return; }
    setViewApplication((current) => current?.id === id ? { ...current, status } : current);
    onNotice('Status pendaftar diperbarui.', 'success');
    await onReload();
    setViewApplication((current) => current?.id === id ? { ...current, status } : current);
  }

  async function deleteApplication(application: CommunityApplication) {
    if (!await confirm(`Hapus pendaftar ${application.full_name}? Data ini tidak dapat dikembalikan.`, { title: 'Hapus Pendaftar?', destructive: true, confirmLabel: 'Ya, Hapus' })) return;
    const { error } = await supabase.from('community_applications').delete().eq('id', application.id);
    if (error) { onNotice('Pendaftar gagal dihapus.', 'error'); return; }
    setViewApplication(null);
    setViewApplication(null);
    onNotice('Pendaftar berhasil dihapus.', 'success');
    await onReload();
  }

  const rows = community.filter((application) => application.status === folder);
  const counts = { pending: community.filter((application) => application.status === 'pending').length, approved: community.filter((application) => application.status === 'approved').length, rejected: community.filter((application) => application.status === 'rejected').length };
  const folders: { key: ApplicationStatus; label: string }[] = [{ key: 'pending', label: 'Menunggu' }, { key: 'approved', label: 'Disetujui' }, { key: 'rejected', label: 'Ditolak' }];

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="rounded-2xl border border-blue-500 bg-gradient-to-br from-blue-700 via-blue-600 to-sky-500 px-3 py-2.5 text-white shadow-[0_6px_16px_rgba(37,99,235,0.16)] sm:px-4 sm:py-3">
        <p className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-blue-100">Menu Lainnya</p>
        <h1 className="mt-0.5 text-lg font-black leading-tight tracking-tight sm:text-xl">Gabung Komunitas</h1>
        <p className="mt-0.5 text-[11px] font-medium leading-4 text-blue-50 sm:text-xs">Kelola calon anggota komunitas.</p>
      </div>
      <div className="grid grid-cols-3 gap-2">{folders.map((item) => <button key={item.key} onClick={() => setFolder(item.key)} className={`rounded-2xl border p-3 text-left transition ${folder === item.key ? 'border-blue-200 bg-blue-50 text-blue-700 shadow-sm' : 'border-slate-200 bg-white text-slate-600 hover:border-blue-100'}`}><span className="block text-xs font-semibold uppercase tracking-wide opacity-70">{item.label}</span><span className="mt-1 block text-2xl font-extrabold">{counts[item.key]}</span></button>)}</div>
      <div className="space-y-2">
        {rows.map((row) => (
          <div key={row.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="grid grid-cols-2 gap-2 p-2.5 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_minmax(0,1.2fr)_auto] md:items-center md:gap-3 md:px-3.5 md:py-2">
              <div className="col-span-2 flex min-w-0 items-center justify-between gap-2 border-b border-slate-100 pb-2 md:col-span-1 md:border-0 md:pb-0">
              <div className="min-w-0">
                <p className="truncate text-[13px] font-extrabold leading-4 text-slate-900">{row.full_name}</p>
                <p className="mt-0.5 flex items-center gap-1 text-[10px] font-medium text-slate-500"><MapPin className="h-3 w-3 shrink-0 text-blue-600" />{row.city}</p>
              </div>
              <ApplicationStatusBadge status={row.status} />
              </div>
              <a href={buildCommunityWhatsAppLink(row)} target="_blank" rel="noopener noreferrer" className="flex min-w-0 items-center gap-2 rounded-lg bg-green-50 px-2 py-1.5 text-green-800 transition hover:bg-green-100" title={`WhatsApp ${row.full_name}`} aria-label={`WhatsApp ${row.full_name}`}>
                <WhatsAppIcon className="h-3.5 w-3.5 shrink-0 text-[#25D366]" />
                <span className="truncate text-[11px] font-bold">{row.whatsapp}</span>
              </a>
              <div className="flex min-w-0 items-center gap-1.5 rounded-lg bg-blue-50 px-2 py-1.5 text-blue-800" title={`Minat: ${row.interests.join(', ') || 'Belum diisi'}`}>
                <UserRound className="h-3.5 w-3.5 shrink-0 text-blue-700" />
                <div className="flex min-w-0 flex-wrap gap-1">
                  {row.interests.length > 0 ? row.interests.map((interest) => <span key={interest} className="truncate text-[11px] font-bold">{interest}</span>) : <span className="text-[11px] font-bold">Belum diisi</span>}
                </div>
              </div>
              <div className="col-span-2 flex justify-end gap-1.5 pt-0.5 md:col-span-1 md:pt-0">
                <button type="button" onClick={() => setViewApplication(row)} className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white transition hover:bg-slate-700" title="Lihat detail pendaftar" aria-label={`Lihat detail ${row.full_name}`}><Eye className="h-4 w-4" /></button>
                <a href={buildCommunityWhatsAppLink(row)} target="_blank" rel="noopener noreferrer" className="flex h-8 w-8 items-center justify-center rounded-lg bg-green-600 text-white transition hover:bg-green-700" title={`Hubungi ${row.full_name} via WhatsApp`} aria-label={`Hubungi ${row.full_name} via WhatsApp`}><WhatsAppIcon className="h-4 w-4" /></a>
              </div>
            </div>
          </div>
        ))}
        {rows.length === 0 && <AdminEmptyState title={`Belum ada pendaftar ${folders.find((item) => item.key === folder)?.label.toLowerCase()}.`} />}
      </div>
      <Modal open={Boolean(viewApplication)} onClose={() => setViewApplication(null)} title="Detail Pendaftar Komunitas" size="sm" mobilePresentation="bottom-sheet">
        {viewApplication && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-blue-100 bg-gradient-to-br from-blue-50 to-slate-50 p-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold text-slate-900">{viewApplication.full_name}</p>
                <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-slate-500"><MapPin className="h-3.5 w-3.5 shrink-0 text-blue-600" />{viewApplication.city}</p>
              </div>
              <ApplicationStatusBadge status={viewApplication.status} />
            </div>

            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">WhatsApp</span>
                <a href={buildCommunityContactWhatsAppLink(viewApplication)} target="_blank" rel="noopener noreferrer" className="text-right text-xs font-extrabold text-green-700 hover:text-green-800">{viewApplication.whatsapp}</a>
              </div>
              {viewApplication.instagram && <div className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Instagram</span>
                <a href={buildInstagramLink(viewApplication.instagram)} target="_blank" rel="noopener noreferrer" className="text-right text-xs font-bold text-blue-700 hover:text-blue-800">{viewApplication.instagram}</a>
              </div>}
              <div className="flex items-start justify-between gap-3 px-3 py-2">
                <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide text-slate-500">Minat</span>
                <div className="flex max-w-[75%] flex-wrap justify-end gap-1">
                  {viewApplication.interests.length > 0 ? viewApplication.interests.map((interest) => <span key={interest} className="inline-flex rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold leading-4 text-blue-700 ring-1 ring-inset ring-blue-100">{interest}</span>) : <span className="text-xs text-slate-500">Belum diisi</span>}
                </div>
              </div>
              {viewApplication.notes && <div className="space-y-1 px-4 py-3">
                <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-500">Catatan</span>
                <p className="text-xs leading-5 text-slate-700">{viewApplication.notes}</p>
              </div>}
            </div>

            <div className="space-y-2 border-t border-slate-200 pt-3">
              <a href={buildCommunityWhatsAppLink(viewApplication)} target="_blank" rel="noopener noreferrer" className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#16a34a] px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#15803d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500 focus-visible:ring-offset-2" aria-label="Konfirmasi via WhatsApp"><WhatsAppIcon className="h-4 w-4" /> Konfirmasi via WhatsApp</a>
              <div className="grid grid-cols-2 gap-2">
                {viewApplication.status !== 'rejected' && <button type="button" onClick={() => void updateStatus(viewApplication.id, 'rejected')} className="flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#dc2626] px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#b91c1c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2"><X className="h-4 w-4" /> Tolak</button>}
                {viewApplication.status !== 'approved' && <button type="button" onClick={() => void updateStatus(viewApplication.id, 'approved')} className="flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#2563eb] px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#1d4ed8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"><Check className="h-4 w-4" /> Setujui</button>}
              </div>
              {viewApplication.status !== 'pending' && <button type="button" onClick={() => void updateStatus(viewApplication.id, 'pending')} className="flex min-h-9 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-2"><Clock3 className="h-4 w-4" /> Kembalikan ke Pending</button>}
              <button type="button" onClick={() => void deleteApplication(viewApplication)} className="flex min-h-9 w-full items-center justify-center gap-2 rounded-lg border border-[#b91c1c] bg-white px-3 py-1.5 text-xs font-bold text-[#991b1b] transition hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-2"><Trash2 className="h-4 w-4" /> Hapus Pendaftar</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function ApplicationStatusBadge({ status }: { status: ApplicationStatus }) {
  const styles = status === 'pending'
    ? 'bg-amber-100 text-amber-800 ring-amber-200'
    : status === 'approved'
      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
      : 'bg-red-50 text-red-700 ring-red-200';
  const label = status === 'pending' ? 'Menunggu Konfirmasi' : status === 'approved' ? 'Disetujui' : 'Ditolak';
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-1 text-[10px] font-semibold leading-4 ring-1 ring-inset ${styles}`}>{label}</span>;
}

function SummaryDashboardCard({ title, icon: Icon, onInfo, children }: { title: string; icon: typeof BarChart3; onInfo: () => void; children: React.ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col rounded-[18px] border border-blue-800 bg-gradient-to-br from-blue-700 to-blue-800 p-3 text-white shadow-[0_6px_16px_rgba(29,78,216,0.2)] sm:p-3.5">
      <div className="mb-2 flex min-w-0 items-center gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/30 bg-white/15 text-white shadow-sm"><Icon className="h-4 w-4" /></span>
        <h2 className="min-w-0 flex-1 text-[15px] font-extrabold leading-tight text-white sm:text-base">{title}</h2>
        <button
          type="button"
          onClick={onInfo}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-blue-100 transition hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          aria-label={`Informasi ${title}`}
          title={`Informasi ${title}`}
        >
          <Info className="h-4 w-4" />
        </button>
      </div>
      {children}
    </section>
  );
}

function getTicketOrderFeeAmount(order: TicketOrder): number {
  if (typeof order.additional_fee_amount === 'number' && Number.isFinite(order.additional_fee_amount)) {
    return Math.max(0, order.additional_fee_amount);
  }
  const breakdown = order.price_breakdown;
  const recordedAmount = breakdown?.additional_fee_amount;
  if (typeof recordedAmount === 'number' && Number.isFinite(recordedAmount)) return Math.max(0, recordedAmount);
  if (!Array.isArray(breakdown?.fees)) return 0;
  return breakdown.fees.reduce((total, fee) => {
    if (!fee || typeof fee !== 'object') return total;
    const amount = (fee as Record<string, unknown>).amount;
    return typeof amount === 'number' && Number.isFinite(amount) && amount > 0 ? total + amount : total;
  }, 0);
}

function Dashboard({ openMics, events, komika, registrations, memberHistory, ticketOrders, ticketOrdersUnavailable, loading, adminName, adminPhoto, onNavigate }: { openMics: OpenMic[]; events: EventItem[]; komika: Komika[]; registrations: OpenMicRegistration[]; memberHistory: MemberOpenMicHistorySubmission[]; ticketOrders: TicketOrder[]; ticketOrdersUnavailable: boolean; loading: boolean; adminName: string; adminPhoto: string; onNavigate: (section: Section) => void }) {
  const { settings } = useSiteSettings();
  type ExternalActivityRow = { name: string; count: number; firstRegisteredAt?: string | null; whatsapp?: string | null; communities?: string[]; instagramHandles?: string[] };
  type RankingSnapshot = Record<string, number>;
  type RankingMovement = 'up' | 'down' | 'same' | 'new';
  const earlierTimestamp = (first: string | null | undefined, second: string | null | undefined) => {
    if (!first) return second ?? null;
    if (!second) return first;
    return first < second ? first : second;
  };
  const compareRegistrationTime = (first: string | null | undefined, second: string | null | undefined) => {
    if (!first && !second) return 0;
    if (!first) return 1;
    if (!second) return -1;
    return first.localeCompare(second);
  };
  const rankingRewardWhatsAppLink = (phone: string | null | undefined, name: string, rank: number, count: number) => {
    if (!phone || !normalizeWhatsappNumber(phone)) return null;
    const message = `Halo, *${name}*! 👋\n\nSelamat! 🎉 Kamu berhasil meraih *Ranking ${rank}* dengan total *${count} kali Open Mic* di Standupindo Cilegon pada season *${rankingSeasonYear}*.\n\nTerima kasih sudah terus menjadi bagian dari perjalanan dan perkembangan komunitas Standupindo Cilegon.\n\nSebagai bentuk apresiasi atas konsistensi dan partisipasimu, kamu berhak mendapatkan reward dari Standupindo Cilegon.\n\nSilakan balas pesan ini untuk informasi lebih lanjut mengenai reward yang bisa kamu dapatkan, ya!\n\nTerus berkarya dan sampai jumpa di panggung berikutnya! 🎤`;
    return waLink(phone, message);
  };
  const memberJoinTime = (member: Komika) => {
    const joinedAt = member.joined_at?.trim();
    if (joinedAt) {
      const dayMonthYear = joinedAt.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      if (dayMonthYear) {
        const day = Number(dayMonthYear[1]);
        const month = Number(dayMonthYear[2]);
        const year = Number(dayMonthYear[3]);
        const parsedDate = new Date(0);
        parsedDate.setUTCFullYear(year, month - 1, day);
        parsedDate.setUTCHours(0, 0, 0, 0);
        if (parsedDate.getUTCFullYear() === year && parsedDate.getUTCMonth() === month - 1 && parsedDate.getUTCDate() === day) return parsedDate.getTime();
      } else {
        const parsedDate = Date.parse(joinedAt);
        if (Number.isFinite(parsedDate)) return parsedDate;
      }

      const monthNames: Record<string, number> = {
        januari: 0, jan: 0, january: 0,
        februari: 1, feb: 1, february: 1,
        maret: 2, mar: 2, march: 2,
        april: 3, apr: 3,
        mei: 4, may: 4,
        juni: 5, jun: 5, june: 5,
        juli: 6, jul: 6, july: 6,
        agustus: 7, agu: 7, agt: 7, august: 7, aug: 7,
        september: 8, sep: 8,
        oktober: 9, okt: 9, october: 9, oct: 9,
        november: 10, nov: 10,
        desember: 11, des: 11, december: 11, dec: 11,
      };
      const monthYear = joinedAt.toLocaleLowerCase('id-ID').match(/^([a-z.]+)\s+(\d{4})$/);
      const month = monthYear ? monthNames[monthYear[1].replace(/\.$/, '')] : undefined;
      if (month !== undefined && monthYear) return Date.UTC(Number(monthYear[2]), month, 1);
    }

    const createdAt = Date.parse(member.created_at);
    return Number.isFinite(createdAt) ? createdAt : null;
  };
  const compareMemberTenure = (first: Komika, second: Komika) => {
    const firstJoinedAt = memberJoinTime(first);
    const secondJoinedAt = memberJoinTime(second);
    if (firstJoinedAt === null && secondJoinedAt === null) return 0;
    if (firstJoinedAt === null) return 1;
    if (secondJoinedAt === null) return -1;
    return firstJoinedAt - secondJoinedAt;
  };
  const rankingSeasonYear = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', year: 'numeric' }).format(new Date()));
  const rankingSnapshotKey = `standupindo-admin-open-mic-ranking-snapshot-${rankingSeasonYear}`;
  const readRankingSnapshot = (): Record<string, RankingSnapshot> => {
    try {
      const raw = window.localStorage.getItem(rankingSnapshotKey);
      if (!raw) return {};
      const parsed: unknown = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed as Record<string, RankingSnapshot> : {};
    } catch (snapshotError) {
      console.warn('Snapshot ranking tidak dapat dibaca.', snapshotError);
      return {};
    }
  };
  const [previousRankings] = useState<Record<string, RankingSnapshot>>(readRankingSnapshot);
  const [info, setInfo] = useState<{ title: string; description: string[] } | null>(null);
  const openMicStatuses = openMics.map((item) => getOpenMicStatus(item.status, item.date));
  const eventStatuses = events.map((item) => getEventStatus(item.status, item.date));
  const countStatus = (statuses: Array<'upcoming' | 'completed' | 'cancelled'>, status: 'upcoming' | 'completed' | 'cancelled') => statuses.filter((item) => item === status).length;
  const activeKomikaCount = komika.filter((item) => item.status === 'active').length;
  const inactiveKomikaCount = komika.filter((item) => item.status === 'archived').length;
  const openMicDateById = new Map(openMics.map((openMic) => [openMic.id, openMic.date]));
  const seasonRegistrations = registrations.filter((registration) =>
    registration.status === 'confirmed'
    && registration.attendance_status === 'attended'
    && openMicDateById.get(registration.open_mic_id)?.slice(0, 4) === String(rankingSeasonYear));
  const seasonMemberHistory = memberHistory.filter((submission) =>
    submission.status === 'approved'
    && (!submission.activity_type || submission.activity_type === 'performance')
    && submission.event_date?.slice(0, 4) === String(rankingSeasonYear));
  const activeMemberOpenMicCounts = komika
    .filter((member) => member.status === 'active')
    .map((member) => {
      const memberRegistrations = seasonRegistrations.filter((registration) => registration.komika_id === member.id);
      const memberPerformances = seasonMemberHistory.filter((submission) => submission.komika_id === member.id);
      const firstRegisteredAt = [...memberRegistrations.map((registration) => registration.created_at), ...memberPerformances.map((submission) => submission.created_at)]
        .reduce<string | null>((earliest, timestamp) => earlierTimestamp(earliest, timestamp), null);
      return { member, count: memberRegistrations.length + memberPerformances.length, firstRegisteredAt };
    });
  const mostActiveMembersRanking = [...activeMemberOpenMicCounts]
    .sort((first, second) => second.count - first.count
      || compareRegistrationTime(first.firstRegisteredAt, second.firstRegisteredAt)
      || first.member.stage_name.localeCompare(second.member.stage_name, 'id', { sensitivity: 'base' }));
  const mostActiveMembers = mostActiveMembersRanking.slice(0, 5);
  const leastActiveMembersRanking = [...activeMemberOpenMicCounts]
    .sort((first, second) => first.count - second.count
      || compareMemberTenure(first.member, second.member)
      || first.member.stage_name.localeCompare(second.member.stage_name, 'id', { sensitivity: 'base' }))
  const leastActiveMembers = leastActiveMembersRanking.slice(0, 5);
  const mostActiveRanks = Object.fromEntries(mostActiveMembersRanking.map(({ member }, index) => [member.id, index + 1]));
  const leastActiveRanks = Object.fromEntries(leastActiveMembersRanking.map(({ member }, index) => [member.id, index + 1]));
  const attendedRegistrations = seasonRegistrations;
  const topExternalCommunities: ExternalActivityRow[] = Object.values(attendedRegistrations.reduce<Record<string, ExternalActivityRow>>((counts, registration) => {
    const name = registration.community?.trim();
    if (!name || name.toLocaleLowerCase('id') === 'standupindo cilegon') return counts;
    const key = name.toLocaleLowerCase('id');
    const current = counts[key] ?? { name, count: 0, firstRegisteredAt: null };
    current.count += 1;
    current.firstRegisteredAt = earlierTimestamp(current.firstRegisteredAt, registration.created_at);
    counts[key] = current;
    return counts;
  }, {}))
    .sort((first, second) => second.count - first.count
      || compareRegistrationTime(first.firstRegisteredAt, second.firstRegisteredAt)
      || first.name.localeCompare(second.name, 'id', { sensitivity: 'base' }))
    .slice(0, 3);
  const topExternalComedians: ExternalActivityRow[] = Object.values(attendedRegistrations
    .filter((registration) => !registration.komika_id)
    .reduce<Record<string, ExternalActivityRow>>((counts, registration) => {
      const name = registration.stage_name.trim();
      if (!name) return counts;
      const key = name.toLocaleLowerCase('id');
      const current = counts[key] ?? { name, count: 0, firstRegisteredAt: null, communities: [], instagramHandles: [] };
      current.communities ??= [];
      current.instagramHandles ??= [];
      if (!current.firstRegisteredAt || registration.created_at < current.firstRegisteredAt) {
        current.firstRegisteredAt = registration.created_at;
        current.whatsapp = registration.whatsapp;
      } else if (!current.whatsapp && registration.whatsapp) {
        current.whatsapp = registration.whatsapp;
      }
      const community = registration.community?.trim();
      if (community && !current.communities.some((item) => item.toLocaleLowerCase('id') === community.toLocaleLowerCase('id'))) {
        current.communities.push(community);
      }
      const instagramHandle = formatInstagramHandle(registration.instagram ?? '');
      if (/^@[a-z0-9._]{1,30}$/i.test(instagramHandle)
        && !current.instagramHandles.some((item) => item.toLocaleLowerCase('id') === instagramHandle.toLocaleLowerCase('id'))) {
        current.instagramHandles.push(instagramHandle);
      }
      current.count += 1;
      counts[key] = current;
      return counts;
    }, {}))
    .sort((first, second) => second.count - first.count
      || compareRegistrationTime(first.firstRegisteredAt, second.firstRegisteredAt)
      || first.name.localeCompare(second.name, 'id', { sensitivity: 'base' }))
    .slice(0, 3);
  const recognizedTicketOrders = ticketOrders.filter((order) => order.status === 'Lunas'
    && order.order_type !== 'free_pass'
    && order.sale_channel !== 'free_pass'
    && ((order.sale_channel !== 'ots' && order.sale_channel !== 'community') || order.ots_payment_status !== 'pending'));
  const soldTicketCount = recognizedTicketOrders.reduce((total, order) => total + order.quantity, 0);
  const netTicketRevenue = recognizedTicketOrders.reduce((total, order) => total
    + Math.max(0, order.total_price - getTicketOrderFeeAmount(order)), 0);
  const externalRankingSections: Array<{ title: string; subtitle: string; rows: ExternalActivityRow[]; icon: React.ReactNode; color: 'indigo' | 'blue' }> = [
    { title: 'Komunitas Teraktif', subtitle: 'Komunitas lain paling sering tampil', rows: topExternalCommunities, icon: <Building2 className="h-4 w-4" />, color: 'indigo' },
    { title: 'Komika Non-member', subtitle: 'Komika luar paling sering tampil', rows: topExternalComedians, icon: <UserRound className="h-4 w-4" />, color: 'blue' },
  ];
  const currentRankings = useMemo<Record<string, RankingSnapshot>>(() => ({
    mostActiveMembers: mostActiveRanks,
    leastActiveMembers: leastActiveRanks,
    externalCommunities: Object.fromEntries(topExternalCommunities.map(({ name }, index) => [name.toLocaleLowerCase('id'), index + 1])),
    externalComedians: Object.fromEntries(topExternalComedians.map(({ name }, index) => [name.toLocaleLowerCase('id'), index + 1])),
  }), [leastActiveRanks, mostActiveRanks, topExternalComedians, topExternalCommunities]);
  useEffect(() => {
    if (loading) return;
    try {
      window.localStorage.setItem(rankingSnapshotKey, JSON.stringify(currentRankings));
    } catch (snapshotError) {
      console.warn('Snapshot ranking tidak dapat disimpan.', snapshotError);
    }
  }, [currentRankings, loading, rankingSnapshotKey]);
  const getRankingMovement = (ranking: string, id: string): RankingMovement => {
    const previousRank = previousRankings[ranking]?.[id];
    const currentRank = currentRankings[ranking]?.[id];
    if (!previousRank || !currentRank) return 'new';
    if (currentRank < previousRank) return 'up';
    if (currentRank > previousRank) return 'down';
    return 'same';
  };
  const RankingMovementIndicator = ({ ranking, id }: { ranking: string; id: string }) => {
    const movement = getRankingMovement(ranking, id);
    if (movement === 'new') return <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[8px] font-bold text-slate-500">BARU</span>;
    if (movement === 'same') return <Minus className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-label="Peringkat tetap" />;
    const previousRank = previousRankings[ranking]?.[id] ?? 0;
    const currentRank = currentRankings[ranking]?.[id] ?? 0;
    const distance = Math.abs(previousRank - currentRank);
    return movement === 'up'
      ? <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] font-extrabold text-emerald-600" aria-label={`Naik ${distance} peringkat`}><ArrowUp className="h-3.5 w-3.5" />{distance}</span>
      : <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] font-extrabold text-red-600" aria-label={`Turun ${distance} peringkat`}><ArrowDown className="h-3.5 w-3.5" />{distance}</span>;
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      <section className="relative isolate min-h-[132px] overflow-hidden rounded-2xl border border-[#5278bd] bg-gradient-to-r from-[#23447f] via-[#315b9b] to-[#477fc0] text-white shadow-[0_10px_26px_rgba(35,68,127,0.2)] sm:min-h-[152px]">
        {adminPhoto
          ? <img src={adminPhoto} alt={`Foto profil ${adminName}`} className="absolute right-0 top-[8%] h-[84%] w-[38%] object-cover object-top [mask-image:linear-gradient(90deg,transparent_0%,black_32%,black_100%),linear-gradient(180deg,transparent_0%,black_12%,black_88%,transparent_100%)] [mask-composite:intersect] [-webkit-mask-image:linear-gradient(90deg,transparent_0%,black_32%,black_100%),linear-gradient(180deg,transparent_0%,black_12%,black_88%,transparent_100%)] [-webkit-mask-composite:source-in] sm:inset-y-0 sm:top-0 sm:h-full sm:w-[40%] sm:[mask-image:linear-gradient(90deg,transparent_0%,black_28%,black_100%)] sm:[-webkit-mask-image:linear-gradient(90deg,transparent_0%,black_28%,black_100%)]" />
          : <div className="absolute inset-y-0 right-0 flex w-[34%] items-center justify-center text-blue-100/35 sm:w-[40%]"><UserRound className="h-20 w-20 sm:h-24 sm:w-24" /></div>}
        <div className="absolute inset-0 bg-[linear-gradient(90deg,#23447f_0%,rgba(49,91,155,0.97)_48%,rgba(49,91,155,0.78)_68%,rgba(49,91,155,0.24)_86%,transparent_100%)]" />
        {adminPhoto && <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 z-[1] w-[38%] bg-[linear-gradient(180deg,rgba(35,68,127,0.52)_0%,rgba(35,68,127,0.12)_24%,transparent_50%,rgba(35,68,127,0.64)_100%)] sm:w-[40%]" />}
        <div className="relative z-10 flex max-w-[74%] flex-col justify-center p-4 sm:max-w-[66%] sm:p-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-100 sm:text-xs">Admin Penuh / Superadmin</p>
          <h2 className="mt-1 flex min-w-0 items-center gap-1.5 truncate text-xl font-black leading-tight sm:text-2xl"><Crown className="h-5 w-5 shrink-0 fill-amber-300 text-amber-100 sm:h-6 sm:w-6" aria-hidden="true" />{adminName}</h2>
          <p className="mt-0.5 max-w-full truncate text-[10px] font-semibold text-blue-50 sm:text-xs">{settings.site_name}</p>
          <div className="mt-3 border-t border-white/25 pt-2.5">
            <p className="text-xs font-extrabold leading-snug text-white sm:text-sm">Selamat datang kembali, Yang Mulia!</p>
            <p className="mt-1.5 text-[10px] font-medium leading-relaxed text-blue-50 sm:text-xs">
              Sang Pemegang Kendali Tertinggi Standupindo Cilegon, Maharaja Agung Dunia Komedi, Penguasa Mutlak Dasbor Organisasi, serta Pemegang Hak Istimewa atas segala keputusan penting.
            </p>
            <p className="mt-1.5 text-[10px] font-bold text-white sm:text-xs">Seluruh sistem siap menerima titah Anda.</p>
          </div>
        </div>
      </section>
      <section aria-labelledby="admin-main-menu-title">
        <h2 id="admin-main-menu-title" className="mb-1.5 text-sm font-extrabold text-slate-900">Menu Utama</h2>
        <div className="grid grid-cols-3 gap-2">
          {([
            { label: 'Komika', section: 'komika' as const, icon: Users },
            { label: 'Akun', section: 'account-management' as const, icon: ShieldPlus },
            { label: 'Partner', section: 'partners' as const, icon: Handshake },
            { label: 'Annual Recap', section: 'annual-recap' as const, icon: BarChart3 },
            { label: 'Gabung Komunitas', section: 'applications' as const, icon: UserPlus },
            { label: 'Settings', section: 'settings' as const, icon: Settings },
          ]).map(({ label, section, icon: Icon }) => (
            <button key={section} type="button" onClick={() => onNavigate(section)} className="group flex min-h-[76px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-xl border border-blue-100 bg-white px-1.5 py-2 text-center text-slate-800 shadow-[0_4px_10px_rgba(37,99,235,0.07)] transition duration-200 hover:-translate-y-0.5 hover:border-blue-300 hover:bg-blue-50/50 hover:shadow-[0_8px_16px_rgba(37,99,235,0.13)] active:translate-y-0 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-[0_3px_8px_rgba(37,99,235,0.28)] ring-2 ring-blue-100 transition duration-200 group-hover:scale-105 group-hover:ring-blue-200"><Icon className="h-5 w-5" /></span>
              <span className="max-w-full text-[10px] font-bold leading-tight transition-colors group-hover:text-blue-800 sm:text-[11px]">{label}</span>
            </button>
          ))}
        </div>
      </section>
      <section aria-labelledby="admin-summary-title">
        <h1 id="admin-summary-title" className="mb-1.5 text-sm font-extrabold text-slate-900">Ringkasan</h1>
        <div className="grid grid-cols-2 items-stretch gap-2 sm:gap-3">
        <SummaryDashboardCard title="Open Mic" icon={Mic} onInfo={() => setInfo({
          title: 'Ringkasan Open Mic',
          description: ['Total Open Mic menghitung seluruh jadwal yang tercatat.', 'Selesai, Mendatang, dan Batal mengikuti status Open Mic dan tanggal jadwal.'],
        })}>
          <div>
            <div className="flex items-end justify-between border-b border-white/25 pb-2">
              <span className="text-[11px] font-semibold text-blue-100">Total Open Mic</span>
              {loading ? <div className="h-7 w-8 skeleton !bg-white/20" /> : <span className="text-2xl font-black leading-none text-white">{openMics.length}</span>}
            </div>
            <div className="grid grid-cols-3 gap-1 pt-2">
              {([
                ['Selesai', countStatus(openMicStatuses, 'completed')],
                ['Mendatang', countStatus(openMicStatuses, 'upcoming')],
                ['Batal', countStatus(openMicStatuses, 'cancelled')],
              ] as const).map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <p className="truncate text-[10px] font-semibold text-blue-100 sm:text-[11px]">{label}</p>
                  {loading ? <div className="mt-1 h-4 w-5 skeleton !bg-white/20" /> : <p className="mt-0.5 text-[15px] font-extrabold leading-none text-white">{value}</p>}
                </div>
              ))}
            </div>
          </div>
        </SummaryDashboardCard>

        <SummaryDashboardCard title="Event" icon={CalendarDays} onInfo={() => setInfo({
          title: 'Ringkasan Event',
          description: ['Total Event menghitung seluruh event yang tercatat.', 'Selesai, Mendatang, dan Batal mengikuti status Event dan tanggal event.'],
        })}>
          <div>
            <div className="flex items-end justify-between border-b border-white/25 pb-2">
              <span className="text-[11px] font-semibold text-blue-100">Total Event</span>
              {loading ? <div className="h-7 w-8 skeleton !bg-white/20" /> : <span className="text-2xl font-black leading-none text-white">{events.length}</span>}
            </div>
            <div className="grid grid-cols-3 gap-1 pt-2">
              {([
                ['Selesai', countStatus(eventStatuses, 'completed')],
                ['Mendatang', countStatus(eventStatuses, 'upcoming')],
                ['Batal', countStatus(eventStatuses, 'cancelled')],
              ] as const).map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <p className="truncate text-[10px] font-semibold text-blue-100 sm:text-[11px]">{label}</p>
                  {loading ? <div className="mt-1 h-4 w-5 skeleton !bg-white/20" /> : <p className="mt-0.5 text-[15px] font-extrabold leading-none text-white">{value}</p>}
                </div>
              ))}
            </div>
          </div>
        </SummaryDashboardCard>

        <SummaryDashboardCard title="Tiket" icon={TicketIcon} onInfo={() => setInfo({
          title: 'Ringkasan Tiket',
          description: [
            'Total tiket terjual menjumlahkan kuantitas order Lunas dan OTS terkonfirmasi. Free Pass serta pembayaran yang masih menunggu tidak dihitung.',
            'Pendapatan bersih dihitung dari total pembayaran order dikurangi pajak dan biaya tambahan yang tercatat di order.',
            'Potongan payment gateway atau biaya lain yang tidak tersimpan di rincian order tidak dapat dikurangkan.',
          ],
        })}>
          <div>
            <div className="flex items-end justify-between border-b border-white/25 pb-2">
              <span className="text-[11px] font-semibold text-blue-100">Total Tiket Terjual</span>
              {loading ? <div className="h-7 w-8 skeleton !bg-white/20" /> : <span className="text-2xl font-black leading-none text-white">{ticketOrdersUnavailable ? '—' : soldTicketCount}</span>}
            </div>
            <div className="mt-2 border-t border-white/25 pt-2">
              <span className="block text-[11px] font-semibold leading-4 text-blue-100">Pendapatan Bersih</span>
              {loading ? <div className="mt-1 h-5 w-24 skeleton !bg-white/20" /> : <span className={`mt-0.5 block max-w-full text-[clamp(0.875rem,4vw,1.125rem)] font-black leading-tight tabular-nums text-left [overflow-wrap:anywhere] ${ticketOrdersUnavailable ? 'text-blue-200' : 'text-white'}`}>{ticketOrdersUnavailable ? '—' : formatPrice(netTicketRevenue)}</span>}
            </div>
          </div>
        </SummaryDashboardCard>

        <SummaryDashboardCard title="Komunitas" icon={Users} onInfo={() => setInfo({
          title: 'Ringkasan Komunitas',
          description: ['Total Komika menghitung seluruh profil Komika, termasuk yang diarsipkan.', 'Komika Aktif dan Komika Nonaktif dihitung berdasarkan status profil.'],
        })}>
          <div>
            <div className="flex items-end justify-between border-b border-white/25 pb-2">
              <span className="text-[11px] font-semibold text-blue-100">Total Komika</span>
              {loading ? <div className="h-7 w-8 skeleton !bg-white/20" /> : <span className="text-2xl font-black leading-none text-white">{komika.length}</span>}
            </div>
            <div className="grid grid-cols-2 gap-1 pt-2">
              {([
                ['Komika Aktif', activeKomikaCount],
                ['Komika Nonaktif', inactiveKomikaCount],
              ] as const).map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <p className="truncate text-[10px] font-semibold text-blue-100 sm:text-[11px]">{label}</p>
                  {loading ? <div className="mt-1 h-4 w-5 skeleton !bg-white/20" /> : <p className="mt-0.5 text-[15px] font-extrabold leading-none text-white">{value}</p>}
                </div>
              ))}
            </div>
          </div>
        </SummaryDashboardCard>
        </div>
      </section>
      <section aria-labelledby="admin-open-mic-activity-title" className="space-y-3">
        {loading ? (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_4px_14px_rgba(15,23,42,0.07)]">
            <div className="h-16 skeleton !rounded-none" />
            <div className="grid gap-3 p-3 sm:grid-cols-2 sm:p-4"><div className="h-40 skeleton" /><div className="h-40 skeleton" /></div>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_4px_14px_rgba(15,23,42,0.07)]">
            <div className="flex items-start gap-2.5 bg-blue-700 px-3.5 py-3 text-white sm:px-4">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20"><Mic className="h-4 w-4" /></span>
              <div className="min-w-0">
                <h2 id="admin-open-mic-activity-title" className="text-xs font-extrabold sm:text-sm">Aktivitas Open Mic Anggota</h2>
                <p className="mt-0.5 text-[10px] leading-4 text-white/85 sm:text-[11px]">Musim {rankingSeasonYear} · penampilan internal + eksternal yang disetujui.</p>
              </div>
            </div>
            {activeMemberOpenMicCounts.length === 0 ? (
              <p className="p-4 text-sm text-slate-500">Belum ada anggota aktif.</p>
            ) : (
              <div className="grid gap-3 p-3 sm:grid-cols-2 sm:gap-4 sm:p-4">
          {([
            { title: 'Paling Aktif', rows: mostActiveMembers, color: 'blue' },
            { title: 'Perlu Didorong', rows: leastActiveMembers, color: 'slate' },
          ] as const).map(({ title, rows, color }) => (
            <div key={title} className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_2px_8px_rgba(15,23,42,0.05)]">
              <div className={`flex items-center justify-between gap-2 px-4 py-3 text-white ${color === 'blue' ? 'bg-blue-700' : 'bg-slate-700'}`}>
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white ring-1 ring-white/20">
                    {color === 'blue' ? <BarChart3 className="h-4 w-4" /> : <Users className="h-4 w-4" />}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-xs font-extrabold">{title}</h3>
                    <p className="mt-0.5 text-[10px] font-medium text-white/85">{color === 'blue' ? 'Panggung paling sering' : 'Penampilan paling sedikit'}</p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full border border-white/30 bg-black/10 px-2 py-1 text-[9px] font-extrabold uppercase tracking-wide text-white">Top 5</span>
              </div>
              <ol className="divide-y divide-slate-100 px-3">
                {rows.map(({ member, count }, index) => (
                  <li key={member.id} className={`flex items-center gap-3 px-1.5 py-2.5 ${index === 0 ? color === 'blue' ? 'rounded-lg bg-blue-50' : 'rounded-lg bg-slate-50' : ''}`}>
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${index === 0 ? 'bg-blue-700 text-white' : index === 1 ? 'bg-slate-500 text-white' : index === 2 ? 'bg-slate-300 text-slate-800' : 'bg-slate-100 text-slate-600'}`}>{index + 1}</span>
                    <RankingMovementIndicator ranking={color === 'blue' ? 'mostActiveMembers' : 'leastActiveMembers'} id={member.id} />
                    <span className="min-w-0 flex-1 truncate text-sm font-bold text-slate-800">{member.stage_name}</span>
                    {color === 'blue' && index < 3 && rankingRewardWhatsAppLink(member.whatsapp, member.stage_name, index + 1, count) && (
                      <a
                        href={rankingRewardWhatsAppLink(member.whatsapp, member.stage_name, index + 1, count) ?? undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-green-100 text-green-700 transition hover:bg-green-200"
                        aria-label={`Hubungi ${member.stage_name} melalui WhatsApp`}
                        title={`Kirim apresiasi ranking ${index + 1} via WhatsApp`}
                      >
                        <WhatsAppIcon className="h-4 w-4" />
                      </a>
                    )}
                    <span className="shrink-0 rounded-xl bg-blue-50 px-2.5 py-1.5 text-right text-blue-900 ring-1 ring-inset ring-blue-100">
                      <span className="block text-xs font-extrabold leading-none tabular-nums">{count}x</span>
                      <span className="mt-1 block text-[9px] font-semibold leading-none opacity-75">Open Mic</span>
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
              </div>
            )}
          </div>
        )}
      </section>
      <section aria-labelledby="admin-external-open-mic-activity-title" className="space-y-3">
        {loading ? (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_4px_14px_rgba(15,23,42,0.07)]">
            <div className="h-16 skeleton !rounded-none" />
            <div className="grid gap-3 p-3 sm:grid-cols-2 sm:p-4"><div className="h-36 skeleton" /><div className="h-36 skeleton" /></div>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_4px_14px_rgba(15,23,42,0.07)]">
            <div className="flex items-start gap-2.5 bg-slate-900 px-3.5 py-3 text-white sm:px-4">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20"><Building2 className="h-4 w-4" /></span>
              <div className="min-w-0">
                <h2 id="admin-external-open-mic-activity-title" className="text-xs font-extrabold sm:text-sm">Aktivitas Open Mic Komunitas & Komika Eksternal</h2>
                <p className="mt-0.5 text-[10px] leading-4 text-white/85 sm:text-[11px]">Musim {rankingSeasonYear} · Top 3 komunitas lain dan komika non-member berdasarkan kehadiran tercatat.</p>
              </div>
            </div>
            <div className="grid gap-3 p-3 sm:grid-cols-2 sm:gap-4 sm:p-4">
            {externalRankingSections.map(({ title, subtitle, rows, icon, color }) => (
              <div key={title} className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_2px_8px_rgba(15,23,42,0.05)]">
                <div className={`flex min-h-[62px] items-center justify-between gap-2 px-3 py-2.5 text-white ${color === 'indigo' ? 'bg-indigo-700' : 'bg-blue-700'}`}>
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white ring-1 ring-white/25">{icon}</span>
                    <div className="min-w-0">
                      <h3 className="text-xs font-extrabold text-white sm:text-sm">{title}</h3>
                      <p className="mt-0.5 text-[10px] leading-4 text-white/85 sm:text-[11px]">{subtitle}</p>
                    </div>
                  </div>
                  <span className={`shrink-0 rounded-full border border-white/40 bg-white px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wide ${color === 'indigo' ? 'text-indigo-800' : 'text-blue-800'}`}>Top 3</span>
                </div>
                {rows.length === 0 ? (
                  <p className="px-3 py-5 text-center text-xs text-slate-500">Belum ada data kehadiran.</p>
                ) : (
                  <ol className="divide-y divide-slate-100 px-2">
                    {rows.map(({ name, count, ...details }, index) => (
                      <li key={name.toLocaleLowerCase('id')} className={`flex min-h-12 items-center gap-2.5 px-1.5 py-2 ${index === 0 ? 'rounded-lg bg-blue-50' : ''}`}>
                        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${index === 0 ? 'bg-blue-700 text-white' : index === 1 ? 'bg-slate-500 text-white' : 'bg-slate-200 text-slate-700'}`}>{index + 1}</span>
                        <RankingMovementIndicator ranking={color === 'indigo' ? 'externalCommunities' : 'externalComedians'} id={name.toLocaleLowerCase('id')} />
                        <span className="min-w-0 flex-1">
                          <span className="block break-words text-xs font-bold leading-4 text-slate-800">{name}</span>
                          {details.communities && details.communities.length > 0 && <span className="mt-0.5 block break-words text-[10px] leading-4 text-slate-500">{details.communities.join(', ')}</span>}
                          {details.instagramHandles && (
                            <span className="mt-0.5 flex flex-wrap gap-x-2 gap-y-1">
                              {details.instagramHandles.length > 0
                                ? details.instagramHandles.map((handle) => {
                                  const profileUrl = instagramProfileUrl(handle);
                                  return profileUrl ? (
                                    <a key={handle} href={profileUrl} target="_blank" rel="noopener noreferrer" className="group/instagram inline-flex min-h-6 items-center gap-1 rounded-md text-[10px] font-semibold text-slate-700 underline decoration-slate-300 underline-offset-2 transition-colors hover:text-[#9f1857]">
                                      <Instagram className="h-3 w-3 text-[#c13584] transition-transform group-hover/instagram:scale-110" />{handle}
                                    </a>
                                  ) : null;
                                })
                                : <span className="text-[10px] text-slate-400">IG belum dicantumkan</span>}
                            </span>
                          )}
                        </span>
                        {color === 'blue' && index < 3 && rankingRewardWhatsAppLink(details.whatsapp, name, index + 1, count) && (
                          <a
                            href={rankingRewardWhatsAppLink(details.whatsapp, name, index + 1, count) ?? undefined}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-green-100 text-green-700 transition hover:bg-green-200"
                            aria-label={`Hubungi ${name} melalui WhatsApp`}
                            title={`Kirim apresiasi ranking ${index + 1} via WhatsApp`}
                          >
                            <WhatsAppIcon className="h-4 w-4" />
                          </a>
                        )}
                        <span className="shrink-0 rounded-lg bg-blue-50 px-2 py-1.5 text-right text-blue-900 ring-1 ring-inset ring-blue-100">
                          <span className="block text-xs font-extrabold leading-none tabular-nums">{count}x</span>
                          <span className="mt-1 block text-[9px] font-semibold leading-none opacity-75">Tampil</span>
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            ))}
            </div>
          </div>
        )}
      </section>
      <Modal open={Boolean(info)} onClose={() => setInfo(null)} title={info?.title} titleEyebrow="Informasi" titleLayout="stacked" size="sm">
        {info && <ul className="list-disc space-y-2 pl-5 text-sm leading-6 text-slate-700">
          {info.description.map((item) => <li key={item}>{item}</li>)}
          {info.title === 'Ringkasan Tiket' && ticketOrdersUnavailable && <li className="font-semibold text-amber-800">Data order gagal dimuat, sehingga angka pada kartu ditampilkan sebagai “—”.</li>}
        </ul>}
      </Modal>
    </div>
  );
}

function OperationalDashboard({ kind, openMics, registrations, events, eventPendingCounts, ticketOrders, loading, onNavigate }: { kind: 'open-mic' | 'event'; openMics: OpenMic[]; registrations: OpenMicRegistration[]; events: EventItem[]; eventPendingCounts: Record<string, number>; ticketOrders: TicketOrder[]; loading: boolean; onNavigate: (s: Section, query?: string) => void }) {
  const isOpenMic = kind === 'open-mic';
  const today = new Date().toISOString().slice(0, 10);
  const upcomingOpenMics = openMics.filter((item) => item.status === 'upcoming' && item.date >= today).length;
  const upcomingEvents = events.filter((item) => item.status === 'upcoming' && item.date >= today).length;
  const completedEvents = events.filter((item) => getEventStatus(item.status, item.date) === 'completed').length;
  const soldTicketCount = ticketOrders
    .filter((order) => order.status === 'Lunas' && order.order_type !== 'free_pass')
    .reduce((total, order) => total + order.quantity, 0);
  const pendingRegistrations = registrations.filter((item) => item.status === 'pending').length;
  const pendingParticipants = Object.values(eventPendingCounts).reduce((total, count) => total + count, 0);
  const tone = isOpenMic ? 'amber' : 'indigo';

  if (loading) return <DashboardSkeleton />;

  return (
    <div className="space-y-5 lg:space-y-6">
      <WorkspacePageHeader eyebrow={isOpenMic ? 'Open Mic Workspace' : 'Event Workspace'} title={isOpenMic ? 'Siapkan panggung berikutnya.' : 'Jaga setiap event tetap siap.'} subtitle={isOpenMic ? 'Kelola jadwal, pendaftar, dan kehadiran komika dari satu ruang kerja.' : 'Kelola event, tiket, dan peserta dengan alur kerja yang ringkas.'} />

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
        {isOpenMic ? <>
          <StatCard label="Total Open Mic" value={openMics.length} icon={Mic} tone="bg-blue-50 text-blue-700" onClick={() => onNavigate('open-mic')} />
          <StatCard label="Open Mic mendatang" value={upcomingOpenMics} icon={Mic} tone="bg-amber-50 text-amber-700" onClick={() => onNavigate('open-mic')} />
          <StatCard label="Menunggu konfirmasi" value={pendingRegistrations} icon={Clock3} tone="bg-orange-50 text-orange-700" onClick={() => onNavigate('open-mic')} />
          <StatCard label="Sudah terkonfirmasi" value={registrations.filter((item) => item.status === 'confirmed').length} icon={Check} tone="bg-emerald-50 text-emerald-700" onClick={() => onNavigate('open-mic')} />
        </> : <>
          <StatCard label="Total Event" value={events.length} icon={CalendarDays} tone="bg-blue-50 text-blue-700" onClick={() => onNavigate('events')} />
          <StatCard label="Event mendatang" value={upcomingEvents} icon={CalendarDays} tone="bg-indigo-50 text-indigo-700" onClick={() => onNavigate('events')} />
          <StatCard label="Event selesai" value={completedEvents} icon={CalendarDays} tone="bg-slate-100 text-slate-700" onClick={() => onNavigate('events', '?status=completed')} />
          <StatCard label="Peserta menunggu" value={pendingParticipants} icon={Users} tone="bg-amber-50 text-amber-700" onClick={() => onNavigate('events')} />
          <StatCard label="Total Tiket Terjual" value={soldTicketCount} icon={TicketIcon} tone="bg-emerald-50 text-emerald-700" onClick={() => onNavigate('ticket-orders')} />
        </>}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <button onClick={() => onNavigate(isOpenMic ? 'open-mic' : 'events')} className={`flex items-center gap-3 rounded-2xl border bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${tone === 'amber' ? 'border-amber-100 hover:border-amber-300' : 'border-indigo-100 hover:border-indigo-300'}`}>
          <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${tone === 'amber' ? 'bg-amber-100 text-amber-700' : 'bg-indigo-100 text-indigo-700'}`}>{isOpenMic ? <Mic className="h-5 w-5" /> : <CalendarDays className="h-5 w-5" />}</span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-extrabold text-slate-900">{isOpenMic ? 'Kelola Open Mic' : 'Kelola Event'}</span><span className="mt-0.5 block text-xs text-slate-500">Buka ruang kerja utama</span></span><ChevronRight className="h-4 w-4 text-slate-400" />
        </button>
        <button onClick={() => onNavigate(isOpenMic ? 'open-mic-list' : 'ticket-orders')} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-700">{isOpenMic ? <Users className="h-5 w-5" /> : <TicketIcon className="h-5 w-5" />}</span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-extrabold text-slate-900">{isOpenMic ? 'Tinjau Pendaftar' : 'Kelola Penonton'}</span><span className="mt-0.5 block text-xs text-slate-500">{isOpenMic ? 'Pilih Open Mic untuk melihat detail' : 'Lihat data penonton Event'}</span></span><ChevronRight className="h-4 w-4 text-slate-400" />
        </button>
      </div>
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- retained legacy view; current route renders PolishedOpenMicRosterView.
function OpenMicRosterView({ mode, openMics, registrations, loading, onReload }: { mode: 'registrants' | 'performers'; openMics: OpenMic[]; registrations: OpenMicRegistration[]; loading: boolean; onReload: () => Promise<void> }) {
  const { confirm, showAlert } = useAppDialog();
  const [selectedOpenMicId, setSelectedOpenMicId] = useState('all');
  const [search, setSearch] = useState('');
  const [createTarget, setCreateTarget] = useState<OpenMic | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingAction, setPendingAction] = useState<{ row: OpenMicRegistration; type: 'confirm' | 'reject' | 'attend' | 'delete'; payload?: { status?: 'confirmed' | 'rejected'; attendance_status?: AttendanceStatus } } | null>(null);
  const [form, setForm] = useState({ full_name: '', stage_name: '', community: '', whatsapp: '', notes: '' });
  const isPerformerView = mode === 'performers';
  const eligibleRows = registrations.filter((row) => isPerformerView
    ? row.status === 'confirmed' && row.attendance_status === 'attended'
    : row.attendance_status !== 'attended');
  const filteredRows = eligibleRows.filter((row) => {
    const matchesOpenMic = selectedOpenMicId === 'all' || row.open_mic_id === selectedOpenMicId;
    const query = search.trim().toLowerCase();
    return matchesOpenMic && (!query || `${row.full_name} ${row.stage_name} ${row.registration_id}`.toLowerCase().includes(query));
  });
  const groupedRows = openMics.map((openMic) => ({
    openMic,
    rows: filteredRows.filter((row) => row.open_mic_id === openMic.id),
  })).filter((group) => group.rows.length > 0 || !isPerformerView);

  async function executeRegistrationUpdate(id: string, payload: { status?: 'confirmed' | 'rejected'; attendance_status?: AttendanceStatus }) {
    const { error } = await supabase.from('open_mic_registrations').update({ ...payload, updated_at: new Date().toISOString() }).eq('id', id);
    if (error) { await showAlert('Perubahan pendaftar gagal disimpan.', { title: 'Gagal Menyimpan', variant: 'error' }); return; }
    await onReload();
  }

  function updateRegistration(rowOrId: OpenMicRegistration | string, payload: { status?: 'confirmed' | 'rejected'; attendance_status?: AttendanceStatus }) {
    const row = typeof rowOrId === 'string' ? registrations.find((item) => item.id === rowOrId) : rowOrId;
    if (!row) return;
    const type = payload.attendance_status === 'attended' ? 'attend' : payload.status === 'confirmed' ? 'confirm' : 'reject';
    setPendingAction({ row, type, payload });
  }

  async function executeDeleteRegistration(row: OpenMicRegistration) {
    const { error } = await supabase.from('open_mic_registrations').delete().eq('id', row.id);
    if (error) { await showAlert('Pendaftar gagal dihapus.', { title: 'Gagal Menghapus', variant: 'error' }); return; }
    await onReload();
  }

  function deleteRegistration(row: OpenMicRegistration) {
    setPendingAction({ row, type: 'delete' });
  }

  async function confirmPendingAction() {
    if (!pendingAction) return;
    const action = pendingAction;
    setPendingAction(null);
    if (action.type === 'delete') await executeDeleteRegistration(action.row);
    else if (action.payload) await executeRegistrationUpdate(action.row.id, action.payload);
  }


  async function createRegistration(event: React.FormEvent) {
    event.preventDefault();
    if (!createTarget || !form.full_name.trim() || !form.stage_name.trim()) return;
    if (!await confirm(`Yakin ingin menambahkan ${form.full_name.trim()} ke ${createTarget.title}?`, { title: 'Tambah Pendaftar', confirmLabel: 'Ya, Tambahkan' })) return;
    setSaving(true);
    const { data: sequence } = await supabase.rpc('next_open_mic_reg_seq');
    const openMicNumber = createTarget.title.match(/#?(\d+)/)?.[1] ?? '00';
    const registrationId = `OM${openMicNumber}-${String((sequence as number) ?? 1).padStart(4, '0')}`;
    const { error } = await supabase.from('open_mic_registrations').insert({ registration_id: registrationId, open_mic_id: createTarget.id, full_name: form.full_name.trim(), stage_name: form.stage_name.trim(), community: form.community.trim() || null, whatsapp: form.whatsapp.trim() || null, notes: form.notes.trim() || null, status: 'pending', attendance_status: 'unmarked' });
    setSaving(false);
    if (error) { await showAlert('Pendaftar gagal ditambahkan.', { title: 'Gagal Menambahkan', variant: 'error' }); return; }
    setForm({ full_name: '', stage_name: '', community: '', whatsapp: '', notes: '' });
    setCreateTarget(null);
    await onReload();
  }

  return (
    <div className="space-y-5">
      <div><p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-blue-700">Open Mic Workspace</p><h1 className="mt-1 text-2xl font-extrabold text-slate-950">{isPerformerView ? 'Performer Open Mic' : 'Pendaftar Open Mic'}</h1><p className="mt-1 text-sm text-slate-500">{isPerformerView ? 'Shortcut peserta yang sudah hadir dan tampil.' : 'Pantau seluruh proses pendaftar, dari menunggu sampai hadir, per Open Mic.'}</p></div>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"><select value={selectedOpenMicId} onChange={(event) => setSelectedOpenMicId(event.target.value)} className="input-field"><option value="all">Semua Open Mic</option>{openMics.map((openMic) => <option key={openMic.id} value={openMic.id}>{openMic.title} · {formatDate(openMic.date)} · {openMic.venue}</option>)}</select><div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} className="input-field pl-10" placeholder="Cari nama performer..." /></div></div>
      {loading ? <div className="space-y-3">{[1, 2].map((item) => <div key={item} className="h-28 animate-pulse rounded-2xl bg-slate-100" />)}</div> : groupedRows.length === 0 ? <AdminEmptyState title={isPerformerView ? 'Belum ada performer yang hadir.' : 'Belum ada data pendaftar.'} /> : <div className="space-y-4">{groupedRows.map(({ openMic, rows }) => { const allRows = registrations.filter((row) => row.open_mic_id === openMic.id); const pendingCount = rows.filter((row) => row.status === 'pending').length; const confirmedCount = rows.filter((row) => row.status === 'confirmed' && row.attendance_status !== 'attended').length; const attendedCount = allRows.filter((row) => row.attendance_status === 'attended').length; const rejectedCount = rows.filter((row) => row.status === 'rejected').length; return <section key={openMic.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 bg-slate-50/80 p-4"><div className="flex items-center justify-between gap-3"><div className="min-w-0"><h2 className="truncate text-base font-extrabold text-slate-900">{openMic.title}</h2><p className="mt-0.5 truncate text-xs text-slate-500">{formatDate(openMic.date)} · {openMic.venue}</p></div>{!isPerformerView && <button type="button" onClick={() => setCreateTarget(openMic)} className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-extrabold text-white"><UserPlus className="h-3.5 w-3.5" /> Tambah</button>}</div><div className="mt-3 flex flex-wrap gap-1.5 text-[10px] font-bold"><span className="rounded-full bg-slate-100 px-2 py-1 text-slate-600">{rows.length} aktif</span>{pendingCount > 0 && <span className="rounded-full bg-amber-50 px-2 py-1 text-amber-700">{pendingCount} menunggu</span>}{confirmedCount > 0 && <span className="rounded-full bg-blue-50 px-2 py-1 text-blue-700">{confirmedCount} terkonfirmasi</span>}{attendedCount > 0 && <span className="rounded-full bg-emerald-50 px-2 py-1 text-emerald-700">{attendedCount} performer</span>}{rejectedCount > 0 && <span className="rounded-full bg-red-50 px-2 py-1 text-red-700">{rejectedCount} ditolak</span>}</div></div><div className="divide-y divide-slate-100">{rows.map((row) => { const isAttended = row.attendance_status === 'attended'; const statusLabel = isAttended ? 'Hadir' : row.status === 'pending' ? 'Menunggu' : row.status === 'rejected' ? 'Ditolak' : 'Terkonfirmasi'; const statusClass = isAttended ? 'bg-emerald-50 text-emerald-700' : row.status === 'pending' ? 'bg-amber-50 text-amber-700' : row.status === 'rejected' ? 'bg-red-50 text-red-700' : 'bg-blue-50 text-blue-700'; return <div key={row.id} className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:p-4"><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${isAttended ? 'bg-emerald-50 text-emerald-700' : row.status === 'pending' ? 'bg-amber-50 text-amber-700' : 'bg-blue-50 text-blue-700'}`}><UserCheck className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-slate-900">{row.stage_name || row.full_name}</p><p className="truncate text-xs text-slate-500">{row.full_name} · {row.registration_id}</p></div><span className={`self-start rounded-full px-2 py-1 text-[10px] font-bold sm:self-auto ${statusClass}`}>{statusLabel}</span>{!isPerformerView && <div className="flex gap-1.5 sm:ml-1"><button type="button" onClick={() => void updateRegistration(row.id, { status: row.status === 'confirmed' ? 'rejected' : 'confirmed' })} className={`rounded-lg px-2.5 py-2 text-[11px] font-bold ${row.status === 'confirmed' ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>{row.status === 'confirmed' ? 'Tolak' : 'Konfirmasi'}</button>{row.status === 'confirmed' && <button type="button" onClick={() => void updateRegistration(row.id, { attendance_status: 'attended' })} className="rounded-lg bg-blue-50 px-2.5 py-2 text-[11px] font-bold text-blue-700">Hadir</button>}<button type="button" onClick={() => void deleteRegistration(row)} className="rounded-lg bg-red-50 px-2.5 py-2 text-[11px] font-bold text-red-700">Hapus</button></div>}</div>; })}</div></section>; })}</div>}
      {!isPerformerView && createTarget && <Modal open={Boolean(createTarget)} onClose={() => setCreateTarget(null)} title={`Tambah Pendaftar · ${createTarget.title}`} size="md"><form onSubmit={createRegistration} className="space-y-4"><div className="grid gap-4 sm:grid-cols-2"><div><label className="label-field" htmlFor="roster-full-name">Nama lengkap</label><input id="roster-full-name" required value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} className="input-field" /></div><div><label className="label-field" htmlFor="roster-stage-name">Nama panggung</label><input id="roster-stage-name" required value={form.stage_name} onChange={(event) => setForm({ ...form, stage_name: event.target.value })} className="input-field" /></div><div><label className="label-field" htmlFor="roster-community">Komunitas</label><CommunityCombobox id="roster-community" value={form.community} onChange={(event) => setForm({ ...form, community: event.target.value })} placeholder="Pilih atau ketik komunitas" /></div><div><label className="label-field" htmlFor="roster-whatsapp">WhatsApp</label><input id="roster-whatsapp" value={form.whatsapp} onChange={(event) => setForm({ ...form, whatsapp: event.target.value })} className="input-field" /></div></div><div><label className="label-field" htmlFor="roster-notes">Catatan</label><textarea id="roster-notes" value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} className="input-field min-h-24" /></div><div className="flex gap-3"><button type="button" onClick={() => setCreateTarget(null)} className="btn-secondary flex-1">Batal</button><button type="submit" disabled={saving} className="btn-primary flex-1">{saving ? 'Menyimpan...' : 'Tambah Pendaftar'}</button></div></form></Modal>}
      {pendingAction && <Modal open={Boolean(pendingAction)} onClose={() => setPendingAction(null)} title="Konfirmasi Aksi" size="sm"><div className="space-y-4"><div className={`rounded-2xl border p-4 ${pendingAction.type === 'reject' ? 'border-red-200 bg-red-50' : pendingAction.type === 'attend' ? 'border-emerald-200 bg-emerald-50' : pendingAction.type === 'confirm' ? 'border-blue-200 bg-blue-50' : 'border-red-200 bg-red-50'}`}><p className={`text-sm font-extrabold ${pendingAction.type === 'reject' || pendingAction.type === 'delete' ? 'text-red-800' : pendingAction.type === 'attend' ? 'text-emerald-800' : 'text-blue-800'}`}>{pendingAction.type === 'confirm' ? 'Konfirmasi Pendaftar' : pendingAction.type === 'reject' ? 'Pendaftar Tidak Hadir' : pendingAction.type === 'attend' ? 'Tandai Hadir' : 'Hapus Pendaftar'}</p><p className={`mt-1 text-xs leading-5 ${pendingAction.type === 'reject' || pendingAction.type === 'delete' ? 'text-red-700' : pendingAction.type === 'attend' ? 'text-emerald-700' : 'text-blue-700'}`}>Periksa kembali data sebelum melanjutkan aksi.</p></div><div className="rounded-2xl border border-slate-200 bg-slate-50 p-4"><div className="grid gap-3 text-sm"><div><p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Nama Lengkap</p><p className="mt-1 font-bold text-slate-900">{pendingAction.row.full_name || '—'}</p></div><div><p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Nama Panggung</p><p className="mt-1 font-semibold text-slate-800">{pendingAction.row.stage_name || '—'}</p></div><div><p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Komunitas</p><p className={`mt-1 ${pendingAction.row.community ? 'font-semibold text-slate-800' : 'text-slate-400'}`}>{pendingAction.row.community || 'Belum diisi'}</p></div><div><p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Catatan</p><p className={`mt-1 whitespace-pre-line leading-6 ${pendingAction.row.notes ? 'text-slate-800' : 'text-slate-400'}`}>{pendingAction.row.notes || 'Tidak ada catatan.'}</p></div></div><div className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-t border-slate-200 pt-3 text-xs"><span className="text-slate-500">Registration ID</span><strong className="text-right font-mono text-slate-800">{pendingAction.row.registration_id}</strong><span className="text-slate-500">Status</span><strong className="text-right text-slate-800">{pendingAction.row.status === 'pending' ? 'Menunggu' : pendingAction.row.status === 'confirmed' ? 'Terkonfirmasi' : 'Ditolak'}</strong><span className="text-slate-500">Kehadiran</span><strong className="text-right text-slate-800">{pendingAction.row.attendance_status === 'attended' ? 'Hadir' : 'Belum hadir'}</strong></div></div>{pendingAction.row.whatsapp && <a href={waLink(pendingAction.row.whatsapp)} target="_blank" rel="noopener noreferrer" className="flex w-full items-center justify-center gap-2 rounded-xl bg-green-50 px-4 py-3 text-sm font-extrabold text-green-700 ring-1 ring-green-200"><WhatsAppIcon className="h-4 w-4" /> Hubungi via WhatsApp</a>}<p className="text-sm leading-5 text-slate-600">Yakin ingin {pendingAction.type === 'confirm' ? 'mengonfirmasi' : pendingAction.type === 'reject' ? 'menolak' : pendingAction.type === 'attend' ? 'menandai sebagai Hadir' : 'menghapus'} pendaftar ini?</p><div className="flex gap-3"><button type="button" onClick={() => setPendingAction(null)} className="btn-secondary flex-1">Batal</button><button type="button" onClick={() => void confirmPendingAction()} className={`flex-1 rounded-xl px-4 py-3 text-sm font-extrabold text-white ${pendingAction.type === 'reject' || pendingAction.type === 'delete' ? 'bg-red-600 hover:bg-red-700' : pendingAction.type === 'attend' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-blue-600 hover:bg-blue-700'}`}>Ya, Lanjutkan</button></div></div></Modal>}
    </div>
  );
}

function RosterStatusCards({ active, incomingCount, confirmedCount, onChange }: { active: 'incoming' | 'confirmed'; incomingCount: number; confirmedCount: number; onChange: (value: 'incoming' | 'confirmed') => void }) {
  const tabsRef = useRef<HTMLDivElement>(null);

  return <div ref={tabsRef} data-sliding-indicator-theme={active === 'incoming' ? 'amber-50' : 'blue-50'} className="relative isolate grid grid-cols-2 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Status pendaftar">
    <SlidingTabIndicator trackRef={tabsRef} activeId={active} className={`rounded-lg border shadow-sm ${active === 'incoming' ? 'border-amber-200 bg-amber-50' : 'border-blue-200 bg-blue-50'}`} />
    <button type="button" role="tab" aria-selected={active === 'incoming'} data-sliding-tab="incoming" onClick={() => onChange('incoming')} className={`relative z-10 flex min-h-16 items-center gap-2 rounded-lg border px-3 py-2 text-left transition sm:min-h-0 sm:py-2.5 ${active === 'incoming' ? 'border-transparent bg-transparent text-amber-900 shadow-none' : 'border-transparent bg-transparent text-slate-500 hover:text-amber-800'}`}><span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-black ${active === 'incoming' ? 'bg-amber-200 text-amber-900' : 'bg-white text-slate-500'}`}>{incomingCount}</span><span className="min-w-0"><span className="block truncate text-[10px] font-extrabold uppercase tracking-[0.04em]">Menunggu</span><span className="block truncate text-[10px] font-medium opacity-75">Perlu ditinjau</span></span></button>
    <button type="button" role="tab" aria-selected={active === 'confirmed'} data-sliding-tab="confirmed" onClick={() => onChange('confirmed')} className={`relative z-10 flex min-h-16 items-center gap-2 rounded-lg border px-3 py-2 text-left transition sm:min-h-0 sm:py-2.5 ${active === 'confirmed' ? 'border-transparent bg-transparent text-blue-900 shadow-none' : 'border-transparent bg-transparent text-slate-500 hover:text-blue-800'}`}><span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-black ${active === 'confirmed' ? 'bg-blue-200 text-blue-900' : 'bg-white text-slate-500'}`}>{confirmedCount}</span><span className="min-w-0"><span className="block truncate text-[10px] font-extrabold uppercase tracking-[0.04em]">Dikonfirmasi</span><span className="block truncate text-[10px] font-medium opacity-75">Siap diproses</span></span></button>
  </div>;
}

function OpenMicFilterDropdown({ openMics, value, onChange, allLabel }: { openMics: OpenMic[]; value: string; onChange: (value: string) => void; allLabel: string }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selectedLabel = openMics.find((openMic) => openMic.id === value)?.title ?? allLabel;
  const normalizedQuery = query.trim().toLowerCase();
  const visibleOpenMics = openMics.filter((openMic) => {
    if (!normalizedQuery) return true;
    const searchableDate = `${formatDate(openMic.date)} ${openMic.date} ${openMic.date.split('-').reverse().join('/')}`;
    return `${openMic.title} ${openMic.venue} ${searchableDate}`.toLowerCase().includes(normalizedQuery);
  });

  return <div className="relative">
    <button type="button" onClick={() => setOpen((current) => !current)} className={`input-field flex w-full items-center justify-between gap-2 text-left ${open ? 'border-blue-500 ring-2 ring-blue-100' : ''}`} aria-expanded={open} aria-haspopup="listbox">
      <span className="min-w-0 truncate text-sm font-medium text-slate-800">{selectedLabel}</span>
      <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180 text-blue-700' : ''}`} />
    </button>
    {open && <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-[0_14px_30px_rgba(15,23,42,0.16)]" role="listbox">
      <div className="relative mb-1.5"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} className="input-field h-10 pl-9 text-sm" placeholder="Cari Open Mic..." aria-label="Cari Open Mic" /></div>
      <button type="button" onClick={() => { onChange('all'); setQuery(''); setOpen(false); }} className={`flex w-full rounded-xl px-3 py-2.5 text-left text-sm font-semibold ${value === 'all' ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-50'}`}>{allLabel}</button>
      {visibleOpenMics.map((openMic) => <button type="button" key={openMic.id} onClick={() => { onChange(openMic.id); setQuery(''); setOpen(false); }} className={`flex w-full flex-col rounded-xl px-3 py-2 text-left transition ${value === openMic.id ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-50'}`} role="option" aria-selected={value === openMic.id}><span className="truncate text-sm font-semibold">{openMic.title}</span><span className="truncate text-[11px] text-slate-500">{formatDate(openMic.date)} · {openMic.venue}</span></button>)}
      {!visibleOpenMics.length && <p className="px-3 py-2.5 text-sm text-slate-500">Open Mic tidak ditemukan.</p>}
    </div>}
  </div>;
}

function getPerformerAppearanceNumber(row: OpenMicRegistration, completedOpenMic: OpenMic, registrations: OpenMicRegistration[], openMics: OpenMic[]): number {
  const relevantRows = registrations.filter((registration) => {
    if (registration.status !== 'confirmed' || registration.attendance_status !== 'attended') return false;
    if (row.komika_id) return registration.komika_id === row.komika_id;
    return !registration.komika_id
      && registration.stage_name.trim().toLowerCase() === row.stage_name.trim().toLowerCase()
      && (registration.instagram ?? '').trim().toLowerCase() === (row.instagram ?? '').trim().toLowerCase();
  });
  const uniqueOpenMicRows = [...new Map(relevantRows.map((registration) => [registration.open_mic_id, registration])).values()]
    .sort((first, second) => {
      const firstMic = openMics.find((mic) => mic.id === first.open_mic_id);
      const secondMic = openMics.find((mic) => mic.id === second.open_mic_id);
      return (firstMic?.date ?? '').localeCompare(secondMic?.date ?? '')
        || (firstMic?.time ?? '').localeCompare(secondMic?.time ?? '')
        || first.created_at.localeCompare(second.created_at)
        || first.open_mic_id.localeCompare(second.open_mic_id);
    });
  const appearanceIndex = uniqueOpenMicRows.findIndex((registration) => registration.open_mic_id === completedOpenMic.id);
  return appearanceIndex >= 0 ? appearanceIndex + 1 : uniqueOpenMicRows.length;
}

function buildPerformerThankYouMessage(row: OpenMicRegistration, completedOpenMic: OpenMic, nextOpenMic: OpenMic | null, appearanceNumber: number): string {
  const lines = [
    `Halo Kak *${row.stage_name || row.full_name}* 👋`,
    '',
    `Terima kasih sudah tampil di *${completedOpenMic.title}* pada *${formatDate(completedOpenMic.date)} pukul ${completedOpenMic.time} WIB* di *${completedOpenMic.venue}*. Ini adalah Open Mic Kak *${row.stage_name || row.full_name}* ke-*${appearanceNumber}* di Standupindo Cilegon. Senang bisa berbagi panggung dan tawa bersama Kakak! 🎤`,
    '',
  ];
  if (nextOpenMic) {
    lines.push(
      'Jangan lupa ikut Open Mic selanjutnya:',
      `*${nextOpenMic.title}* pada *${formatDate(nextOpenMic.date)} pukul ${nextOpenMic.time} WIB* di *${nextOpenMic.venue}*.`,
      'Yuk daftar dan sampai ketemu di panggung berikutnya! 🙌',
      `${window.location.origin}/open-mic/${nextOpenMic.slug}`,
    );
  } else {
    lines.push('Jangan lupa ikuti info Open Mic terbaru dan sampai ketemu di panggung berikutnya! 🙌');
  }
  lines.push('', 'Terima kasih,', 'Standupindo Cilegon');
  return lines.join('\n');
}

function normalizeRegistrantName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

function GeneralRegistrantSearch({ registrations, komika, onSelect }: { registrations: OpenMicRegistration[]; komika: Komika[]; onSelect: (registration: OpenMicRegistration) => void }) {
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const suggestions = useMemo(() => {
    const uniqueRegistrants = new Map<string, { registration: OpenMicRegistration; count: number }>();
    const memberFullNames = new Set(komika.map((member) => normalizeRegistrantName(member.full_name)));
    const memberStageNames = new Set(komika.map((member) => normalizeRegistrantName(member.stage_name)));
    const memberIdentities = new Set(komika.map((member) => `${normalizeRegistrantName(member.full_name)}::${normalizeRegistrantName(member.stage_name)}`));
    const memberWhatsApps = new Set(komika.map((member) => (member.whatsapp ?? '').replace(/\D/g, '')).filter(Boolean));
    registrations
      .filter((registration) => {
        const fullName = normalizeRegistrantName(registration.full_name);
        const stageName = normalizeRegistrantName(registration.stage_name);
        const identity = `${fullName}::${stageName}`;
        const whatsapp = (registration.whatsapp ?? '').replace(/\D/g, '');
        return !registration.komika_id
          && fullName
          && stageName
          && !memberIdentities.has(identity)
          && !memberFullNames.has(fullName)
          && !memberStageNames.has(stageName)
          && (!whatsapp || !memberWhatsApps.has(whatsapp));
      })
      .forEach((registration) => {
        const key = `${normalizeRegistrantName(registration.full_name)}::${normalizeRegistrantName(registration.stage_name)}`;
        const existing = uniqueRegistrants.get(key);
        if (!existing) {
          uniqueRegistrants.set(key, { registration, count: 1 });
        } else {
          existing.count += 1;
          if (registration.created_at > existing.registration.created_at) existing.registration = registration;
        }
      });

    const normalizedQuery = query.trim().toLocaleLowerCase();
    return [...uniqueRegistrants.values()]
      .filter(({ registration }) => !normalizedQuery || `${registration.full_name} ${registration.stage_name} ${registration.community ?? ''} ${registration.whatsapp ?? ''}`.toLocaleLowerCase().includes(normalizedQuery))
      .sort((first, second) => normalizedQuery
        ? second.registration.created_at.localeCompare(first.registration.created_at)
        : first.registration.full_name.localeCompare(second.registration.full_name, 'id', { sensitivity: 'base' })
          || first.registration.stage_name.localeCompare(second.registration.stage_name, 'id', { sensitivity: 'base' }));
  }, [komika, query, registrations]);

  return (
    <div className="relative">
      <label className="label-field" htmlFor="p-general-registrant-search">Cari Pendaftar Umum Sebelumnya</label>
      <Search className="absolute left-3 top-[2.65rem] h-4 w-4 text-slate-400" />
      <input
        id="p-general-registrant-search"
        value={query}
        onFocus={() => setFocused(true)}
        onBlur={() => setTimeout(() => setFocused(false), 150)}
        onChange={(event) => setQuery(event.target.value)}
        className="input-field pl-10"
        placeholder="Ketik nama atau nama panggung"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={focused}
      />
      {focused && <div className="absolute left-0 right-0 top-full z-10 mt-1 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
        {suggestions.length > 0 ? suggestions.map(({ registration, count }) => (
          <button
            key={`${registration.full_name}-${registration.stage_name}`}
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              setQuery(registration.full_name);
              onSelect(registration);
            }}
            className="flex min-h-12 w-full flex-col items-start justify-center rounded-lg px-3 py-2 text-left transition hover:bg-blue-50"
          >
            <span className="text-sm font-bold text-slate-900">{registration.full_name}</span>
            <span className="text-xs text-slate-500">{registration.stage_name} · {count} kali terdaftar</span>
          </button>
        )) : <p className="px-3 py-3 text-sm text-slate-500">Pendaftar umum tidak ditemukan.</p>}
      </div>}
    </div>
  );
}

function PolishedOpenMicRosterView({ mode, openMics, registrations, komika, loading, onReload, initialRegistrationId }: { mode: 'registrants' | 'performers'; openMics: OpenMic[]; registrations: OpenMicRegistration[]; komika: Komika[]; loading: boolean; onReload: () => Promise<void>; initialRegistrationId?: string | null }) {
  const { confirm, showAlert } = useAppDialog();
  const { settings } = useSiteSettings();
  const periodTabsRef = useRef<HTMLDivElement>(null);
  const handledInitialRegistrationId = useRef<string | null>(null);
  const [selectedOpenMicId, setSelectedOpenMicId] = useState('all');
  const [search, setSearch] = useState('');
  const [folder, setFolder] = useState<'upcoming' | 'completed'>('upcoming');
  const [statusFolder, setStatusFolder] = useState<'incoming' | 'confirmed'>('incoming');
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [createTarget, setCreateTarget] = useState<OpenMic | null>(null);
  const [saving, setSaving] = useState(false);
  const [hosts, setHosts] = useState<OpenMicHost[]>([]);
  const [createForm, setCreateForm] = useState({ komika_id: '', full_name: '', stage_name: '', community: '', instagram: '', whatsapp: '', notes: '' });
  const [createMode, setCreateMode] = useState<'general' | 'member' | 'host'>('general');
  const [komikaSearch, setKomikaSearch] = useState('');
  const [komikaSearchFocused, setKomikaSearchFocused] = useState(false);
  const [notice, setNotice] = useState<{ message: string; variant: StatusBannerVariant } | null>(null);
  const notify = (message: string, variant: StatusBannerVariant) => setNotice({ message, variant });
  const [pendingAction, setPendingAction] = useState<{ row: OpenMicRegistration; type: 'confirm' | 'reject' | 'attend' | 'return-to-confirmation' | 'delete' } | null>(null);
  const isPerformerView = mode === 'performers';
  const today = new Date().toISOString().slice(0, 10);
  const openMicNumbers = useMemo(() => getOpenMicNumbers(openMics.filter((m) => m.published)), [openMics]);
  useEffect(() => {
    const openMicIds = openMics.map((openMic) => openMic.id);
    if (openMicIds.length === 0) {
      setHosts([]);
      return;
    }
    void supabase
      .from('open_mic_hosts')
      .select('id, open_mic_id, komika_id, stage_name, sort_order, created_at, updated_at')
      .in('open_mic_id', openMicIds)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true })
      .then(({ data }) => setHosts((data ?? []) as OpenMicHost[]));
  }, [openMics]);
  useEffect(() => {
    const openMicIds = new Set(openMics.map((openMic) => openMic.id));
    if (openMicIds.size === 0) return;
    const channel = supabase
      .channel(`admin-open-mic-hosts-${openMics.map((openMic) => openMic.id).join('-')}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'open_mic_hosts' }, async () => {
        const { data } = await supabase
          .from('open_mic_hosts')
          .select('id, open_mic_id, komika_id, stage_name, sort_order, created_at, updated_at')
          .in('open_mic_id', [...openMicIds])
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: true });
        setHosts((data ?? []) as OpenMicHost[]);
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [openMics]);
  const latestCompletedPerformerOpenMicId = useMemo(() => openMics
    .filter((openMic) => openMic.date < today && (
      registrations.some((registration) =>
        registration.open_mic_id === openMic.id
        && registration.status === 'confirmed'
        && registration.attendance_status === 'attended')
      || (isPerformerView && hosts.some((host) => host.open_mic_id === openMic.id))
    ))
    .sort((first, second) => second.date.localeCompare(first.date)
      || second.time.localeCompare(first.time)
      || second.id.localeCompare(first.id))[0]?.id ?? null,
  [hosts, isPerformerView, openMics, registrations, today]);
  const filterOpenMics = openMics.filter((openMic) => isPerformerView ? (folder === 'upcoming' ? openMic.date >= today : openMic.date < today) : openMic.date >= today);
  const nextOpenMic = openMics
    .filter((openMic) => openMic.published && openMic.status === 'upcoming' && openMic.date >= today)
    .sort((first, second) => first.date.localeCompare(second.date))[0] ?? null;
  useEffect(() => {
    if (isPerformerView && folder === 'completed') {
      setCollapsed(new Set(openMics
        .filter((openMic) => openMic.date < today && openMic.id !== latestCompletedPerformerOpenMicId)
        .map((openMic) => openMic.id)));
      return;
    }
    setCollapsed(new Set());
  }, [folder, isPerformerView, latestCompletedPerformerOpenMicId, openMics, today]);
  const groups = openMics.map((openMic) => {
    const allRows = registrations.filter((row) => row.open_mic_id === openMic.id);
    const hostRows = hosts
      .filter((host) => host.open_mic_id === openMic.id)
      .filter((host) => selectedOpenMicId === 'all' || host.open_mic_id === selectedOpenMicId)
      .filter((host) => {
        const query = search.trim().toLowerCase();
        if (!query) return true;
        const member = komika.find((item) => item.id === host.komika_id);
        return `${host.stage_name} ${member?.full_name ?? ''} ${member?.stage_name ?? ''}`.toLowerCase().includes(query);
      });
    const visibleRows = allRows.filter((row) => (isPerformerView ? row.status === 'confirmed' && row.attendance_status === 'attended' : row.attendance_status !== 'attended' && (statusFolder === 'incoming' ? row.status !== 'confirmed' : row.status === 'confirmed')))
      .filter((row) => selectedOpenMicId === 'all' || row.open_mic_id === selectedOpenMicId)
      .filter((row) => { const query = search.trim().toLowerCase(); return !query || `${row.full_name} ${row.stage_name} ${row.whatsapp ?? ''} ${row.community ?? ''} ${row.registration_id}`.toLowerCase().includes(query); });
    return { openMic, allRows, hostRows, rows: visibleRows };
  }).filter((group) => (isPerformerView ? (folder === 'upcoming' ? group.openMic.date >= today : group.openMic.date < today) : group.openMic.date >= today) && (isPerformerView ? group.rows.length > 0 || group.hostRows.length > 0 : selectedOpenMicId === 'all' ? group.rows.length > 0 || group.hostRows.length > 0 || group.allRows.length === 0 : group.openMic.id === selectedOpenMicId));
  const pendingOpenMic = pendingAction ? openMics.find((openMic) => openMic.id === pendingAction.row.open_mic_id) : null;
  const isReturningPerformer = pendingAction?.type === 'return-to-confirmation';

  useEffect(() => {
    if (!initialRegistrationId || isPerformerView || loading || handledInitialRegistrationId.current === initialRegistrationId) return;
    handledInitialRegistrationId.current = initialRegistrationId;
    const target = registrations.find((row) => row.id === initialRegistrationId);
    if (!target) {
      setNotice({ message: 'Pendaftar Open Mic dari notifikasi sudah tidak tersedia atau tidak dapat diakses.', variant: 'warning' });
      return;
    }

    setSelectedOpenMicId(target.open_mic_id);
    setStatusFolder('incoming');
    setCollapsed((current) => {
      const next = new Set(current);
      next.delete(target.open_mic_id);
      return next;
    });
    if (target.status === 'pending') {
      setPendingAction({ row: target, type: 'confirm' });
    } else {
      setNotice({ message: 'Status pendaftar ini sudah berubah. Periksa kembali statusnya sebelum melanjutkan.', variant: 'warning' });
    }
  }, [initialRegistrationId, isPerformerView, loading, registrations]);

  async function performAction() {
    if (!pendingAction) return;
    const action = pendingAction;
    setPendingAction(null);
    const actionOpenMic = openMics.find((openMic) => openMic.id === action.row.open_mic_id);
    if (action.type !== 'delete' && actionOpenMic && (actionOpenMic.status !== 'upcoming' || actionOpenMic.date < today)) {
      await showAlert('Open Mic sudah tidak aktif. Status performer tidak dapat diubah.', { title: 'Open Mic Tidak Aktif', variant: 'warning' });
      return;
    }
    let error: { message: string } | null = null;
    if (action.type === 'delete') {
      ({ error } = await supabase.from('open_mic_registrations').delete().eq('id', action.row.id));
    } else {
      const update = action.type === 'attend'
        ? { attendance_status: 'attended' as const }
        : action.type === 'return-to-confirmation'
          ? { attendance_status: 'unmarked' as const }
          : { status: action.type === 'confirm' ? 'confirmed' as const : 'rejected' as const };
      ({ error } = await supabase.from('open_mic_registrations').update({ ...update, updated_at: new Date().toISOString() }).eq('id', action.row.id));
    }
    if (error) {
      await showAlert('Perubahan performer gagal disimpan. Coba muat ulang lalu ulangi.', { title: 'Gagal Memperbarui Performer', variant: 'error' });
      return;
    }
    await onReload();
  }

  async function removeHost(openMic: OpenMic, host: OpenMicHost) {
    if (openMic.status !== 'upcoming' || openMic.date < today) {
      await showAlert('MC hanya dapat dikelola sebelum Open Mic selesai.', { title: 'Open Mic Selesai', variant: 'warning' });
      return;
    }
    const member = komika.find((item) => item.id === host.komika_id);
    const name = member?.stage_name ?? host.stage_name;
    if (!await confirm(`Hapus ${name} dari daftar MC ${openMic.title}?`, {
      title: 'Hapus MC?',
      destructive: true,
      confirmLabel: 'Ya, Hapus',
    })) return;
    setSaving(true);
    const { error } = await supabase.from('open_mic_hosts').delete().eq('id', host.id);
    setSaving(false);
    if (error) {
      await showAlert('MC gagal dihapus.', { title: 'Gagal Menghapus MC', variant: 'error' });
      return;
    }
    setHosts((current) => current.filter((item) => item.id !== host.id));
  }

  async function createManual(event: React.FormEvent) {
    event.preventDefault();
    if (createMode === 'host' || !createTarget || !createForm.full_name.trim() || !createForm.stage_name.trim()) return;
    if (!await confirm(`Yakin ingin menambahkan ${createForm.full_name.trim()}?`, { title: 'Tambah Pendaftar', confirmLabel: 'Ya, Tambahkan' })) return;
    setSaving(true);
    const { data: sequence } = await supabase.rpc('next_open_mic_reg_seq');
    const number = createTarget.title.match(/#?(\d+)/)?.[1] ?? '00';
    const { error } = await supabase.from('open_mic_registrations').insert({ registration_id: `OM${number}-${String((sequence as number) ?? 1).padStart(4, '0')}`, open_mic_id: createTarget.id, komika_id: createForm.komika_id || null, full_name: createForm.full_name.trim(), stage_name: createForm.stage_name.trim(), community: createForm.community.trim() || null, instagram: createForm.instagram.trim() || null, whatsapp: createForm.whatsapp.trim() || null, notes: createForm.notes.trim() || null, status: createMode === 'member' ? 'confirmed' : 'pending', attendance_status: 'unmarked' });
    if (error) { setSaving(false); notify(error.message.includes('duplicate') ? 'Anggota tersebut sudah terdaftar di Open Mic ini.' : 'Pendaftar gagal ditambahkan.', error.message.includes('duplicate') ? 'warning' : 'error'); return; }
    setSaving(false);
    setCreateForm({ komika_id: '', full_name: '', stage_name: '', community: '', instagram: '', whatsapp: '', notes: '' });
    setCreateMode('general');
    setKomikaSearch('');
    setKomikaSearchFocused(false);
    setCreateTarget(null);
    await onReload();
  }

  const roleTabs = (
    <div className="grid grid-cols-3 gap-1.5 sm:gap-2" role="group" aria-label="Pilih peran">
      <button
        type="button"
        aria-pressed={createMode === 'general'}
        onClick={() => {
          setCreateMode('general');
          setCreateForm({ komika_id: '', full_name: '', stage_name: '', community: '', instagram: '', whatsapp: '', notes: '' });
          setKomikaSearch('');
        }}
        className={`rounded-xl border px-2 py-3 text-xs font-bold sm:px-3 sm:text-sm ${createMode === 'general' ? 'border-blue-500 bg-blue-50 text-blue-700 ring-2 ring-blue-100' : 'border-slate-300 bg-white text-slate-700 hover:border-blue-300'}`}
      >
        Pendaftar Umum
      </button>
      <button
        type="button"
        aria-pressed={createMode === 'member'}
        onClick={() => setCreateMode('member')}
        className={`rounded-xl border px-2 py-3 text-xs font-bold sm:px-3 sm:text-sm ${createMode === 'member' ? 'border-blue-700 bg-blue-700 text-white ring-2 ring-blue-200' : 'border-slate-300 bg-white text-slate-700 hover:border-blue-300'}`}
      >
        Anggota Komika
      </button>
      <button
        type="button"
        aria-pressed={createMode === 'host'}
        onClick={() => setCreateMode('host')}
        className={`rounded-xl border px-2 py-3 text-xs font-bold sm:px-3 sm:text-sm ${createMode === 'host' ? 'border-amber-500 bg-amber-50 text-amber-800 ring-2 ring-amber-100' : 'border-slate-300 bg-white text-slate-700 hover:border-amber-300'}`}
      >
        MC / Host
      </button>
    </div>
  );

  return (
    <div className={`space-y-4 ${isPerformerView ? 'open-mic-roster-performers' : 'open-mic-roster-pendaftar'}`}>
      <div className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-blue-700 sm:text-[11px]">Open Mic Workspace</p><h1 className="mt-1 text-xl font-extrabold text-slate-950 sm:text-2xl">{isPerformerView ? 'Performer Open Mic' : 'Pendaftar Open Mic'}</h1><p className="mt-1 text-xs text-slate-500 sm:text-sm">{isPerformerView ? 'Peserta yang sudah hadir dan tampil.' : 'Kelola pendaftar langsung per Open Mic.'}</p></div><button type="button" onClick={() => void onReload()} disabled={loading} className="flex h-10 shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-600 shadow-sm transition hover:border-blue-200 hover:text-blue-700 disabled:cursor-wait disabled:opacity-60" title="Refresh data pendaftar" aria-label="Refresh data pendaftar"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /><span className="hidden sm:inline">Refresh</span></button></div>
      {!isPerformerView && <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4"><RosterStatusCards active={statusFolder} incomingCount={registrations.filter((row) => row.status !== 'confirmed' && row.attendance_status !== 'attended').length} confirmedCount={registrations.filter((row) => row.status === 'confirmed' && row.attendance_status !== 'attended').length} onChange={setStatusFolder} /><p className="text-xs font-semibold text-slate-500">Menampilkan pendaftar yang {statusFolder === 'incoming' ? 'menunggu konfirmasi admin.' : 'sudah dikonfirmasi admin.'}</p></div>}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4"><div><p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-slate-500">Langkah {isPerformerView ? '2' : '1'}</p><h2 className="text-sm font-extrabold text-slate-900">{isPerformerView ? 'Pilih periode performer' : 'Pilih Open Mic mendatang'}</h2></div>{isPerformerView && <div ref={periodTabsRef} data-sliding-indicator-theme="blue-700" className="relative isolate grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1" role="tablist" aria-label="Periode performer"><SlidingTabIndicator trackRef={periodTabsRef} activeId={folder} className="rounded-xl bg-blue-700 shadow-sm" /><button type="button" role="tab" aria-selected={folder === 'upcoming'} data-sliding-tab="upcoming" onClick={() => setFolder('upcoming')} className={`relative z-10 rounded-xl px-3 py-2.5 text-sm font-bold ${folder === 'upcoming' ? 'bg-transparent text-white shadow-none' : 'text-slate-500'}`}>Saat Ini</button><button type="button" role="tab" aria-selected={folder === 'completed'} data-sliding-tab="completed" onClick={() => setFolder('completed')} className={`relative z-10 rounded-xl px-3 py-2.5 text-sm font-bold ${folder === 'completed' ? 'bg-transparent text-white shadow-none' : 'text-slate-500'}`}>Selesai</button></div>}<div><label className="mb-1.5 block text-xs font-bold text-slate-600" htmlFor="open-mic-filter">Open Mic</label><OpenMicFilterDropdown openMics={filterOpenMics} value={selectedOpenMicId} onChange={setSelectedOpenMicId} allLabel={isPerformerView ? 'Semua Open Mic' : 'Semua Open Mic Mendatang'} /></div><div><label className="mb-1.5 block text-xs font-bold text-slate-600" htmlFor="registrant-search">{isPerformerView ? 'Cari performer' : 'Cari pendaftar'}</label><div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input id="registrant-search" value={search} onChange={(event) => setSearch(event.target.value)} className="input-field pl-10" placeholder={isPerformerView ? 'Cari performer...' : 'Cari pendaftar...'} /></div></div></section>
      {loading ? <div className="space-y-2">{[1, 2].map((item) => <div key={item} className="h-24 animate-pulse rounded-2xl bg-slate-100" />)}</div> : groups.length === 0 ? <AdminEmptyState title={isPerformerView ? 'Belum ada performer.' : 'Belum ada pendaftar.'} /> : (
        <div className="space-y-3">
          {groups.map(({ openMic, allRows, hostRows, rows }) => {
            const isCollapsed = collapsed.has(openMic.id);
            const canManage = !isPerformerView && openMic.status === 'upcoming' && openMic.date >= today;
            const canManageHosts = openMic.status === 'upcoming' && openMic.date >= today;
            const canAdd = canManage;
            const pendingCount = allRows.filter((row) => row.status === 'pending').length;
            const confirmedCount = allRows.filter((row) => row.status === 'confirmed' && row.attendance_status !== 'attended').length;
            const attendedCount = allRows.filter((row) => row.attendance_status === 'attended').length;
            return (
              <section key={openMic.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex items-center gap-3 bg-slate-50/80 p-3.5 sm:p-4">
                  <button
                    type="button"
                    onClick={() => setCollapsed((current) => {
                      const next = new Set(current);
                      if (next.has(openMic.id)) next.delete(openMic.id);
                      else next.add(openMic.id);
                      return next;
                    })}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <span className="flex h-11 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-blue-50 text-blue-700 ring-1 ring-slate-200">
                      {openMic.poster ? <img src={openMic.poster} alt="" className="h-full w-full object-cover" /> : <Mic className="h-5 w-5" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[10px] font-extrabold uppercase tracking-[0.14em] text-blue-700">Open Mic #{openMicNumbers.get(openMic.id)}</span>
                      <span className="block truncate text-base font-extrabold text-slate-900">{openMic.title}</span>
                      <span className="mt-0.5 block truncate text-xs text-slate-500">{formatDate(openMic.date)} · {openMic.venue}</span>
                      <span className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-bold">
                        <span className="rounded-full bg-slate-100 px-2 py-1 text-slate-600">{rows.length} aktif</span>
                        {pendingCount > 0 && <span className="rounded-full bg-amber-50 px-2 py-1 text-amber-700">{pendingCount} menunggu</span>}
                        {confirmedCount > 0 && <span className="rounded-full bg-blue-50 px-2 py-1 text-blue-700">{confirmedCount} terkonfirmasi</span>}
                        {attendedCount > 0 && <span className="rounded-full bg-emerald-50 px-2 py-1 text-emerald-700">{attendedCount} performer</span>}
                        {isPerformerView && hostRows.length > 0 && <span className="rounded-full bg-amber-50 px-2 py-1 text-amber-800">{hostRows.length} MC</span>}
                      </span>
                    </span>
                    <ChevronRight className={`h-5 w-5 shrink-0 text-slate-400 transition-transform ${isCollapsed ? '' : 'rotate-90'}`} />
                  </button>
                  {canAdd && <button type="button" onClick={() => { setCreateTarget(openMic); setCreateMode('general'); }} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white" title="Tambah pendaftar" aria-label={`Tambah pendaftar untuk ${openMic.title}`}><Plus className="h-4 w-4" /></button>}
                </div>
                {!isCollapsed && (
                  <div className="divide-y divide-slate-100">
                    {hostRows.map((host) => {
                      const member = komika.find((item) => item.id === host.komika_id);
                      return (
                        <div key={`host-${host.id}`} className="flex items-center gap-2.5 bg-amber-50/40 p-3 sm:gap-3 sm:p-4">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800"><Mic className="h-4 w-4" /></span>
                          <div className="min-w-0 flex-1">
                            <p className="flex min-w-0 items-center gap-1.5 text-sm font-bold text-slate-900">
                              <span className="truncate">{member?.stage_name ?? host.stage_name}</span>
                              <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-amber-800">MC</span>
                            </p>
                            {member?.full_name && <p className="truncate text-xs text-slate-500">{member.full_name}</p>}
                          </div>
                          {canManageHosts && <div className="flex shrink-0 items-center gap-1">
                            <button type="button" onClick={() => { setCreateTarget(openMic); setCreateMode('host'); }} disabled={saving} className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-700 disabled:opacity-40" title="Ubah MC" aria-label={`Ubah MC ${member?.stage_name ?? host.stage_name}`}><Pencil className="h-4 w-4" /></button>
                            <button type="button" onClick={() => void removeHost(openMic, host)} disabled={saving} className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-50 text-red-700 disabled:opacity-40" title="Hapus MC" aria-label={`Hapus MC ${member?.stage_name ?? host.stage_name}`}><Trash2 className="h-4 w-4" /></button>
                          </div>}
                        </div>
                      );
                    })}
                    {hostRows.length > 0 && rows.length > 0 && (
                      <div className="border-t-2 border-dashed border-slate-200" aria-hidden="true" />
                    )}
                    {rows.length === 0 && hostRows.length === 0 ? <div className="p-5 text-center text-sm text-slate-500">Belum ada pendaftar aktif.</div> : rows.map((row) => {
                      const isConfirmed = row.status === 'confirmed';
                      const appearanceNumber = isPerformerView && folder === 'completed' ? getPerformerAppearanceNumber(row, openMic, registrations, openMics) : null;
                      return (
                        <div key={row.id} className="flex items-center gap-2.5 p-3 sm:gap-3 sm:p-4">
                          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${row.attendance_status === 'attended' ? 'bg-emerald-50 text-emerald-700' : row.status === 'pending' ? 'bg-amber-50 text-amber-700' : 'bg-blue-50 text-blue-700'}`}><UserCheck className="h-4 w-4" /></span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-bold text-slate-900">{row.stage_name || row.full_name}</p>
                            {isPerformerView && folder === 'completed' && row.community && <span className="mt-0.5 inline-flex max-w-full truncate rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold leading-4 text-slate-600 ring-1 ring-slate-200">{row.community}</span>}
                            <p className="truncate text-xs text-slate-500">{row.full_name} · {row.registration_id}</p>
                          </div>
                          {isPerformerView && folder === 'completed' && <span className="flex h-10 min-w-[3.25rem] shrink-0 flex-col items-center justify-center rounded-xl border border-emerald-100 bg-emerald-50 px-2 text-emerald-800" title={`Penampilan ke-${appearanceNumber} di Standupindo Cilegon`}><span className="text-sm font-extrabold leading-none">{appearanceNumber}</span><span className="mt-0.5 text-[9px] font-bold uppercase tracking-wide">Kali</span></span>}
                          {isPerformerView && folder === 'completed' && row.whatsapp && <a href={waLink(row.whatsapp, buildPerformerThankYouMessage(row, openMic, nextOpenMic, appearanceNumber ?? getPerformerAppearanceNumber(row, openMic, registrations, openMics)))} target="_blank" rel="noopener noreferrer" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#25D366] text-white shadow-sm transition hover:bg-[#20bd5a] active:scale-95" aria-label={`Kirim ucapan terima kasih kepada ${row.stage_name || row.full_name} via WhatsApp`} title="Kirim ucapan terima kasih via WhatsApp"><WhatsAppIcon className="h-5 w-5" /></a>}
                          {isPerformerView && folder === 'upcoming' && openMic.status === 'upcoming' && openMic.date >= today && <button type="button" onClick={() => setPendingAction({ row, type: 'return-to-confirmation' })} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 transition hover:bg-blue-100" aria-label={`Kembalikan ${row.stage_name || row.full_name} ke Daftar Konfirmasi`} title="Kembalikan ke Daftar Konfirmasi"><Undo2 className="h-4 w-4" /></button>}
                          {canManage && <div className="flex shrink-0 items-center gap-1">
                            <button type="button" onClick={() => setPendingAction({ row, type: isConfirmed ? 'reject' : 'confirm' })} className={`flex h-9 w-9 items-center justify-center rounded-lg ${isConfirmed ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`} title={isConfirmed ? 'Tolak pendaftar' : 'Konfirmasi pendaftar'} aria-label={isConfirmed ? 'Tolak pendaftar' : 'Konfirmasi pendaftar'}>{isConfirmed ? <X className="h-4 w-4" /> : <Check className="h-4 w-4" />}</button>
                            {isConfirmed && <button type="button" onClick={() => setPendingAction({ row, type: 'attend' })} className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-700" title="Tandai hadir" aria-label="Tandai hadir"><UserCheck className="h-4 w-4" /></button>}
                            <button type="button" onClick={() => setPendingAction({ row, type: 'delete' })} className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-50 text-red-700" title="Hapus pendaftar" aria-label="Hapus pendaftar"><Trash2 className="h-4 w-4" /></button>
                          </div>}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
      {createTarget && (
        <Modal open onClose={() => setCreateTarget(null)} title={createMode === 'host' ? `MC / Host · ${createTarget.title}` : `Tambah Pendaftar · ${createTarget.title}`} size="md" panelClassName={createMode === 'member' ? '!bg-blue-50' : ''}>
          {createMode === 'host' ? (
            <div className="space-y-4">
              <p className="text-sm text-slate-500">Pilih anggota dari profil yang sudah ada. Penugasan ini hanya berlaku untuk Open Mic ini; anggota tidak perlu mendaftar sebagai performer untuk menjadi MC.</p>
              {roleTabs}
              <OpenMicHostManagementModal
                openMic={createTarget}
                komika={komika}
              />
            </div>
          ) : (
          <div className="relative isolate">
            {createMode === 'member' && settings.logo_url && <img src={settings.logo_url} alt="" aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 z-0 h-[min(72vh,24rem)] w-[88%] max-w-[24rem] -translate-x-1/2 -translate-y-1/2 object-contain opacity-[0.12]" />}
          <form onSubmit={createManual} className="relative z-10 space-y-4">
            <p className="text-sm text-slate-500">Pilih anggota Komika bila pendaftar memiliki profil resmi. Pilih umum untuk pendaftar tanpa profil member.</p>
            {roleTabs}
            {createMode === 'general' && (
              <GeneralRegistrantSearch
                registrations={registrations}
                komika={komika}
                onSelect={(registration) => setCreateForm({
                  komika_id: '',
                  full_name: registration.full_name,
                  stage_name: registration.stage_name,
                  community: registration.community ?? '',
                  instagram: registration.instagram ?? '',
                  whatsapp: registration.whatsapp ?? '',
                  notes: '',
                })}
              />
            )}
            {createMode === 'member' && (
              <div className="relative">
                <label className="label-field" htmlFor="p-komika-search">Cari Anggota Komika</label>
                <Search className="absolute left-3 top-[2.65rem] h-4 w-4 text-slate-400" />
                <input
                  id="p-komika-search"
                  value={komikaSearch}
                  onFocus={() => setKomikaSearchFocused(true)}
                  onBlur={() => setTimeout(() => setKomikaSearchFocused(false), 150)}
                  onChange={(event) => {
                    setKomikaSearch(event.target.value);
                    setCreateForm({ ...createForm, komika_id: '' });
                  }}
                  className="input-field pl-10"
                  placeholder="Ketik nama atau stage name"
                  autoComplete="off"
                />
                {komikaSearchFocused && (
                  <div className="absolute left-0 right-0 top-full z-10 mt-1 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
                    {komika.filter((item) => `${item.full_name} ${item.stage_name}`.toLowerCase().includes(komikaSearch.trim().toLowerCase())).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => {
                          setCreateForm({ komika_id: item.id, full_name: item.full_name, stage_name: item.stage_name, community: 'Standupindo Cilegon', instagram: formatInstagramHandle(item.instagram_url ?? ''), whatsapp: item.whatsapp ?? '', notes: '' });
                        }}
                        className="flex min-h-12 w-full flex-col items-start justify-center rounded-lg px-3 py-2 text-left hover:bg-blue-50"
                      >
                        <span className="text-sm font-bold text-slate-900">{item.full_name}</span>
                        <span className="text-xs text-slate-500">{item.stage_name}</span>
                      </button>
                    ))}
                  </div>
                )}
                {createForm.komika_id && <p className="mt-1 text-xs font-semibold text-green-700">Terpilih: {createForm.full_name} — {createForm.stage_name}</p>}
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label-field" htmlFor="p-full-name">Nama lengkap</label>
                <input id="p-full-name" required value={createForm.full_name} onChange={(event) => setCreateForm({ ...createForm, full_name: event.target.value })} className="input-field" />
              </div>
              <div>
                <label className="label-field" htmlFor="p-stage-name">Nama panggung</label>
                <input id="p-stage-name" required value={createForm.stage_name} onChange={(event) => setCreateForm({ ...createForm, stage_name: event.target.value })} className="input-field" />
              </div>
              <div>
                <label className="label-field" htmlFor="p-community">Komunitas</label>
                <CommunityCombobox
                  id="p-community"
                  value={createForm.community}
                  onChange={(event) => setCreateForm({ ...createForm, community: event.target.value })}
                  placeholder="Pilih atau ketik komunitas"
                />
              </div>
              <div>
                <label className="label-field" htmlFor="p-whatsapp">WhatsApp</label>
                <input id="p-whatsapp" value={createForm.whatsapp} onChange={(event) => setCreateForm({ ...createForm, whatsapp: event.target.value })} className="input-field" />
              </div>
              <div>
                <label className="label-field" htmlFor="p-instagram">Instagram</label>
                <input id="p-instagram" value={createForm.instagram} onChange={(event) => setCreateForm({ ...createForm, instagram: formatInstagramHandle(event.target.value) })} className="input-field" placeholder="Username Instagram" />
              </div>
            </div>
            <div>
              <label className="label-field" htmlFor="p-notes">Catatan</label>
              <textarea id="p-notes" value={createForm.notes} onChange={(event) => setCreateForm({ ...createForm, notes: event.target.value })} className="input-field min-h-24" />
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setCreateTarget(null)} className="btn-secondary flex-1">Batal</button>
              <button type="submit" disabled={saving || (createMode === 'member' && !createForm.komika_id)} className="btn-primary flex-1">{saving ? 'Menyimpan...' : 'Simpan Pendaftar'}</button>
            </div>
          </form>
          </div>
          )}
        </Modal>
      )}
      {notice && <Modal open={Boolean(notice)} onClose={() => setNotice(null)} title="Pendaftar" size="sm"><div className="space-y-4"><div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold leading-6 text-amber-800">{notice.message}</div><button type="button" onClick={() => setNotice(null)} className="btn-primary w-full">Mengerti</button></div></Modal>}
      {pendingAction && (
        <Modal
          open
          onClose={() => setPendingAction(null)}
          title={pendingAction.type === 'delete' ? 'Hapus Pendaftar?' : isReturningPerformer ? 'Kembalikan ke Daftar Konfirmasi?' : 'Konfirmasi Aksi'}
          size="sm"
        >
          <div className="space-y-4">
            <div className={`rounded-2xl border p-4 ${pendingAction.type === 'delete' || pendingAction.type === 'reject' ? 'border-red-200 bg-red-50' : pendingAction.type === 'attend' ? 'border-emerald-200 bg-emerald-50' : 'border-blue-200 bg-blue-50'}`}>
              <p className={`font-extrabold ${pendingAction.type === 'delete' || pendingAction.type === 'reject' ? 'text-red-800' : pendingAction.type === 'attend' ? 'text-emerald-800' : 'text-blue-800'}`}>
                {pendingAction.type === 'delete' ? 'Hapus Pendaftar' : pendingAction.type === 'reject' ? 'Pendaftar Tidak Hadir' : pendingAction.type === 'attend' ? 'Tandai Hadir' : isReturningPerformer ? 'Batalkan Tanda Hadir' : 'Konfirmasi Pendaftar'}
              </p>
              <p className={`mt-1 text-xs ${pendingAction.type === 'delete' || pendingAction.type === 'reject' ? 'text-red-700' : pendingAction.type === 'attend' ? 'text-emerald-700' : 'text-blue-700'}`}>
                {isReturningPerformer ? 'Status konfirmasi tetap aktif; data Komika tidak diubah.' : 'Periksa kembali data sebelum melanjutkan aksi.'}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="grid gap-3 text-sm">
                <div><p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Nama Lengkap</p><p className="mt-1 font-bold text-slate-900">{pendingAction.row.full_name || '—'}</p></div>
                <div><p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Nama Panggung</p><p className="mt-1 font-semibold text-slate-800">{pendingAction.row.stage_name || '—'}</p></div>
                <div><p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Komunitas</p><p className={`mt-1 ${pendingAction.row.community ? 'font-semibold text-slate-800' : 'text-slate-400'}`}>{pendingAction.row.community || 'Belum diisi'}</p></div>
                <div><p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Catatan</p><p className={`mt-1 whitespace-pre-line leading-6 ${pendingAction.row.notes ? 'text-slate-800' : 'text-slate-400'}`}>{pendingAction.row.notes || 'Tidak ada catatan.'}</p></div>
              </div>
              <div className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-t border-slate-200 pt-3 text-xs">
                <span className="text-slate-500">Registration ID</span><strong className="text-right font-mono text-slate-800">{pendingAction.row.registration_id}</strong>
                <span className="text-slate-500">Status</span><strong className="text-right text-slate-800">{pendingAction.row.status === 'pending' ? 'Menunggu' : pendingAction.row.status === 'confirmed' ? 'Terkonfirmasi' : 'Ditolak'}</strong>
                <span className="text-slate-500">Kehadiran</span><strong className="text-right text-slate-800">{pendingAction.row.attendance_status === 'attended' ? 'Hadir' : 'Belum hadir'}</strong>
              </div>
            </div>
            {pendingAction.type !== 'delete' && pendingAction.row.whatsapp && <a href={buildWhatsAppLink(pendingAction.row.whatsapp, pendingAction.row.full_name, pendingOpenMic?.title ?? '', pendingOpenMic?.venue ?? '')} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 rounded-xl bg-green-50 px-4 py-3 text-sm font-bold text-green-700 ring-1 ring-green-200"><WhatsAppIcon className="h-4 w-4" /> Hubungi via WhatsApp</a>}
            <p className={`text-sm ${pendingAction.type === 'delete' || pendingAction.type === 'reject' ? 'font-semibold text-red-700' : pendingAction.type === 'attend' ? 'font-semibold text-emerald-700' : isReturningPerformer ? 'font-semibold text-blue-700' : 'text-slate-600'}`}>
              {pendingAction.type === 'delete' ? 'Data pendaftar akan dihapus dan tidak dapat dikembalikan.' : isReturningPerformer ? 'Performer akan keluar dari tab Saat Ini dan kembali ke Daftar Konfirmasi.' : `Yakin ingin ${pendingAction.type === 'confirm' ? 'mengonfirmasi' : pendingAction.type === 'reject' ? 'menolak' : 'menandai hadir'} pendaftar ini?`}
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setPendingAction(null)} className="btn-secondary flex-1">Batal</button>
              <button type="button" onClick={() => void performAction()} className={`flex-1 rounded-xl px-4 py-3 text-sm font-extrabold text-white ${pendingAction.type === 'delete' || pendingAction.type === 'reject' ? 'bg-red-600 hover:bg-red-700' : pendingAction.type === 'attend' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-blue-600 hover:bg-blue-700'}`}>
                {pendingAction.type === 'delete' ? 'Ya, Hapus Pendaftar' : isReturningPerformer ? 'Ya, Kembalikan' : 'Ya, lanjutkan'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- retained legacy view; current route renders PolishedOpenMicRosterView.
function CompactOpenMicRosterView({ mode, openMics, registrations, loading, onReload }: { mode: 'registrants' | 'performers'; openMics: OpenMic[]; registrations: OpenMicRegistration[]; loading: boolean; onReload: () => Promise<void> }) {
  const { confirm, showAlert } = useAppDialog();
  const [selectedOpenMicId, setSelectedOpenMicId] = useState('all');
  const [search, setSearch] = useState('');
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [pendingAction, setPendingAction] = useState<{ row: OpenMicRegistration; type: 'confirm' | 'reject' | 'attend' | 'delete' } | null>(null);
  const [createTarget, setCreateTarget] = useState<OpenMic | null>(null);
  const [createForm, setCreateForm] = useState({ full_name: '', stage_name: '', whatsapp: '' });
  const isPerformerView = mode === 'performers';
  const rows = registrations.filter((row) => isPerformerView ? row.status === 'confirmed' && row.attendance_status === 'attended' : row.attendance_status !== 'attended').filter((row) => {
    const query = search.trim().toLowerCase();
    return (selectedOpenMicId === 'all' || row.open_mic_id === selectedOpenMicId) && (!query || `${row.full_name} ${row.stage_name} ${row.registration_id}`.toLowerCase().includes(query));
  });
  const groups = openMics.map((openMic) => ({ openMic, rows: rows.filter((row) => row.open_mic_id === openMic.id), allRows: registrations.filter((row) => row.open_mic_id === openMic.id) })).filter((group) => isPerformerView ? group.rows.length > 0 : selectedOpenMicId === 'all' || group.rows.length > 0 || group.allRows.length === 0);

  async function performAction() {
    if (!pendingAction) return;
    const action = pendingAction;
    setPendingAction(null);
    if (action.type === 'delete') await supabase.from('open_mic_registrations').delete().eq('id', action.row.id);
    else await supabase.from('open_mic_registrations').update({ ...(action.type === 'attend' ? { attendance_status: 'attended' } : { status: action.type === 'confirm' ? 'confirmed' : 'rejected' }), updated_at: new Date().toISOString() }).eq('id', action.row.id);
    await onReload();
  }

  async function createManualRegistration(event: React.FormEvent) {
    event.preventDefault();
    if (!createTarget || !createForm.full_name.trim() || !createForm.stage_name.trim()) return;
    if (!await confirm(`Yakin ingin menambahkan ${createForm.full_name.trim()} sebagai pendaftar?`, { title: 'Tambah Pendaftar', confirmLabel: 'Ya, Tambahkan' })) return;
    const { data: sequence } = await supabase.rpc('next_open_mic_reg_seq');
    const number = createTarget.title.match(/#?(\d+)/)?.[1] ?? '00';
    const { error } = await supabase.from('open_mic_registrations').insert({ registration_id: `OM${number}-${String((sequence as number) ?? 1).padStart(4, '0')}`, open_mic_id: createTarget.id, full_name: createForm.full_name.trim(), stage_name: createForm.stage_name.trim(), whatsapp: createForm.whatsapp.trim() || null, status: 'pending', attendance_status: 'unmarked' });
    if (error) { await showAlert('Pendaftar gagal ditambahkan.', { title: 'Gagal Menambahkan', variant: 'error' }); return; }
    setCreateForm({ full_name: '', stage_name: '', whatsapp: '' });
    setCreateTarget(null);
    await onReload();
  }

  return (
    <div className="space-y-4">
      <div><p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-blue-700">Open Mic Workspace</p><h1 className="mt-1 text-2xl font-extrabold text-slate-950">{isPerformerView ? 'Performer Open Mic' : 'Pendaftar Open Mic'}</h1><p className="mt-1 text-sm text-slate-500">{isPerformerView ? 'Daftar peserta yang sudah hadir.' : 'Kelola pendaftar langsung per Open Mic.'}</p></div>
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"><select value={selectedOpenMicId} onChange={(event) => setSelectedOpenMicId(event.target.value)} className="input-field"><option value="all">Semua Open Mic</option>{openMics.map((openMic) => <option key={openMic.id} value={openMic.id}>{openMic.title} · {formatDate(openMic.date)} · {openMic.venue}</option>)}</select><div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} className="input-field pl-10" placeholder="Cari pendaftar..." /></div>{!isPerformerView && selectedOpenMicId !== 'all' && <button type="button" onClick={() => setCreateTarget(openMics.find((openMic) => openMic.id === selectedOpenMicId) ?? null)} className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm" title="Tambah pendaftar" aria-label="Tambah pendaftar"><Plus className="h-5 w-5" /></button>}</div>
      {loading ? <div className="space-y-2">{[1, 2].map((item) => <div key={item} className="h-24 animate-pulse rounded-2xl bg-slate-100" />)}</div> : groups.length === 0 ? <AdminEmptyState title={isPerformerView ? 'Belum ada performer.' : 'Belum ada pendaftar.'} /> : <div className="space-y-3">{groups.map(({ openMic, rows: groupRows, allRows }) => { const isCollapsed = collapsed.has(openMic.id); const pendingCount = allRows.filter((row) => row.status === 'pending').length; const confirmedCount = allRows.filter((row) => row.status === 'confirmed' && row.attendance_status !== 'attended').length; const attendedCount = allRows.filter((row) => row.attendance_status === 'attended').length; return <section key={openMic.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><button type="button" onClick={() => setCollapsed((current) => { const next = new Set(current); if (next.has(openMic.id)) next.delete(openMic.id); else next.add(openMic.id); return next; })} className="flex w-full items-center justify-between gap-3 bg-slate-50/80 p-4 text-left"><div className="min-w-0"><h2 className="truncate text-base font-extrabold text-slate-900">{openMic.title}</h2><p className="mt-0.5 truncate text-xs text-slate-500">{formatDate(openMic.date)} · {openMic.venue}</p><div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-bold"><span className="rounded-full bg-slate-100 px-2 py-1 text-slate-600">{groupRows.length} aktif</span>{pendingCount > 0 && <span className="rounded-full bg-amber-50 px-2 py-1 text-amber-700">{pendingCount} menunggu</span>}{confirmedCount > 0 && <span className="rounded-full bg-blue-50 px-2 py-1 text-blue-700">{confirmedCount} terkonfirmasi</span>}{attendedCount > 0 && <span className="rounded-full bg-emerald-50 px-2 py-1 text-emerald-700">{attendedCount} performer</span>}</div></div><ChevronRight className={`h-5 w-5 shrink-0 text-slate-400 transition-transform ${isCollapsed ? '' : 'rotate-90'}`} /></button>{!isCollapsed && <div className="divide-y divide-slate-100">{groupRows.length === 0 ? <div className="p-5 text-center text-sm text-slate-500">Belum ada pendaftar. Gunakan tombol tambah pada menu Pendaftar sebelumnya.</div> : groupRows.map((row) => { const isPending = row.status === 'pending'; const isConfirmed = row.status === 'confirmed'; return <div key={row.id} className="flex items-center gap-2.5 p-3 sm:gap-3 sm:p-4"><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${row.attendance_status === 'attended' ? 'bg-emerald-50 text-emerald-700' : isPending ? 'bg-amber-50 text-amber-700' : 'bg-blue-50 text-blue-700'}`}><UserCheck className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-slate-900">{row.stage_name || row.full_name}</p><p className="truncate text-xs text-slate-500">{row.full_name} · {row.registration_id}</p></div><span className={`hidden shrink-0 rounded-full px-2 py-1 text-[10px] font-bold sm:inline-flex ${row.attendance_status === 'attended' ? 'bg-emerald-50 text-emerald-700' : isPending ? 'bg-amber-50 text-amber-700' : row.status === 'rejected' ? 'bg-red-50 text-red-700' : 'bg-blue-50 text-blue-700'}`}>{row.attendance_status === 'attended' ? 'Hadir' : isPending ? 'Menunggu' : row.status === 'rejected' ? 'Ditolak' : 'Terkonfirmasi'}</span>      {!isPerformerView && <div className="flex shrink-0 items-center gap-1"><button type="button" onClick={() => setPendingAction({ row, type: isConfirmed ? 'reject' : 'confirm' })} className={`flex h-9 w-9 items-center justify-center rounded-lg ${isConfirmed ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`} title={isConfirmed ? 'Tolak pendaftar' : 'Konfirmasi pendaftar'} aria-label={isConfirmed ? 'Tolak pendaftar' : 'Konfirmasi pendaftar'}>{isConfirmed ? <X className="h-4 w-4" /> : <Check className="h-4 w-4" />}</button>{isConfirmed && <button type="button" onClick={() => setPendingAction({ row, type: 'attend' })} className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-700" title="Tandai hadir" aria-label="Tandai hadir"><UserCheck className="h-4 w-4" /></button>}<button type="button" onClick={() => setPendingAction({ row, type: 'delete' })} className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-50 text-red-700" title="Hapus pendaftar" aria-label="Hapus pendaftar"><Trash2 className="h-4 w-4" /></button></div>}</div>; })}</div>}</section>; })}</div>}
      {createTarget && <Modal open={Boolean(createTarget)} onClose={() => setCreateTarget(null)} title={`Tambah Pendaftar · ${createTarget.title}`} size="sm"><form onSubmit={createManualRegistration} className="space-y-4"><div><label className="label-field" htmlFor="compact-full-name">Nama lengkap</label><input id="compact-full-name" required value={createForm.full_name} onChange={(event) => setCreateForm({ ...createForm, full_name: event.target.value })} className="input-field" /></div><div><label className="label-field" htmlFor="compact-stage-name">Nama panggung</label><input id="compact-stage-name" required value={createForm.stage_name} onChange={(event) => setCreateForm({ ...createForm, stage_name: event.target.value })} className="input-field" /></div><div><label className="label-field" htmlFor="compact-whatsapp">WhatsApp</label><input id="compact-whatsapp" value={createForm.whatsapp} onChange={(event) => setCreateForm({ ...createForm, whatsapp: event.target.value })} className="input-field" /></div><div className="flex gap-2"><button type="button" onClick={() => setCreateTarget(null)} className="btn-secondary flex-1">Batal</button><button type="submit" className="btn-primary flex-1">Tambah</button></div></form></Modal>}
      {pendingAction && <Modal open={Boolean(pendingAction)} onClose={() => setPendingAction(null)} title="Konfirmasi Aksi" size="sm"><div className="space-y-4"><div className="rounded-2xl border border-slate-200 bg-slate-50 p-4"><p className="font-extrabold text-slate-900">{pendingAction.row.full_name}</p><p className="mt-1 text-sm text-slate-600">{pendingAction.row.stage_name} · {pendingAction.row.registration_id}</p><p className="mt-1 text-xs text-slate-500">{pendingAction.row.community || 'Komunitas belum diisi'}</p></div>{pendingAction.row.whatsapp && <a href={waLink(pendingAction.row.whatsapp)} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 rounded-xl bg-green-50 px-4 py-3 text-sm font-bold text-green-700 ring-1 ring-green-200"><WhatsAppIcon className="h-4 w-4" /> Hubungi via WhatsApp</a>}<p className="text-sm text-slate-600">Yakin ingin {pendingAction.type === 'confirm' ? 'mengonfirmasi' : pendingAction.type === 'reject' ? 'menolak' : pendingAction.type === 'attend' ? 'menandai hadir' : 'menghapus'} pendaftar ini?</p><div className="flex gap-2"><button type="button" onClick={() => setPendingAction(null)} className="btn-secondary flex-1">Batal</button><button type="button" onClick={() => void performAction()} className="btn-primary flex-1">Ya, lanjutkan</button></div></div></Modal>}
    </div>
  );
}

function RegistrantsView({ openMicId, komika, onBack, initialRegistrationId }: { openMicId: string; komika: Komika[]; onBack: () => void; initialRegistrationId?: string | null }) {
  const { confirm } = useAppDialog();
  const { settings } = useSiteSettings();
  const [openMic, setOpenMic] = useState<OpenMic | null>(null);
  const [rows, setRows] = useState<OpenMicRegistration[]>([]);
  const [loading, setLoading] = useState(true);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualSaving, setManualSaving] = useState(false);
  const [manualForm, setManualForm] = useState({ komika_id: '', full_name: '', stage_name: '', community: '', instagram: '', whatsapp: '', notes: '' });
  const [filter, setFilter] = useState<'all' | 'pending' | 'confirmed' | 'rejected'>('all');
  const [search, setSearch] = useState('');
  const [viewReg, setViewReg] = useState<OpenMicRegistration | null>(null);
  const [confirmReg, setConfirmReg] = useState<{ reg: OpenMicRegistration; action: 'confirmed' | 'rejected' } | null>(null);
  const [notice, setNotice] = useState<{ message: string; variant: StatusBannerVariant } | null>(null);
  const notify = (message: string, variant: StatusBannerVariant) => setNotice({ message, variant });
  const [attendanceSaving, setAttendanceSaving] = useState(false);
  const [manualMode, setManualMode] = useState<'general' | 'member'>('general');
  const [komikaSearch, setKomikaSearch] = useState('');
  const [komikaSearchFocused, setKomikaSearchFocused] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [m, r] = await Promise.all([
      supabase.from('open_mics').select('*').eq('id', openMicId).maybeSingle(),
      supabase.from('open_mic_registrations').select('*').eq('open_mic_id', openMicId).order('created_at', { ascending: false }),
    ]);
    setOpenMic((m.data as OpenMic) ?? null);
    const registrations = (r.data as OpenMicRegistration[]) ?? [];
    setRows(registrations);
    if (initialRegistrationId) {
      const target = registrations.find((row) => row.id === initialRegistrationId);
      if (target) setViewReg(target);
      else notify('Pendaftar Open Mic dari notifikasi sudah tidak tersedia atau tidak dapat diakses.', 'warning');
    }
    setLoading(false);
  }, [initialRegistrationId, openMicId]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const channel = supabase.channel(`registrants-${openMicId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'open_mic_registrations', filter: `open_mic_id=eq.${openMicId}` }, () => void load())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'open_mic_registrations', filter: `open_mic_id=eq.${openMicId}` }, () => void load())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [openMicId, load]);

  async function updateRegistration(id: string, status: 'confirmed' | 'rejected') {
    setNotice(null);
    const { error } = await supabase.from('open_mic_registrations').update({ status, updated_at: new Date().toISOString() }).eq('id', id);
    if (error) { notify('Perubahan gagal disimpan.', 'error'); return; }
    setRows((prev) => prev.map((r) => r.id === id ? { ...r, status } : r));
    notify(status === 'confirmed' ? 'Pendaftar dikonfirmasi.' : 'Pendaftar ditolak.', 'success');
  }

  async function updateAttendance(id: string, attendance_status: AttendanceStatus) {
    const { error } = await supabase.from('open_mic_registrations').update({ attendance_status, updated_at: new Date().toISOString() }).eq('id', id);
    if (error) { notify('Status kehadiran gagal disimpan.', 'error'); return; }
    setRows((prev) => prev.map((r) => r.id === id ? { ...r, attendance_status } : r));
    setViewReg((prev) => prev?.id === id ? { ...prev, attendance_status } : prev);
    notify(attendance_status === 'attended' ? 'Pendaftar ditandai hadir.' : 'Pendaftar ditandai tidak hadir.', 'success');
  }

  async function toggleAllAttendance() {
    const confirmedRows = rows.filter((row) => row.status === 'confirmed');
    if (confirmedRows.length === 0) return;
    const allAttended = confirmedRows.every((row) => row.attendance_status === 'attended');
    const attendance_status: AttendanceStatus = allAttended ? 'unmarked' : 'attended';
    setAttendanceSaving(true);
    const { error } = await supabase.from('open_mic_registrations').update({ attendance_status, updated_at: new Date().toISOString() }).eq('open_mic_id', openMicId).eq('status', 'confirmed');
    setAttendanceSaving(false);
    if (error) { notify('Status kehadiran gagal diperbarui.', 'error'); return; }
    setRows((prev) => prev.map((row) => row.status === 'confirmed' ? { ...row, attendance_status } : row));
    setViewReg((prev) => prev && prev.status === 'confirmed' ? { ...prev, attendance_status } : prev);
    notify(allAttended ? 'Tanda hadir semua dibatalkan.' : 'Semua pendaftar terkonfirmasi ditandai hadir.', 'success');
  }

  async function addManualRegistration(event: React.FormEvent) {
    event.preventDefault();
    if (!openMic || !manualForm.full_name.trim() || !manualForm.stage_name.trim()) return;
    setManualSaving(true);
    const { data: seqData } = await supabase.rpc('next_open_mic_reg_seq');
    const seq = (seqData as number) ?? 1;
    const omNum = openMic.title.match(/#?(\d+)/)?.[1] ?? '00';
    const registrationId = `OM${omNum}-${String(seq).padStart(4, '0')}`;
    const { error } = await supabase.from('open_mic_registrations').insert({
      registration_id: registrationId,
      open_mic_id: openMic.id,
      komika_id: manualForm.komika_id || null,
      full_name: manualForm.full_name.trim(),
      stage_name: manualForm.stage_name.trim(),
      community: manualForm.community.trim() || null,
      instagram: manualForm.instagram.trim() || null,
      whatsapp: manualForm.whatsapp.trim() || null,
      notes: manualForm.notes.trim() || null,
      status: 'confirmed',
      attendance_status: 'unmarked',
    });
    setManualSaving(false);
    if (error) { notify('Pendaftar manual gagal ditambahkan.', 'error'); return; }
    setManualForm({ komika_id: '', full_name: '', stage_name: '', community: '', instagram: '', whatsapp: '', notes: '' });
    setManualMode('general');
    setKomikaSearch('');
    setKomikaSearchFocused(false);
    setManualOpen(false);
    notify('Pendaftar manual berhasil ditambahkan.', 'success');
    await load();
  }

  async function deleteRegistration(id: string) {
    if (!await confirm('Hapus pendaftar ini? Data pendaftar akan dihapus.', { title: 'Hapus Pendaftar?', destructive: true, confirmLabel: 'Ya, Hapus' })) return;
    const { error } = await supabase.from('open_mic_registrations').delete().eq('id', id);
    if (error) { notify('Gagal menghapus pendaftar.', 'error'); return; }
    notify('Pendaftar dihapus.', 'success');
    setViewReg(null);
    await load();
  }

  const filtered = rows
    .filter((r) => filter === 'all' || r.status === filter)
    .filter((r) => {
      if (!search) return true;
      const q = search.toLowerCase();
      return r.full_name.toLowerCase().includes(q) || r.stage_name.toLowerCase().includes(q) || r.registration_id.toLowerCase().includes(q);
    });

  const counts = {
    all: rows.length,
    pending: rows.filter((r) => r.status === 'pending').length,
    confirmed: rows.filter((r) => r.status === 'confirmed').length,
    rejected: rows.filter((r) => r.status === 'rejected').length,
  };

  const filterTabs: { key: typeof filter; label: string }[] = [
    { key: 'all', label: 'Semua' },
    { key: 'pending', label: 'Menunggu' },
    { key: 'confirmed', label: 'Terkonfirmasi' },
    { key: 'rejected', label: 'Ditolak' },
  ];

  const printRows = rows.filter((row) => row.status === 'confirmed');
  const matchingKomika = komika
    .filter((row) => row.status === 'active')
    .filter((row) => `${row.full_name} ${row.stage_name}`.toLowerCase().includes(komikaSearch.trim().toLowerCase()));

  return (
    <div className="space-y-5">
      <button onClick={onBack} className="flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-blue-700">
        <ArrowLeft className="h-5 w-5" /> <span className="text-slate-900">Pendaftar</span>
      </button>

      <div>
        <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-blue-700">Open Mic Workspace</p>
        <h2 className="mt-1 text-2xl font-extrabold text-slate-950">Pendaftar Open Mic</h2>
        <p className="mt-1 text-sm text-slate-500">Kelola pendaftar, status konfirmasi, dan kehadiran untuk Open Mic terpilih.</p>
      </div>

      {openMic && (
        <div className="rounded-2xl bg-white p-5 shadow-soft ring-1 ring-slate-200/70">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              {openMic.poster ? <img src={openMic.poster} alt={`Poster ${openMic.title}`} className="h-14 w-20 shrink-0 rounded-xl object-cover ring-1 ring-slate-200" /> : <div className="flex h-14 w-20 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100"><Mic className="h-6 w-6" /></div>}
              <div className="min-w-0">
                <h1 className="truncate text-xl font-extrabold text-slate-900">{openMic.title}</h1>
              <p className="mt-1 text-sm text-slate-500">{formatDate(openMic.date)} · {openMic.venue}</p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap justify-end gap-2"><button onClick={() => window.print()} className="btn-secondary !rounded-xl !px-3 !py-2.5 text-xs sm:text-sm"><Printer className="h-4 w-4" /><span className="hidden sm:inline">Print</span></button><button onClick={() => setManualOpen(true)} className="btn-primary !rounded-xl !px-3 !py-2.5 text-xs sm:text-sm"><UserPlus className="h-4 w-4" /><span className="hidden sm:inline">Tambah Manual</span><span className="sm:hidden">Tambah</span></button></div>
          </div>
          <div className="mt-3 flex flex-wrap gap-4 text-sm">
            <span className="font-semibold text-slate-700">{counts.all} Pendaftar</span>
            {counts.pending > 0 && <span className="font-semibold text-amber-600">{counts.pending} Menunggu</span>}
            {counts.confirmed > 0 && <span className="font-semibold text-green-600">{counts.confirmed} Terkonfirmasi</span>}
            {counts.rejected > 0 && <span className="font-semibold text-red-600">{counts.rejected} Ditolak</span>}
          </div>
          <label className="mt-4 flex w-full cursor-pointer items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-3 py-2.5 text-sm font-semibold text-green-800 sm:w-fit">
            <input type="checkbox" checked={rows.filter((row) => row.status === 'confirmed').length > 0 && rows.filter((row) => row.status === 'confirmed').every((row) => row.attendance_status === 'attended')} onChange={() => void toggleAllAttendance()} disabled={attendanceSaving || rows.filter((row) => row.status === 'confirmed').length === 0} className="h-4 w-4 rounded border-green-300 text-green-600 focus:ring-green-500" />
            <span>{attendanceSaving ? 'Menyimpan...' : 'Tandai hadir semua'}</span>
          </label>
        </div>
      )}

      {notice && (
        <StatusBanner message={notice.message} variant={notice.variant} onDismiss={() => setNotice(null)} floating />
      )}

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama atau stage name..." className="input-field pl-10" />
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {filterTabs.map((tab) => (
          <button key={tab.key} onClick={() => setFilter(tab.key)} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${filter === tab.key ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}>
            {tab.label} <span className={`ml-1 ${filter === tab.key ? 'text-blue-100' : 'text-slate-400'}`}>{counts[tab.key]}</span>
          </button>
        ))}
      </div>

      {loading && <div className="space-y-3">{[1,2,3].map((n) => <div key={n} className="h-32 skeleton" />)}</div>}

      {!loading && filtered.length === 0 && (
        <div className="rounded-2xl bg-white p-10 text-center ring-1 ring-slate-200/70">
          <Users className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 font-bold text-slate-700">Belum Ada Pendaftar</p>
          <p className="mt-1 text-sm text-slate-400">Belum ada komika yang mendaftar untuk Open Mic ini.</p>
        </div>
      )}

      {!loading && filtered.length > 0 && (
        <div className="hidden overflow-hidden rounded-2xl bg-white shadow-soft ring-1 ring-slate-200/70 lg:block">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <tr><th className="px-5 py-4">Hadir</th><th className="px-5 py-4">Nama</th><th className="px-5 py-4">Stage Name</th><th className="px-5 py-4">Komunitas</th><th className="px-5 py-4">Reg. ID</th><th className="px-5 py-4">Status</th><th className="px-5 py-4 text-right">Aksi</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-4"><input type="checkbox" checked={r.attendance_status === 'attended'} onChange={() => void updateAttendance(r.id, r.attendance_status === 'attended' ? 'unmarked' : 'attended')} className="h-4 w-4 rounded border-slate-300 text-blue-600" aria-label={`Tandai ${r.full_name} hadir`} /></td>
                    <td className="px-5 py-4"><div className="flex items-center gap-2"><span className="font-semibold text-slate-800">{r.full_name}</span><AttendanceBadge status={r.attendance_status} /></div></td>
                    <td className="px-5 py-4 text-slate-700">{r.stage_name}</td>
                    <td className="px-5 py-4 text-slate-600">{r.community || '—'}</td>
                    <td className="px-5 py-4 font-mono text-xs text-blue-700">{r.registration_id}</td>
                    <td className="px-5 py-4"><StatusBadge status={r.status} /></td>
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-1">
                        <button onClick={() => setViewReg(r)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" title="Lihat Detail"><Eye className="h-4 w-4" /></button>
                        {r.status === 'pending' && (
                          <>
                            <button onClick={() => setConfirmReg({ reg: r, action: 'confirmed' })} className="rounded-lg p-2 text-green-600 hover:bg-green-50" title="Konfirmasi"><Check className="h-4 w-4" /></button>
                            <button onClick={() => setConfirmReg({ reg: r, action: 'rejected' })} className="rounded-lg p-2 text-red-600 hover:bg-red-50" title="Tolak"><X className="h-4 w-4" /></button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!loading && filtered.length > 0 && (
        <div className="space-y-3 lg:hidden">
          {filtered.map((r) => (
            <div key={r.id} className="rounded-2xl bg-white p-3.5 shadow-soft ring-1 ring-slate-200/70">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex min-w-0 items-center gap-2"><p className="truncate font-bold text-slate-900">{r.full_name}</p><AttendanceBadge status={r.attendance_status} /></div>
                  <p className="truncate text-sm text-slate-500">{r.stage_name}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <StatusBadge status={r.status} />
                  <button onClick={() => setViewReg(r)} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-blue-50 hover:text-blue-700" title="Lihat Detail" aria-label={`Lihat detail ${r.full_name}`}><Eye className="h-4 w-4" /></button>
                </div>
              </div>
              <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                {r.community && <span className="max-w-[52%] truncate">{r.community}</span>}
                {r.community && <span className="text-slate-300">•</span>}
                <span className="font-mono text-blue-700">{r.registration_id}</span>
                <input type="checkbox" checked={r.attendance_status === 'attended'} onChange={() => void updateAttendance(r.id, r.attendance_status === 'attended' ? 'unmarked' : 'attended')} className="h-4 w-4 rounded border-slate-300 text-blue-600" aria-label={`Tandai ${r.full_name} hadir`} />
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="print-sheet thermal-registration-sheet">
        <div className="print-brand">        <img src={settings.logo_url || LOGO_URL} alt="Logo Standupindo Cilegon" /><div><h1>{openMic?.title ?? 'Open Mic'}</h1><p>{openMic ? `${openMic.venue} · ${formatDate(openMic.date)} · ${openMic.time} WIB` : ''}</p></div></div>
        <table>
          <thead><tr><th className="print-check">Cek</th><th>No.</th><th>Nama</th><th>Nama Panggung</th><th>Komunitas</th><th>Catatan</th></tr></thead>
          <tbody>{printRows.map((row, index) => <tr key={row.id}><td className="print-check">□</td><td>{index + 1}</td><td>{row.full_name}</td><td>{row.stage_name}</td><td>{row.community || 'Umum'}</td><td>{row.notes || ''}</td></tr>)}</tbody>
        </table>
      </div>

      <Modal open={Boolean(viewReg)} onClose={() => setViewReg(null)} title="Detail Pendaftar" size="md">
        {viewReg && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-100 p-3.5">
              <p className="text-base font-bold text-slate-900">{viewReg.full_name}</p>
              <p className="mt-0.5 text-sm font-medium text-slate-600">{viewReg.stage_name}</p>
            </div>
            <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 text-sm">
              <span className="font-medium text-slate-600">Komunitas</span><span className="text-right font-medium text-slate-800">{viewReg.community || '—'}</span>
              {viewReg.whatsapp && <><span className="font-medium text-slate-600">WhatsApp</span><a href={buildWhatsAppLink(viewReg.whatsapp, viewReg.full_name, openMic?.title ?? '', openMic?.venue ?? '')} target="_blank" rel="noopener noreferrer" className="flex items-center justify-end gap-1 font-bold text-green-700 hover:text-green-900">{viewReg.whatsapp} <ExternalLink className="h-3.5 w-3.5" /></a></>}
              {!viewReg.whatsapp && <><span className="font-medium text-slate-600">WhatsApp</span><span className="text-right font-medium text-slate-500">Tidak tersedia</span></>}
              {viewReg.instagram && <><span className="font-medium text-slate-600">Instagram</span><a href={buildInstagramLink(viewReg.instagram)} target="_blank" rel="noopener noreferrer" className="flex items-center justify-end gap-1 font-medium text-blue-700 hover:text-blue-800">{viewReg.instagram} <ExternalLink className="h-3.5 w-3.5" /></a></>}
              {viewReg.notes && <><span className="font-medium text-slate-600">Catatan</span><span className="text-right font-medium text-slate-800">{viewReg.notes}</span></>}
              {openMic && <><span className="font-medium text-slate-600">Open Mic</span><span className="text-right font-medium text-slate-800">{openMic.title}</span><span className="font-medium text-slate-600">Tanggal</span><span className="text-right font-medium text-slate-800">{formatDate(openMic.date)}</span></>}
              <span className="font-medium text-slate-600">Reg. ID</span><span className="text-right font-mono text-xs font-bold text-blue-700">{viewReg.registration_id}</span>
              <span className="font-medium text-slate-600">Status</span><span className="flex justify-end"><StatusBadge status={viewReg.status} /></span>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-100 p-3.5">
              <div className="flex items-center justify-between gap-3">
                <div><p className="text-sm font-bold text-slate-900">Kehadiran</p><p className="mt-0.5 text-xs font-medium text-slate-600">Catatan internal admin</p></div>
                <span className={`text-xs font-bold ${viewReg.attendance_status === 'attended' ? 'text-green-600' : viewReg.attendance_status === 'absent' ? 'text-red-600' : 'text-slate-500'}`}>{viewReg.attendance_status === 'attended' ? 'Hadir' : viewReg.attendance_status === 'absent' ? 'Tidak Hadir' : 'Belum Dicek'}</span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button onClick={() => { void updateAttendance(viewReg.id, 'attended'); }} className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${viewReg.attendance_status === 'attended' ? 'bg-green-600 text-white' : 'bg-white text-green-700 ring-1 ring-green-200 hover:bg-green-50'}`}>Hadir</button>
                <button onClick={() => { void updateAttendance(viewReg.id, 'absent'); }} className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${viewReg.attendance_status === 'absent' ? 'bg-red-600 text-white' : 'bg-white text-red-700 ring-1 ring-red-200 hover:bg-red-50'}`}>Tidak Hadir</button>
              </div>
            </div>
            <div className="space-y-2 border-t border-slate-100 pt-3">
              {viewReg.whatsapp && (
                <a href={buildWhatsAppLink(viewReg.whatsapp, viewReg.full_name, openMic?.title ?? '', openMic?.venue ?? '')} target="_blank" rel="noopener noreferrer" className="flex w-full items-center justify-center gap-2 rounded-xl bg-green-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-green-700">
                  <WhatsAppIcon className="h-4 w-4" /> Hubungi via WhatsApp
                </a>
              )}
              {viewReg.status === 'pending' ? (
                <div className="flex gap-3">
                  <button onClick={() => { setConfirmReg({ reg: viewReg, action: 'rejected' }); setViewReg(null); }} className="flex-1 rounded-xl bg-red-50 px-5 py-3 text-sm font-semibold text-red-700 transition hover:bg-red-100">Tolak</button>
                  <button onClick={() => { setConfirmReg({ reg: viewReg, action: 'confirmed' }); setViewReg(null); }} className="flex-1 rounded-xl bg-green-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-green-700">Konfirmasi</button>
                </div>
              ) : (
                <button onClick={() => deleteRegistration(viewReg.id)} className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-50 px-5 py-3 text-sm font-semibold text-red-700 transition hover:bg-red-100">
                  <Trash2 className="h-4 w-4" /> Hapus Pendaftar
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal open={manualOpen} onClose={() => setManualOpen(false)} title="Tambah Pendaftar Manual" size="md">
        <form onSubmit={addManualRegistration} className="space-y-3">
          <p className="mb-4 text-sm text-slate-500">Pilih Komika anggota bila pendaftar memiliki profil resmi. Kosongkan untuk pendaftar umum.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <span className="label-field">Jenis Pendaftar</span>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => { setManualMode('general'); setManualForm({ komika_id: '', full_name: '', stage_name: '', community: '', instagram: '', whatsapp: '', notes: '' }); setKomikaSearch(''); setKomikaSearchFocused(false); }} className={`rounded-xl border px-3 py-3 text-sm font-bold transition ${manualMode === 'general' ? 'border-blue-500 bg-blue-50 text-blue-700 ring-2 ring-blue-100' : 'border-slate-300 bg-white text-slate-700 hover:border-blue-300'}`}>Pendaftar Umum</button>
                <button type="button" onClick={() => setManualMode('member')} className={`rounded-xl border px-3 py-3 text-sm font-bold transition ${manualMode === 'member' ? 'border-blue-700 bg-blue-700 text-white ring-2 ring-blue-200' : 'border-slate-300 bg-white text-slate-700 hover:border-blue-300'}`}>Anggota Komika</button>
              </div>
            </div>
            {manualMode === 'member' && <div className="relative sm:col-span-2"><label className="label-field" htmlFor="manual-komika-search">Cari Anggota Komika</label><Search className="absolute left-3 top-[2.65rem] h-4 w-4 text-slate-400" /><input id="manual-komika-search" value={komikaSearch} onFocus={() => setKomikaSearchFocused(true)} onBlur={() => setTimeout(() => setKomikaSearchFocused(false), 150)} onChange={(e) => { setKomikaSearch(e.target.value); setManualForm({ ...manualForm, komika_id: '' }); }} className="input-field pl-10" placeholder="Ketik nama atau stage name" autoComplete="off" />{komikaSearchFocused && <div className="absolute left-0 right-0 top-full z-10 mt-1 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg">{matchingKomika.length > 0 ? matchingKomika.map((selected) => <button key={selected.id} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => { setManualForm({ ...manualForm, komika_id: selected.id, full_name: selected.full_name, stage_name: selected.stage_name, community: 'Standupindo Cilegon', instagram: formatInstagramHandle(selected.instagram_url ?? ''), whatsapp: selected.whatsapp ?? '' }); setKomikaSearch(''); setKomikaSearchFocused(false); }} className="flex min-h-12 w-full flex-col items-start justify-center rounded-lg px-3 py-2.5 text-left transition hover:bg-blue-50"><span className="text-sm font-bold text-slate-900">{selected.full_name}</span><span className="text-xs text-slate-500">{selected.stage_name}</span></button>) : <p className="px-3 py-3 text-sm text-slate-500">Anggota tidak ditemukan.</p>}</div>}{manualForm.komika_id && <p className="mt-1.5 text-xs font-semibold text-green-700">Terpilih: {manualForm.full_name} — {manualForm.stage_name}</p>}</div>}
            <div><label className="label-field" htmlFor="manual-full-name">Nama Lengkap</label><input id="manual-full-name" required value={manualForm.full_name} onChange={(e) => setManualForm({ ...manualForm, full_name: e.target.value })} className="input-field" placeholder="Nama Lengkap" /></div>
            <div><label className="label-field" htmlFor="manual-stage-name">Stage Name</label><input id="manual-stage-name" required value={manualForm.stage_name} onChange={(e) => setManualForm({ ...manualForm, stage_name: e.target.value })} className="input-field" placeholder="Nama Panggung" /></div>
            <div><label className="label-field" htmlFor="manual-community">Komunitas</label><CommunityCombobox id="manual-community" value={manualForm.community} onChange={(e) => setManualForm({ ...manualForm, community: e.target.value })} placeholder="Pilih atau ketik komunitas" /></div>
            <div><label className="label-field" htmlFor="manual-instagram">Instagram</label><input id="manual-instagram" value={manualForm.instagram} onChange={(e) => setManualForm({ ...manualForm, instagram: formatInstagramHandle(e.target.value) })} className="input-field" placeholder="Username Instagram" /></div>
            <div><label className="label-field" htmlFor="manual-whatsapp">WhatsApp</label><input id="manual-whatsapp" value={manualForm.whatsapp} onChange={(e) => setManualForm({ ...manualForm, whatsapp: e.target.value })} className="input-field" placeholder="Opsional" /></div>
            <div><label className="label-field" htmlFor="manual-notes">Catatan</label><input id="manual-notes" value={manualForm.notes} onChange={(e) => setManualForm({ ...manualForm, notes: e.target.value })} className="input-field" placeholder="Opsional" /></div>
          </div>
          <button type="submit" disabled={manualSaving} className="btn-primary mt-3 w-full">{manualSaving ? 'Menyimpan...' : 'Simpan Pendaftar'}</button>
        </form>
      </Modal>

      <Modal open={Boolean(confirmReg)} onClose={() => setConfirmReg(null)} title={confirmReg?.action === 'confirmed' ? 'Konfirmasi Pendaftar?' : 'Pendaftar Tidak Hadir?'} size="sm">
        {confirmReg && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              {confirmReg.action === 'confirmed'
                ? `Peserta ${confirmReg.reg.stage_name} akan dikonfirmasi sebagai peserta${openMic ? ` ${openMic.title}` : ''}.`
                : `Apakah Anda yakin ingin menandai pendaftar tidak hadir ${confirmReg.reg.stage_name}?`}
            </p>
            <div className="flex gap-3">
              <button onClick={() => setConfirmReg(null)} className="btn-secondary flex-1">Batal</button>
              <button
                onClick={() => { void updateRegistration(confirmReg.reg.id, confirmReg.action); setConfirmReg(null); }}
                className={`flex-1 rounded-xl px-5 py-3 text-sm font-semibold text-white transition ${confirmReg.action === 'confirmed' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'}`}
              >
                {confirmReg.action === 'confirmed' ? 'Ya, Konfirmasi' : 'Ya, Tolak'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function buildWhatsAppLink(whatsapp: string, name: string, micTitle: string, venue: string): string {
  const digits = whatsapp.replace(/[^\d]/g, '');
  if (!digits) return '#';
  const normalized = digits.startsWith('0') ? '62' + digits.slice(1) : digits.startsWith('62') ? digits : '62' + digits;
  const message = `Halo, ${name} 👋\n\nPengajuan Open Mic kamu untuk ${micTitle} di ${venue} telah dikonfirmasi.\n\nMohon konfirmasi kembali kehadiran kamu dengan membalas pesan ini.\n\nTerima kasih dan sampai ketemu di Open Mic! 🎤`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

function buildInstagramLink(instagram: string): string {
  const username = instagram.replace(/^@/, '').trim();
  return `https://www.instagram.com/${username}/`;
}

function buildEventParticipantWhatsAppLink(whatsapp: string, participant: EventParticipant, eventTitle: string, status: ApplicationStatus): string {
  const digits = whatsapp.replace(/\D/g, '');
  if (!digits) return '#';
  const normalized = digits.startsWith('0') ? '62' + digits.slice(1) : digits.startsWith('62') ? digits : '62' + digits;
  const statusText = status === 'approved' ? 'disetujui' : status === 'rejected' ? 'belum dapat disetujui' : 'sedang ditinjau';
  const message = `Halo ${participant.full_name}, pendaftaran kamu untuk event ${eventTitle} dengan nomor ${participant.registration_id} ${statusText}.\n\n${status === 'approved' ? 'Selamat, kamu resmi terdaftar sebagai peserta. Mohon simpan nomor pendaftaran ini dan tunggu informasi berikutnya dari panitia.' : status === 'rejected' ? 'Terima kasih sudah mendaftar. Untuk informasi lebih lanjut, silakan balas pesan ini.' : 'Admin akan menghubungi kamu kembali setelah proses peninjauan selesai.'}\n\nTerima kasih.\nStandupindo Cilegon`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

function buildCommunityWhatsAppLink(application: CommunityApplication, status?: ApplicationStatus): string {
  void status;
  const digits = application.whatsapp.replace(/\D/g, '');
  if (!digits) return '#';
  const normalized = digits.startsWith('0') ? '62' + digits.slice(1) : digits.startsWith('62') ? digits : '62' + digits;
  const message = `Halo ${application.full_name}, pendaftaran kamu untuk bergabung ke Komunitas Standupindo Cilegon telah disetujui admin.\n\nSilakan bergabung ke grup WhatsApp komunitas melalui link berikut:\nhttps://chat.whatsapp.com/JYGvaeBo8nc1x7kn3SRc40?mode=gi_t\n\nAdmin akan mengonfirmasi kembali setelah kamu bergabung ke grup.\n\nTerima kasih.\nStandupindo Cilegon`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

function buildCommunityContactWhatsAppLink(application: CommunityApplication): string {
  const digits = application.whatsapp.replace(/\D/g, '');
  if (!digits) return '#';
  const normalized = digits.startsWith('0') ? '62' + digits.slice(1) : digits.startsWith('62') ? digits : '62' + digits;
  const message = `Halo ${application.full_name}, saya admin Standupindo Cilegon. Kami menghubungi terkait pendaftaran Gabung Komunitas kamu. Terima kasih.`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

function formatInstagramHandle(value: string): string {
  const username = value
    .trim()
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, '')
    .replace(/^@+/, '')
    .replace(/\s+/g, '')
    .replace(/\/.*$/, '');
  return username ? `@${username}` : '';
}

function instagramProfileUrl(value: string): string | null {
  const handle = formatInstagramHandle(value);
  return handle ? `https://instagram.com/${handle.slice(1)}` : null;
}

function formatTikTokHandle(value: string): string {
  const username = value.trim().replace(/^https?:\/\/(www\.)?tiktok\.com\/@?/i, '').replace(/^@+/, '').replace(/\s+/g, '').replace(/[/?#].*$/, '');
  return username ? `@${username}` : '';
}

function tiktokProfileUrl(value: string): string | null {
  const handle = formatTikTokHandle(value);
  return handle ? `https://tiktok.com/${handle}` : null;
}

function getAdminFieldPlaceholder(key: string): string | undefined {
  const placeholders: Record<string, string> = {
    full_name: 'Nama Lengkap', stage_name: 'Nama Panggung', whatsapp: 'Contoh: 082212345678', joined_at: 'Contoh: 30/12/2026',
    instagram_url: 'Username Instagram', tiktok_url: 'Username TikTok', youtube_url: 'Tautan YouTube',
    bio: 'Tulis Bio Singkat', specialties: 'Keahlian, Pisahkan Dengan Koma', title: 'Nama Acara',
    venue: 'Tempat Acara', location: 'Kota Atau Lokasi', maps_url: 'Tautan Google Maps', capacity: 'Jumlah Peserta', time: 'Jam Acara',
  };
  return placeholders[key];
}

function OpenMicManagement({ rows, registrations, loading, showRegistrants = true, onAdd, onEdit, onDelete, onTogglePublish, onViewRegistrants }: { rows: OpenMic[]; registrations: OpenMicRegistration[]; loading: boolean; showRegistrants?: boolean; onAdd: () => void; onEdit: (row: OpenMic) => void; onDelete: (id: string) => void; onTogglePublish: (id: string, current: boolean) => void; onViewRegistrants: (m: OpenMic) => void }) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'upcoming' | 'completed' | 'cancelled'>('upcoming');
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const searchedRows = rows.filter((row) => {
    const query = search.trim().toLowerCase();
    return !query || row.title.toLowerCase().includes(query) || row.venue.toLowerCase().includes(query);
  });
  const filteredRows = search.trim() ? searchedRows : searchedRows.filter((row) => getOpenMicStatus(row.status, row.date) === statusFilter);
  const openMicNumbers = useMemo(() => getOpenMicNumbers(rows.filter((m) => m.published)), [rows]);
  const statusFolders = [
    ['upcoming', 'Mendatang'],
    ['completed', 'Selesai'],
    ['cancelled', 'Dibatalkan'],
  ] as const;

  return (
    <div className="space-y-5">
      <WorkspacePageHeader
        title="Open Mic"
        subtitle="Kelola Open Mic yang tampil di website."
        action={<button type="button" onClick={onAdd} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-blue-700 shadow-sm transition hover:bg-blue-50" aria-label="Tambah Open Mic" title="Tambah Open Mic"><Plus className="h-5 w-5" /></button>}
      />

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari Open Mic atau venue..." className="input-field pl-10" aria-label="Cari Open Mic" />
      </div>

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {statusFolders.map(([value, label]) => (
          <button key={value} onClick={() => setStatusFilter(value)} className={`rounded-2xl border p-3 text-left transition ${statusFilter === value && !search.trim() ? 'border-blue-200 bg-blue-50 text-blue-700 shadow-sm' : 'border-slate-200 bg-white text-slate-600 hover:border-blue-100'}`}>
            <span className="block text-xs font-semibold uppercase tracking-wide opacity-70">{label}</span>
            <span className="mt-1 block text-2xl font-extrabold">{searchedRows.filter((row) => getOpenMicStatus(row.status, row.date) === value).length}</span>
          </button>
        ))}
      </div>

      {/* Desktop Table */}
      <div className="hidden overflow-hidden rounded-2xl bg-white shadow-soft ring-1 ring-slate-200/70 lg:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
              <tr><th className="px-5 py-4">Title</th><th className="px-5 py-4">Date</th><th className="px-5 py-4">Venue</th><th className="px-5 py-4">Capacity</th><th className="px-5 py-4">Status</th><th className="px-5 py-4">Publish</th><th className="px-5 py-4 text-right">Aksi</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? <tr><td colSpan={7} className="px-5 py-10 text-center text-slate-400">Memuat data...</td></tr> : filteredRows.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      {m.poster ? <img src={m.poster} alt={`Poster ${m.title}`} className="h-11 w-14 shrink-0 rounded-lg object-cover ring-1 ring-slate-200" /> : <div className="flex h-11 w-14 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 ring-1 ring-blue-100"><Mic className="h-5 w-5" /></div>}
                      <span><span className="block text-[10px] font-extrabold uppercase tracking-[0.14em] text-blue-700">Open Mic #{openMicNumbers.get(m.id)}</span><span className="font-semibold text-slate-800">{m.title}</span></span>
                    </div>
                  </td>
                  <td className="px-5 py-4 text-slate-500">{formatDate(m.date)}</td>
                  <td className="px-5 py-4 text-slate-600">{m.venue}</td>
                  <td className="px-5 py-4 text-slate-500">{m.capacity}</td>
                  <td className="px-5 py-4"><StatusBadge status={getOpenMicStatus(m.status, m.date)} /></td>
                  <td className="px-5 py-4">
                    <button onClick={() => onTogglePublish(m.id, m.published)} className={`rounded-lg p-2 transition ${m.published ? 'text-green-600 hover:bg-green-50' : 'text-slate-400 hover:bg-slate-100'}`} title={m.published ? 'Unpublish' : 'Publish'}>
                      {m.published ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                    </button>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex justify-end gap-1">
                      {showRegistrants && <button onClick={() => onViewRegistrants(m)} className="relative rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700" title="Lihat Pendaftar"><Users className="h-4 w-4" />{registrations.filter((registration) => registration.open_mic_id === m.id && registration.status === 'pending').length > 0 && <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-extrabold leading-none text-white">{registrations.filter((registration) => registration.open_mic_id === m.id && registration.status === 'pending').length}</span>}</button>}
                      <button onClick={() => onEdit(m)} className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700" title="Edit"><Pencil className="h-4 w-4" /></button>
                      <button onClick={() => onDelete(m.id)} className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-700" title="Hapus"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && filteredRows.length === 0 && <tr><td colSpan={7} className="px-5 py-10 text-center text-slate-400">{search ? 'Open Mic tidak ditemukan.' : 'Belum ada data.'}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Card List */}
      <div className="space-y-3 lg:hidden">
        {loading ? (
          <div className="space-y-3">{[1,2,3].map((n) => <div key={n} className="h-36 skeleton" />)}</div>
        ) : filteredRows.length === 0 ? (
          <AdminEmptyState title={search ? 'Open Mic tidak ditemukan.' : 'Belum ada Open Mic.'} />
        ) : filteredRows.map((m) => (
          <div key={m.id} className="rounded-2xl bg-white p-4 shadow-soft ring-1 ring-slate-200/70">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                {m.poster ? <img src={m.poster} alt={`Poster ${m.title}`} className="h-16 w-20 shrink-0 rounded-xl object-cover ring-1 ring-slate-200" /> : <div className="flex h-16 w-20 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100"><Mic className="h-6 w-6" /></div>}
                <div className="min-w-0">
                  <p className="truncate font-bold text-slate-900"><span className="mr-1.5 text-blue-700">#{openMicNumbers.get(m.id)}</span>{m.title}</p>
                  <p className="truncate text-xs text-slate-500">{formatDate(m.date)} · {m.venue}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-start gap-1.5"><StatusBadge status={getOpenMicStatus(m.status, m.date)} /><button type="button" onClick={() => setExpandedRows((current) => { const next = new Set(current); if (next.has(m.id)) next.delete(m.id); else next.add(m.id); return next; })} className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-blue-700" aria-label={expandedRows.has(m.id) ? `Sembunyikan aksi ${m.title}` : `Tampilkan aksi ${m.title}`} aria-expanded={expandedRows.has(m.id)} title={expandedRows.has(m.id) ? 'Sembunyikan aksi' : 'Tampilkan aksi'}><ChevronDown className={`h-4 w-4 transition-transform ${expandedRows.has(m.id) ? 'rotate-180' : ''}`} /></button></div>
            </div>
            <div className="mt-3 flex items-center gap-3 text-xs text-slate-500">
              <span>Kapasitas: <strong className="text-slate-700">{m.capacity}</strong></span>
              <span className="text-slate-300">|</span>
              <button onClick={() => onTogglePublish(m.id, m.published)} className={`flex items-center gap-1 font-semibold ${m.published ? 'text-green-600' : 'text-slate-400'}`}>
                {m.published ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />} {m.published ? 'Published' : 'Draft'}
              </button>
            </div>
            {expandedRows.has(m.id) && <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3">
              {showRegistrants && <button type="button" onClick={() => onViewRegistrants(m)} className={`relative ${ADMIN_CARD_ACTION_CLASS}`} title="Lihat Pendaftar" aria-label={`Lihat pendaftar ${m.title}`}><Users className="h-4 w-4" />{registrations.filter((registration) => registration.open_mic_id === m.id && registration.status === 'pending').length > 0 && <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-red-700 px-1 text-[9px] font-extrabold leading-none text-white">{registrations.filter((registration) => registration.open_mic_id === m.id && registration.status === 'pending').length}</span>}</button>}
              <button type="button" onClick={() => onEdit(m)} className={ADMIN_CARD_ACTION_CLASS} title="Edit Open Mic" aria-label={`Edit ${m.title}`}><Pencil className="h-4 w-4" /></button>
              <button type="button" onClick={() => onDelete(m.id)} className={ADMIN_CARD_DELETE_ACTION_CLASS} title="Hapus Open Mic" aria-label={`Hapus ${m.title}`}><Trash2 className="h-4 w-4" /></button>
            </div>}
          </div>
        ))}
      </div>
    </div>
  );
}

function EventParticipantsView({ eventId, onBack, initialParticipantId }: { eventId: string; onBack: () => void; initialParticipantId?: string | null }) {
  const { confirm } = useAppDialog();
  const { settings } = useSiteSettings();
  const participantTabsRef = useRef<HTMLDivElement>(null);
  const [event, setEvent] = useState<EventItem | null>(null);
  const [rows, setRows] = useState<EventParticipant[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<ApplicationStatus>('pending');
  const [search, setSearch] = useState('');
  const [viewParticipant, setViewParticipant] = useState<EventParticipant | null>(null);
  const [notice, setNotice] = useState<{ message: string; variant: StatusBannerVariant } | null>(null);
  const notify = (message: string, variant: StatusBannerVariant) => setNotice({ message, variant });
  const [presented, setPresented] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    setLoading(true);
    const [eventResult, participantResult] = await Promise.all([
      supabase.from('events').select('*').eq('id', eventId).maybeSingle(),
      supabase.from('event_participants').select('*').eq('event_id', eventId).order('created_at', { ascending: false }),
    ]);
    setEvent((eventResult.data as EventItem) ?? null);
    const participants = (participantResult.data as EventParticipant[]) ?? [];
    setRows(participants);
    if (initialParticipantId) {
      const target = participants.find((row) => row.id === initialParticipantId);
      if (target) setViewParticipant(target);
      else notify('Peserta event dari notifikasi sudah tidak tersedia atau tidak dapat diakses.', 'warning');
    }
    setLoading(false);
  }, [eventId, initialParticipantId]);

  useEffect(() => { void load(); }, [load]);

  async function updateStatus(id: string, status: ApplicationStatus) {
    const { error } = await supabase.from('event_participants').update({ status, updated_at: new Date().toISOString() }).eq('id', id);
    if (error) { notify('Status pendaftar gagal diperbarui.', 'error'); return; }
    setRows((current) => current.map((row) => row.id === id ? { ...row, status } : row));
    setViewParticipant((current) => current?.id === id ? null : current);
    notify(status === 'approved' ? 'Pendaftar disetujui.' : status === 'rejected' ? 'Pendaftar ditolak.' : 'Status dikembalikan ke pending.', 'success');
  }

  async function deleteParticipant(participant: EventParticipant) {
    if (!await confirm(`Hapus pendaftar ${participant.full_name}? Data ini tidak dapat dikembalikan.`, { title: 'Hapus Pendaftar?', destructive: true, confirmLabel: 'Ya, Hapus' })) return;
    const { error } = await supabase.from('event_participants').delete().eq('id', participant.id);
    if (error) { notify('Pendaftar gagal dihapus.', 'error'); return; }
    setRows((current) => current.filter((row) => row.id !== participant.id));
    setViewParticipant(null);
    notify('Pendaftar berhasil dihapus.', 'success');
  }

  const filtered = rows.filter((row) => row.status === filter).filter((row) => {
    const query = search.toLowerCase().trim();
    return !query || row.full_name.toLowerCase().includes(query) || (row.stage_name ?? '').toLowerCase().includes(query);
  });
  const counts = { all: rows.length, pending: rows.filter((row) => row.status === 'pending').length, approved: rows.filter((row) => row.status === 'approved').length, rejected: rows.filter((row) => row.status === 'rejected').length };
  const tabs: { key: ApplicationStatus; label: string }[] = [{ key: 'pending', label: 'Menunggu' }, { key: 'approved', label: 'Disetujui' }, { key: 'rejected', label: 'Ditolak' }];
  const activeTabLabel = tabs.find((tab) => tab.key === filter)?.label ?? 'Menunggu';
  const eventSubtitle = event
    ? [formatDate(event.date), event.venue, `${counts.all} peserta terdaftar`].filter(Boolean).join(' · ')
    : 'Kelola pendaftaran dan status peserta event.';
  const printRows = rows.filter((row) => row.status === 'approved');

  return (
    <div className="space-y-5">
      <button onClick={onBack} className="flex items-center gap-1.5 text-sm font-semibold text-slate-600 transition hover:text-blue-700"><ArrowLeft className="h-5 w-5" /> Kembali ke Event</button>
      <WorkspacePageHeader
        eyebrow="Event Workspace"
        title={event?.title ?? 'Pendaftar Event'}
        subtitle={eventSubtitle}
        action={<div className="flex shrink-0 items-center gap-2">
          {event?.poster && <img src={event.poster} alt={`Poster ${event.title}`} className="hidden h-11 w-16 rounded-lg object-cover ring-1 ring-white/30 sm:block" />}
          <button type="button" onClick={() => window.print()} className="flex h-10 items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-3 text-xs font-bold text-white transition hover:bg-white/20 sm:text-sm" aria-label="Cetak daftar peserta yang disetujui" title="Cetak daftar peserta yang disetujui"><Printer className="h-4 w-4" /><span className="hidden sm:inline">Cetak</span></button>
        </div>}
      />
      {notice && <StatusBanner message={notice.message} variant={notice.variant} onDismiss={() => setNotice(null)} floating />}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
        <div ref={participantTabsRef} data-sliding-indicator-theme="blue-700" className="relative isolate grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Status pendaftar event">
          <SlidingTabIndicator trackRef={participantTabsRef} activeId={filter} className="rounded-lg bg-blue-700 shadow-md shadow-blue-900/20" />
          {tabs.map((tab) => {
            const active = filter === tab.key;
            return <button key={tab.key} type="button" role="tab" data-sliding-tab={tab.key} aria-selected={active} onClick={() => setFilter(tab.key)} className={`relative z-10 flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-lg px-1.5 py-2 text-[11px] font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 sm:justify-between sm:px-3 sm:text-sm ${active ? 'text-white' : 'text-slate-700 hover:text-slate-900'}`}>
              <span className="truncate">{tab.label}</span>
              <span className={`inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-lg px-1 text-[10px] font-extrabold tabular-nums ${active ? 'bg-white/15 text-white' : 'bg-white/80 text-slate-600'}`}>{counts[tab.key]}</span>
            </button>;
          })}
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input id="event-participant-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} className="input-field pl-10" placeholder="Cari nama atau nama panggung..." aria-label="Cari pendaftar event" />
        </div>
        <div className="flex items-center justify-between gap-2 text-xs">
          <p className="font-semibold text-slate-700">{filtered.length} pendaftar {activeTabLabel.toLowerCase()}</p>
          <p className="text-slate-500">{counts.all} total peserta</p>
        </div>
      </section>
      {loading && <div className="space-y-3">{[1, 2].map((item) => <div key={item} className="h-24 skeleton" />)}</div>}
      {!loading && filtered.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center shadow-sm">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-700"><Users className="h-5 w-5" /></span>
        <h2 className="mt-3 text-sm font-extrabold text-slate-900">{search.trim() ? 'Tidak ada hasil pencarian' : `Belum ada pendaftar ${activeTabLabel.toLowerCase()}`}</h2>
        <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-slate-500">{search.trim() ? 'Coba kata kunci nama atau nama panggung yang berbeda.' : `Pendaftar dengan status ${activeTabLabel.toLowerCase()} untuk event ini akan tampil di sini.`}</p>
        {search.trim() && <button type="button" onClick={() => setSearch('')} className="mt-3 rounded-lg px-3 py-2 text-xs font-bold text-blue-700 transition hover:bg-blue-50">Hapus pencarian</button>}
      </div>}
      {!loading && filtered.length > 0 && <>
        <div className="hidden overflow-hidden rounded-2xl bg-white shadow-soft ring-1 ring-slate-200/70 lg:block">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
              <tr>
                {filter === 'approved' && <th className="px-5 py-4">Kehadiran</th>}
                <th className="px-5 py-4">No. Pendaftaran</th>
                <th className="px-5 py-4">Nama</th>
                <th className="px-5 py-4">Nama Panggung / Tim</th>
                <th className="px-5 py-4">Komunitas</th>
                <th className="px-5 py-4">WhatsApp</th>
                <th className="px-5 py-4">Status</th>
                <th className="px-5 py-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70">
                  {filter === 'approved' && <td className="px-5 py-4"><input type="checkbox" checked={Boolean(presented[row.id])} onChange={(event) => setPresented((current) => ({ ...current, [row.id]: event.target.checked }))} className="h-4 w-4 rounded border-slate-300 text-blue-600" aria-label={`Tandai kehadiran ${row.full_name}`} /></td>}
                  <td className="px-5 py-4 font-mono text-xs font-semibold text-blue-700">{row.registration_id}</td>
                  <td className="px-5 py-4 font-semibold text-slate-800">{row.full_name}</td>
                  <td className="px-5 py-4 text-slate-700">{row.stage_name}</td>
                  <td className="px-5 py-4 text-slate-600">{row.community || 'Umum'}</td>
                  <td className="px-5 py-4 text-slate-600">{row.whatsapp}</td>
                  <td className="px-5 py-4"><StatusBadge status={row.status} /></td>
                  <td className="px-5 py-4">
                    <div className="flex justify-end gap-1">
                      <button onClick={() => setViewParticipant(row)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" title="Lihat Detail"><Eye className="h-4 w-4" /></button>
                      {row.status === 'pending' && <>
                        <button onClick={() => void updateStatus(row.id, 'approved')} className="rounded-lg p-2 text-green-600 hover:bg-green-50" title="Setujui"><Check className="h-4 w-4" /></button>
                        <button onClick={() => void updateStatus(row.id, 'rejected')} className="rounded-lg p-2 text-red-600 hover:bg-red-50" title="Tolak"><X className="h-4 w-4" /></button>
                      </>}
                      <button onClick={() => void deleteParticipant(row)} className="rounded-lg p-2 text-red-500 hover:bg-red-50 hover:text-red-700" title="Hapus"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="space-y-3 lg:hidden">{filtered.map((row) => <div key={row.id} className="rounded-2xl bg-white p-4 shadow-soft ring-1 ring-slate-200/70"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="font-mono text-xs font-semibold text-blue-700">{row.registration_id}</p><p className="truncate font-bold text-slate-900">{row.full_name}</p><p className="truncate text-sm text-slate-500">{row.stage_name}</p><p className="mt-1 truncate text-xs text-slate-500">{row.community || 'Umum'} · {row.whatsapp}</p></div><div className="flex items-center gap-2"><StatusBadge status={row.status} /><button onClick={() => setViewParticipant(row)} className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700" title="Lihat Detail"><Eye className="h-4 w-4" /></button></div></div></div>)}</div>
      </>}
      <div className="print-sheet thermal-event-sheet">
        <div className="print-brand"><img src={settings.logo_url || LOGO_URL} alt="Logo Standupindo Cilegon" /><div><h1>{event?.title ?? 'Event'}</h1><p>{event ? `${event.venue} · ${formatDate(event.date)} · ${event.time} WIB` : ''}</p></div></div>
        <table>
          <thead><tr><th className="print-check">Cek</th><th>No.</th><th>Nama</th><th>Nama Panggung / Tim</th><th>Komunitas</th><th>Catatan</th></tr></thead>
          <tbody>{printRows.map((row, index) => <tr key={row.id}><td className="print-check">□</td><td>{index + 1}</td><td>{row.full_name}</td><td>{row.stage_name}</td><td>{row.community || 'Umum'}</td><td>{row.notes || ''}</td></tr>)}</tbody>
        </table>
      </div>
      <Modal open={Boolean(viewParticipant)} onClose={() => setViewParticipant(null)} title="Detail Peserta Event" size="md">
        {viewParticipant && (
          <div className="space-y-3.5 text-sm">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-blue-700">Peserta Event</p>
                  <h4 className="mt-1 truncate text-lg font-black text-slate-900">{viewParticipant.full_name}</h4>
                  <p className="mt-0.5 truncate text-xs text-slate-500">{viewParticipant.stage_name || 'Tanpa nama panggung / tim'}</p>
                </div>
                <StatusBadge status={viewParticipant.status} />
              </div>
              <div className="mt-3 flex items-start gap-1.5 border-t border-slate-200 pt-2.5 text-xs font-semibold text-slate-600">
                <CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="min-w-0 break-words">{event?.title ?? 'Event'}</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500"><TicketIcon className="h-3.5 w-3.5 text-slate-400" /> No. Pendaftaran</p>
                <p className="mt-1 font-mono text-xs font-bold text-slate-800">{viewParticipant.registration_id}</p>
              </div>
              <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500"><Users className="h-3.5 w-3.5 text-slate-400" /> Komunitas</p>
                <p className="mt-1 break-words font-semibold text-slate-800">{viewParticipant.community || 'Umum'}</p>
              </div>
              <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500"><WhatsAppIcon className="h-3.5 w-3.5 text-[#25D366]" /> WhatsApp</p>
                <a href={buildWhatsAppLink(viewParticipant.whatsapp, viewParticipant.full_name, event?.title ?? '', event?.venue ?? '')} target="_blank" rel="noopener noreferrer" className="mt-1 block break-all font-bold text-blue-700 hover:underline">{viewParticipant.whatsapp}</a>
              </div>
              {viewParticipant.instagram && <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500"><Instagram className="h-3.5 w-3.5 text-slate-400" /> Instagram</p>
                <a href={buildInstagramLink(viewParticipant.instagram)} target="_blank" rel="noopener noreferrer" className="mt-1 block truncate font-semibold text-blue-700 hover:underline">{viewParticipant.instagram}</a>
              </div>}
            </div>
            {viewParticipant.notes && <div className="rounded-xl border border-slate-200 bg-white p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Catatan Peserta</p><p className="mt-1 whitespace-pre-wrap text-slate-700">{viewParticipant.notes}</p></div>}
            {viewParticipant.status === 'approved' && <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center justify-between gap-3">
                <div><p className="font-bold text-slate-800">Kehadiran</p><p className="mt-0.5 text-xs text-slate-500">Tandai jika peserta hadir di lokasi event.</p></div>
                <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-white px-3 py-2 font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200">
                  <input type="checkbox" checked={Boolean(presented[viewParticipant.id])} onChange={(event) => setPresented((current) => ({ ...current, [viewParticipant.id]: event.target.checked }))} className="h-4 w-4 rounded border-slate-300 text-blue-600" />
                  {presented[viewParticipant.id] ? 'Hadir' : 'Belum hadir'}
                </label>
              </div>
            </div>}
            <div className="space-y-3 border-t border-slate-200 pt-3">
              <a href={buildEventParticipantWhatsAppLink(viewParticipant.whatsapp, viewParticipant, event?.title ?? 'Event', viewParticipant.status)} target="_blank" rel="noopener noreferrer" className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-800"><WhatsAppIcon className="h-4 w-4" /> Konfirmasi via WhatsApp</a>
              <div className="flex items-center justify-end gap-2">
                {viewParticipant.status !== 'rejected' && <button type="button" onClick={() => void updateStatus(viewParticipant.id, 'rejected')} className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-red-200 bg-white text-red-700 transition hover:bg-red-50" aria-label="Tolak pendaftar" title="Tolak pendaftar"><X className="h-5 w-5" /></button>}
                {viewParticipant.status !== 'approved' && <button type="button" onClick={() => void updateStatus(viewParticipant.id, 'approved')} className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-700 text-white transition hover:bg-emerald-800" aria-label="Setujui pendaftar" title="Setujui pendaftar"><Check className="h-5 w-5" /></button>}
                {viewParticipant.status !== 'pending' && <button type="button" onClick={() => void updateStatus(viewParticipant.id, 'pending')} className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 transition hover:border-blue-700 hover:text-blue-700" aria-label="Kembalikan ke status menunggu" title="Kembalikan ke status menunggu"><RefreshCw className="h-4 w-4" /></button>}
                <button type="button" onClick={() => void deleteParticipant(viewParticipant)} className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-red-700 text-white transition hover:bg-red-800" aria-label="Hapus pendaftar" title="Hapus pendaftar"><Trash2 className="h-5 w-5" /></button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function EventManagement({ rows, loading, pendingCounts, canManageTickets, initialStatus = 'upcoming', onAdd, onEdit, onManagePhotos, onDelete, onTogglePublish, onManageTickets, onManagePartnerships, onManageLineup, onViewParticipants }: { rows: EventItem[]; loading: boolean; pendingCounts: Record<string, number>; canManageTickets: boolean; initialStatus?: 'upcoming' | 'completed' | 'cancelled'; onAdd: () => void; onEdit: (row: EventItem) => void; onManagePhotos: (row: EventItem) => void; onDelete: (id: string) => void; onTogglePublish: (id: string, current: boolean) => void; onManageTickets: (row: EventItem) => void; onManagePartnerships: (row: EventItem) => void; onManageLineup: (row: EventItem) => void; onViewParticipants: (row: EventItem) => void }) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'upcoming' | 'completed' | 'cancelled'>(initialStatus);
  const statusTabsRef = useRef<HTMLDivElement>(null);
  useEffect(() => { setStatusFilter(initialStatus); }, [initialStatus]);
  const filteredRows = rows.filter((row) => {
    const query = search.trim().toLowerCase();
    return !query || row.title.toLowerCase().includes(query) || row.venue.toLowerCase().includes(query);
  }).filter((row) => search.trim() ? true : getEventStatus(row.status, row.date) === statusFilter)
    .sort((first, second) => second.date.localeCompare(first.date));
  const statusFolders = [
    ['upcoming', 'Mendatang'],
    ['completed', 'Selesai'],
    ['cancelled', 'Dibatalkan'],
  ] as const;
  const searchedRows = rows.filter((row) => {
    const query = search.trim().toLowerCase();
    return !query || row.title.toLowerCase().includes(query) || row.venue.toLowerCase().includes(query);
  });

  return (
    <div className="space-y-5">
      <WorkspacePageHeader title="Events" subtitle="Kelola Event yang tampil di website." eyebrow="Event Workspace" action={<button onClick={onAdd} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-blue-700 shadow-sm transition hover:bg-blue-50" aria-label="Tambah Event" title="Tambah Event"><Plus className="h-5 w-5" /></button>} />

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari event atau venue..." className="input-field pl-10" aria-label="Cari event" />
      </div>

      <div ref={statusTabsRef} data-sliding-indicator-theme="blue-100" className="relative isolate grid grid-cols-3 gap-1 rounded-2xl border border-slate-200 bg-slate-100 p-1.5 sm:gap-2" role="tablist" aria-label="Filter status event">
        <SlidingTabIndicator trackRef={statusTabsRef} activeId={statusFilter} className="rounded-xl border border-blue-200 bg-blue-100 shadow-sm" />
        {statusFolders.map(([value, label]) => (
          <button key={value} type="button" role="tab" aria-selected={statusFilter === value} data-sliding-tab={value} onClick={() => setStatusFilter(value)} className={`relative z-10 min-w-0 rounded-xl border p-2.5 text-left transition sm:p-3 ${statusFilter === value ? 'border-transparent bg-transparent text-blue-700 shadow-none' : 'border-transparent bg-white/70 text-slate-600 hover:bg-white'}`}>
            <span className="block text-xs font-semibold uppercase tracking-wide opacity-70">{label}</span>
            <span className="mt-1 block text-2xl font-extrabold">{searchedRows.filter((row) => getEventStatus(row.status, row.date) === value).length}</span>
          </button>
        ))}
      </div>

      {/* Desktop Table */}
      <div className="hidden overflow-hidden rounded-2xl bg-white shadow-soft ring-1 ring-slate-200/70 lg:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
              <tr><th className="px-5 py-4">Title</th><th className="px-5 py-4">Date</th><th className="px-5 py-4">Venue</th><th className="px-5 py-4">Status</th><th className="px-5 py-4">Publish</th><th className="px-5 py-4 text-right">Actions</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? <tr><td colSpan={6} className="px-5 py-10 text-center text-slate-400">Memuat data...</td></tr> : filteredRows.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-4"><div className="flex items-center gap-3">{e.poster ? <img src={e.poster} alt={`Poster ${e.title}`} className="h-11 w-14 shrink-0 rounded-lg object-cover ring-1 ring-slate-200" /> : <div className="flex h-11 w-14 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 ring-1 ring-blue-100"><CalendarDays className="h-5 w-5" /></div>}<span className="font-semibold text-slate-800">{e.title}</span></div></td>
                  <td className="px-5 py-4 text-slate-500">{formatDate(e.date)}</td>
                  <td className="px-5 py-4 text-slate-600">{e.venue}</td>
                  <td className="px-5 py-4"><StatusBadge status={getEventStatus(e.status, e.date)} /></td>
                  <td className="px-5 py-4">
                    <button onClick={() => onTogglePublish(e.id, e.published)} className={`rounded-lg p-2 transition ${e.published ? 'text-green-600 hover:bg-green-50' : 'text-slate-400 hover:bg-slate-100'}`} title={e.published ? 'Unpublish' : 'Publish'}>
                      {e.published ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                    </button>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex justify-end gap-1">
                      {getEventStatus(e.status, e.date) !== 'completed' && e.registration_status === 'open' && <button onClick={() => onViewParticipants(e)} className="relative rounded-lg p-2 text-slate-500 hover:bg-green-50 hover:text-green-700" title="Lihat Pendaftar" aria-label={`Lihat pendaftar ${e.title}`}><UserPlus className="h-4 w-4" />{pendingCounts[e.id] > 0 && <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-extrabold leading-none text-white">{pendingCounts[e.id]}</span>}</button>}
                      {canManageTickets && getEventStatus(e.status, e.date) !== 'completed' && <button onClick={() => onManageTickets(e)} className="rounded-lg p-2 text-slate-500 hover:bg-amber-50 hover:text-amber-700" title="Kelola Tiket" aria-label={`Kelola tiket ${e.title}`}><TicketIcon className="h-4 w-4" /></button>}
                      <button onClick={() => onManagePartnerships(e)} className="rounded-lg p-2 text-slate-500 hover:bg-violet-50 hover:text-violet-700" title="Kelola Partner" aria-label={`Kelola partner ${e.title}`}><Users className="h-4 w-4" /></button>
                      <button onClick={() => onManageLineup(e)} className="rounded-lg p-2 text-slate-500 hover:bg-amber-50 hover:text-amber-700" title="Pengisi Acara" aria-label={`Pengisi Acara ${e.title}`}><Mic className="h-4 w-4" /></button>
                      {getEventStatus(e.status, e.date) === 'completed' && <button onClick={() => onManagePhotos(e)} className="rounded-lg p-2 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700" title="Kelola Foto Dokumentasi" aria-label={`Kelola foto dokumentasi ${e.title}`}><ImagePlus className="h-4 w-4" /></button>}
                      <button onClick={() => onEdit(e)} className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700" title="Edit" aria-label={`Edit ${e.title}`}><Pencil className="h-4 w-4" /></button>
                      <button onClick={() => onDelete(e.id)} className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-700" title="Hapus" aria-label={`Hapus ${e.title}`}><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && filteredRows.length === 0 && <tr><td colSpan={6} className="px-5 py-10 text-center text-slate-400">{search ? 'Event tidak ditemukan.' : 'Belum ada data.'}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Card List */}
      <div className="space-y-3 lg:hidden">
        {loading ? (
          <div className="space-y-3">{[1,2].map((n) => <div key={n} className="h-36 skeleton" />)}</div>
        ) : filteredRows.length === 0 ? (
          <AdminEmptyState title={search ? 'Event tidak ditemukan.' : 'Belum ada Event.'} />
        ) : filteredRows.map((e) => {
          const completed = getEventStatus(e.status, e.date) === 'completed';
          return <div key={e.id} className="overflow-hidden rounded-2xl bg-white shadow-soft ring-1 ring-slate-200/70">
            {e.poster && <img src={e.poster} alt={e.title} className="h-40 w-full object-cover" />}
            <div className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-bold text-slate-900">{e.title}</p>
                  <p className="text-xs text-slate-500">{formatDate(e.date)} · {e.venue}</p>
                </div>
                <StatusBadge status={getEventStatus(e.status, e.date)} />
              </div>
              <div className="mt-3 flex items-center gap-2 text-xs">
                <button onClick={() => onTogglePublish(e.id, e.published)} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold text-white transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${e.published ? 'bg-emerald-700 hover:bg-emerald-800 focus-visible:ring-emerald-700' : 'bg-slate-700 hover:bg-slate-800 focus-visible:ring-slate-700'}`}>
                  {e.published ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />} {e.published ? 'Published' : 'Draft'}
                </button>
              </div>
              <div className="mt-4 flex gap-2">
                {!completed && e.registration_status === 'open' && <button onClick={() => onViewParticipants(e)} aria-label={`Lihat pendaftar ${e.title}`} title={`Pendaftar${pendingCounts[e.id] > 0 ? ` (${pendingCounts[e.id]} menunggu)` : ''}`} className={`relative ${ADMIN_CARD_ACTION_CLASS}`}><UserPlus className="h-4 w-4" />{pendingCounts[e.id] > 0 && <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-700 px-1 text-[9px] font-extrabold leading-none text-white">{pendingCounts[e.id]}</span>}</button>}
                {!completed && canManageTickets && <button onClick={() => onManageTickets(e)} aria-label={`Kelola tiket ${e.title}`} title="Kelola tiket" className={ADMIN_CARD_ACTION_CLASS}><TicketIcon className="h-4 w-4" /></button>}
                <button onClick={() => onManagePartnerships(e)} aria-label={`Kelola partner ${e.title}`} title="Kelola partner" className={ADMIN_CARD_ACTION_CLASS}><Users className="h-4 w-4" /></button>
                <button onClick={() => onManageLineup(e)} aria-label={`Pengisi Acara ${e.title}`} title="Pengisi Acara" className={ADMIN_CARD_ACTION_CLASS}><Mic className="h-4 w-4" /></button>
                {completed && <button onClick={() => onManagePhotos(e)} aria-label={`Kelola foto dokumentasi ${e.title}`} title="Foto dokumentasi" className={ADMIN_CARD_ACTION_CLASS}><ImagePlus className="h-4 w-4" /></button>}
                <button onClick={() => onEdit(e)} aria-label={`Edit ${e.title}`} title="Edit" className={ADMIN_CARD_ACTION_CLASS}><Pencil className="h-4 w-4" /></button>
                <button onClick={() => onDelete(e.id)} aria-label={`Hapus ${e.title}`} title="Hapus" className={ADMIN_CARD_DELETE_ACTION_CLASS}><Trash2 className="h-4 w-4" /></button>
              </div>
            </div>
          </div>;
        })}
      </div>
    </div>
  );
}

type PartnerVisibilityField = 'is_active' | 'show_on_home' | 'show_on_partnership_page';

function PartnerVisibilityBadges({ partner, disabled, onToggle }: { partner: Partner; disabled: boolean; onToggle: (field: PartnerVisibilityField, enabled: boolean) => void }) {
  const badgeClass = 'group inline-flex min-h-7 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[9px] font-bold text-slate-700 transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 active:scale-95 disabled:cursor-wait disabled:opacity-60';
  const badges: { field: PartnerVisibilityField; label: string; enabled: boolean; action: string; dotClass: string; interactionClass: string }[] = [
    { field: 'is_active', label: partner.is_active ? 'Aktif' : 'Nonaktif', enabled: partner.is_active, action: partner.is_active ? 'Nonaktifkan partner' : 'Aktifkan partner', dotClass: partner.is_active ? 'bg-emerald-600' : 'bg-slate-400', interactionClass: 'hover:border-emerald-700 hover:bg-emerald-700 hover:text-white focus-visible:border-emerald-700 focus-visible:bg-emerald-700 focus-visible:text-white focus-visible:ring-emerald-600' },
    { field: 'show_on_home', label: partner.show_on_home ? 'Home' : 'Home off', enabled: partner.show_on_home, action: partner.show_on_home ? 'Sembunyikan dari Home' : 'Tampilkan di Home', dotClass: partner.show_on_home ? 'bg-blue-600' : 'bg-slate-400', interactionClass: 'hover:border-blue-700 hover:bg-blue-700 hover:text-white focus-visible:border-blue-700 focus-visible:bg-blue-700 focus-visible:text-white focus-visible:ring-blue-600' },
    { field: 'show_on_partnership_page', label: partner.show_on_partnership_page ? 'Kerja Sama' : 'Kerja Sama off', enabled: partner.show_on_partnership_page, action: partner.show_on_partnership_page ? 'Sembunyikan dari halaman Kerja Sama' : 'Tampilkan di halaman Kerja Sama', dotClass: partner.show_on_partnership_page ? 'bg-violet-600' : 'bg-slate-400', interactionClass: 'hover:border-violet-700 hover:bg-violet-700 hover:text-white focus-visible:border-violet-700 focus-visible:bg-violet-700 focus-visible:text-white focus-visible:ring-violet-600' },
  ];

  return (
    <div className="flex flex-wrap gap-1.5">
      {badges.map((badge) => (
        <button key={badge.field} type="button" disabled={disabled} aria-pressed={badge.enabled} aria-label={badge.action} title={`Klik untuk ${badge.action.toLowerCase()}`} onClick={() => onToggle(badge.field, !badge.enabled)} className={`${badgeClass} ${badge.interactionClass}`}>
          <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full transition-colors group-hover:bg-white group-focus-visible:bg-white ${badge.dotClass}`} />
          {badge.label}
        </button>
      ))}
    </div>
  );
}

function PartnerManagement({ rows, events, partnerships, loading, onAdd, onEdit, onDelete, onToggleVisibility }: { rows: Partner[]; events: EventItem[]; partnerships: EventPartnership[]; loading: boolean; onAdd: () => void; onEdit: (row: Partner) => void; onDelete: (id: string) => void; onToggleVisibility: (id: string, field: PartnerVisibilityField, enabled: boolean) => Promise<boolean> }) {
  const { settings } = useSiteSettings();
  const [viewPartner, setViewPartner] = useState<Partner | null>(null);
  const [viewImage, setViewImage] = useState<string | null>(null);
  const [deletePartner, setDeletePartner] = useState<Partner | null>(null);
  const [updatingVisibility, setUpdatingVisibility] = useState<string | null>(null);
  const [expandedPartners, setExpandedPartners] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState('');
  const [folder, setFolder] = useState<Partner['category']>('sponsor');
  const categoryTabsRef = useRef<HTMLDivElement>(null);
  const eventMap = new Map(events.map((event) => [event.id, { title: event.title, date: event.date }]));

  const categoryLabels: Record<Partner['category'], string> = {
    sponsor: 'Sponsor',
    support: 'Support',
    media_partner: 'Media Partner',
  };

  const normalizedSearch = search.trim().toLowerCase();

  const folderCounts = useMemo(() => ({
    sponsor: rows.filter((row) => row.category === 'sponsor').length,
    support: rows.filter((row) => row.category === 'support').length,
    media_partner: rows.filter((row) => row.category === 'media_partner').length,
  }), [rows]);

  const filteredRows = useMemo(() => rows.filter((row) => {
    const matchesFolder = row.category === folder;
    if (!matchesFolder) return false;

    if (!normalizedSearch) return true;

    const haystack = [row.name, row.contact_name, row.notes ?? '', row.website_url ?? ''].join(' ').toLowerCase();
    return haystack.includes(normalizedSearch);
  }), [folder, normalizedSearch, rows]);

  const getLinkedEvents = (partnerId: string) => partnerships
    .filter((relationship) => relationship.partner_id === partnerId)
    .map((relationship) => {
      const meta = eventMap.get(relationship.event_id) ?? { title: 'Event tidak ditemukan', date: '' };

      return {
        id: relationship.id,
        eventId: relationship.event_id,
        title: meta.title,
        eventDate: meta.date,
        role: relationship.role,
        notes: relationship.notes,
        picName: relationship.pic_name,
        picPhone: relationship.pic_phone,
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title, 'id', { sensitivity: 'base' }));

  function handleDelete(partner: Partner) {
    setDeletePartner(partner);
  }

  async function handleVisibilityToggle(partner: Partner, field: PartnerVisibilityField, enabled: boolean) {
    if (updatingVisibility) return;
    setUpdatingVisibility(`${partner.id}:${field}`);
    try {
      const updated = await onToggleVisibility(partner.id, field, enabled);
      if (updated && viewPartner?.id === partner.id) {
        setViewPartner((current) => current ? { ...current, [field]: enabled } : current);
      }
    } finally {
      setUpdatingVisibility(null);
    }
  }

  function getPartnerWaMessage(partner: Partner) {
    const contactName = partner.contact_name?.trim() || 'Kontak';
    return `Halo ${contactName}, apa kabar? Saya dari Standupindo Cilegon. Saya ingin mengajak kembali kerja sama terkait ${partner.name}. Mohon balasan jika tertarik.`;
  }

  return (
    <div className="space-y-5">
      <WorkspacePageHeader title="Partners" subtitle="Kelola sponsor, support, dan media partner yang tampil di website." eyebrow="Event Workspace" action={<button onClick={onAdd} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-blue-700 shadow-sm transition hover:bg-blue-50" aria-label="Tambah Partner" title="Tambah Partner"><Plus className="h-5 w-5" /></button>} />

      <div ref={categoryTabsRef} data-sliding-indicator-theme="blue-600" className="relative isolate grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 p-1.5 sm:gap-2 sm:p-2" role="tablist" aria-label="Kategori partner">
        <SlidingTabIndicator trackRef={categoryTabsRef} activeId={folder} className="rounded-xl border border-blue-700 bg-blue-600 shadow-md shadow-blue-900/20" />
        {(['sponsor', 'support', 'media_partner'] as const).map((category) => (
          <button
            key={category}
            type="button"
            onClick={() => setFolder(category)}
            role="tab"
            aria-selected={folder === category}
            data-sliding-tab={category}
            className={`relative z-10 flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl border px-1.5 py-2 text-center transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-100 active:scale-[0.98] sm:min-h-16 sm:px-3 ${folder === category ? '!border-transparent !bg-transparent !shadow-none text-white' : 'border-transparent bg-white/70 text-slate-700 hover:border-slate-300 hover:bg-white hover:shadow-sm'}`}
          >
            <span className="whitespace-nowrap text-[11px] font-bold leading-tight sm:text-sm">{categoryLabels[category]}</span>
            <span className={`text-[10px] font-medium leading-tight sm:text-xs ${folder === category ? 'text-blue-100' : 'text-slate-500'}`}>{folderCounts[category]} item</span>
          </button>
        ))}
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={`Cari ${categoryLabels[folder].toLowerCase()} atau kontak...`}
          className="input-field pl-10"
          aria-label="Cari partner"
        />
      </div>

      {loading ? (
        <div className="space-y-3">{[1,2,3].map((n) => <div key={n} className="h-24 skeleton rounded-2xl" />)}</div>
      ) : filteredRows.length === 0 ? (
        <AdminEmptyState title={search ? 'Partner tidak ditemukan.' : `Belum ada ${categoryLabels[folder]}.`} />
      ) : (
        <div className="space-y-3">
          {filteredRows.map((partner) => {
            const linkedEvents = getLinkedEvents(partner.id);
            const expanded = expandedPartners[partner.id] ?? false;

            return (
              <div key={partner.id} className="rounded-2xl border border-slate-200 bg-white p-3 shadow-soft sm:p-4">
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => partner.logo_url && setViewImage(partner.logo_url)}
                    disabled={!partner.logo_url}
                    className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#000000] ring-1 ring-slate-200 transition hover:ring-blue-300 disabled:cursor-default disabled:hover:ring-slate-200"
                    aria-label={`Lihat logo ${partner.name}`}
                  >
                    {partner.logo_url ? <img src={partner.logo_url} alt={partner.name} className="h-full w-full object-contain p-1.5" /> : <Users className="h-8 w-8 text-slate-400" />}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <button type="button" onClick={() => setExpandedPartners((current) => ({ ...current, [partner.id]: !expanded }))} className="flex min-w-0 items-start gap-2 text-left">
                        <ChevronRight className={`mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform ${expanded ? 'rotate-90' : ''}`} />
                        <div className="min-w-0">
                        <p className="text-lg font-black leading-tight text-slate-900">{partner.name}</p>
                        <p className="mt-1 text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">{categoryLabels[partner.category]}</p>
                        <div className="mt-2"><PartnerVisibilityBadges partner={partner} disabled={loading || updatingVisibility !== null} onToggle={(field, enabled) => void handleVisibilityToggle(partner, field, enabled)} /></div>
                        </div>
                      </button>
                    </div>

                    {expanded && <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {partner.website_url && (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-2">
                          <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">Website</p>
                          <a href={partner.website_url} target="_blank" rel="noopener noreferrer" className="mt-1 block break-all text-[11px] font-medium text-blue-700 transition hover:text-blue-800">{partner.website_url}</a>
                        </div>
                      )}

                      {partner.contact_phone && (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-2">
                          <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">Nomor Kontak</p>
                          <a href={waLink(partner.contact_phone, getPartnerWaMessage(partner))} target="_blank" rel="noopener noreferrer" className="mt-1 block text-[11px] font-medium text-green-700 transition hover:text-green-800">{partner.contact_phone}</a>
                        </div>
                      )}

                      {partner.contact_name && (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-2 sm:col-span-2">
                          <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">Kontak</p>
                          <p className="mt-1 text-[11px] font-medium text-slate-700">{partner.contact_name}</p>
                        </div>
                      )}

                      {partner.internal_pic_name && (
                        <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-2 sm:col-span-2">
                          <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-blue-500">Penghubung Partner</p>
                          <p className="mt-1 text-[11px] font-semibold text-blue-800">{partner.internal_pic_name}</p>
                        </div>
                      )}
                    </div>}

                    {expanded && linkedEvents.length > 0 && (
                      <div className="mt-3">
                        <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">Kategori Event</p>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {linkedEvents.slice(0, 3).map((entry) => (
                            <span key={`${partner.id}-${entry.title}-${entry.role}`} className="rounded-full bg-violet-50 px-2 py-1 text-[9px] font-semibold text-violet-700 ring-1 ring-violet-200">{entry.role} · {entry.title}</span>
                          ))}
                          {linkedEvents.length > 3 && <span className="rounded-full bg-slate-100 px-2 py-1 text-[9px] font-semibold text-slate-500">+{linkedEvents.length - 3}</span>}
                        </div>
                      </div>
                    )}

                    {expanded && partner.notes && (
                      <div className="mt-3">
                        <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">Catatan</p>
                        <p className="mt-1 text-[11px] leading-5 text-slate-600">{partner.notes}</p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2">
                  <button type="button" onClick={() => setViewPartner(partner)} aria-label={`Lihat histori ${partner.name}`} title="Lihat Histori" className={ADMIN_CARD_ACTION_CLASS}><History className="h-4 w-4" /></button>
                  <button type="button" onClick={() => onEdit(partner)} aria-label={`Edit ${partner.name}`} title="Edit Partner" className={ADMIN_CARD_ACTION_CLASS}><Pencil className="h-4 w-4" /></button>
                  <button type="button" onClick={() => handleDelete(partner)} aria-label={`Hapus ${partner.name}`} title="Hapus Partner" className={ADMIN_CARD_DELETE_ACTION_CLASS}><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {viewImage && (
        <Modal open onClose={() => setViewImage(null)} title="Logo Partner" size="lg">
          <div className="space-y-4">
            <div className="flex max-h-[70vh] items-center justify-center overflow-hidden rounded-2xl bg-[#000000] ring-1 ring-slate-200">
              <img src={viewImage} alt="Preview logo partner" className="max-h-[70vh] w-full object-contain" />
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setViewImage(null)} className="btn-primary">Tutup</button>
            </div>
          </div>
        </Modal>
      )}

      {deletePartner && (
        <Modal open onClose={() => setDeletePartner(null)} title="Hapus Partner?" size="sm" mobilePresentation="bottom-sheet">
          <div className="space-y-5">
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4">
              <p className="text-sm leading-6 text-slate-700">
                Yakin ingin menghapus <span className="font-extrabold text-slate-900">{deletePartner.name}</span>?
              </p>
              <p className="mt-2 text-xs leading-5 text-red-700">
                Partner yang sudah terhubung ke Event tidak dapat dihapus agar histori tetap terjaga. Nonaktifkan Partner untuk menyembunyikannya dari website.
              </p>
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeletePartner(null)} className="btn-secondary">Batal</button>
              <button
                type="button"
                onClick={() => {
                  onDelete(deletePartner.id);
                  setDeletePartner(null);
                }}
                className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-red-700"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </Modal>
      )}

      {viewPartner && (
        <Modal open onClose={() => setViewPartner(null)} title="Detail Partner" size="lg">
          <div className="space-y-5">
            <div className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-xl bg-white ring-1 ring-slate-200">
                {viewPartner.logo_url ? <img src={viewPartner.logo_url} alt={viewPartner.name} className="h-full w-full object-contain p-2" /> : <Users className="h-8 w-8 text-slate-400" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">Partner</p>
                    <h3 className="mt-1 text-2xl font-black text-slate-900">{viewPartner.name}</h3>
                  </div>
                  <PartnerVisibilityBadges partner={viewPartner} disabled={loading || updatingVisibility !== null} onToggle={(field, enabled) => void handleVisibilityToggle(viewPartner, field, enabled)} />
                </div>
                <p className="mt-1 text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">{viewPartner.category}</p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {viewPartner.website_url && (
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Website</p>
                  <p className="mt-1 break-all text-sm font-medium text-slate-700">{viewPartner.website_url}</p>
                </div>
              )}
              {viewPartner.contact_name && (
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Nama Kontak</p>
                  <p className="mt-1 text-sm font-medium text-slate-700">{viewPartner.contact_name}</p>
                </div>
              )}
              {viewPartner.contact_phone && (
                <div className="rounded-xl border border-slate-200 bg-white p-3 sm:col-span-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Nomor Kontak</p>
                  <a href={waLink(viewPartner.contact_phone, getPartnerWaMessage(viewPartner))} target="_blank" rel="noopener noreferrer" className="mt-1 block text-sm font-medium text-slate-700 transition hover:text-blue-700">{viewPartner.contact_phone}</a>
                </div>
              )}
              {viewPartner.internal_pic_name && (
                <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-3 sm:col-span-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-blue-500">Penghubung Partner</p>
                  <p className="mt-1 text-sm font-semibold text-blue-800">{viewPartner.internal_pic_name}</p>
                  <p className="mt-1 text-xs text-blue-700/80">PIC dari pihak Standupindo Cilegon.</p>
                </div>
              )}
            </div>

            {viewPartner.notes && (
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Catatan</p>
                <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-600">{viewPartner.notes}</p>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="mb-2 flex items-center justify-between gap-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Histori Event</p>
                <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-violet-700 ring-1 ring-violet-200">{getLinkedEvents(viewPartner.id).length} event</span>
              </div>
              {getLinkedEvents(viewPartner.id).length === 0 ? (
                <p className="text-sm text-slate-500">Belum ada event yang terhubung dengan partner ini.</p>
              ) : (
                <div className="space-y-2">
                  {getLinkedEvents(viewPartner.id).map((entry) => (
                    <div key={entry.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold text-slate-900">{entry.title}</p>
                        <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-violet-700 ring-1 ring-violet-200">{entry.role}</span>
                      </div>
                      {entry.eventDate && <p className="mt-1 text-[11px] text-slate-500">Tanggal: {formatDate(entry.eventDate)}</p>}
                      {(entry.picName || entry.picPhone) && (
                        <div className="mt-1 text-[11px] text-slate-500">
                          {entry.picName && <span>PIC: {entry.picName}</span>}
                          {entry.picPhone && <span>{entry.picName ? ' · ' : 'PIC: '}{entry.picPhone}</span>}
                        </div>
                      )}
                      {entry.notes && <p className="mt-2 whitespace-pre-line text-xs leading-5 text-slate-500">Dukungan / Bentuk Kerja Sama:\n{entry.notes}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => window.print()} className="btn-secondary">Print Laporan</button>
              <button type="button" onClick={() => onEdit(viewPartner)} className="btn-secondary">Edit</button>
              <button type="button" onClick={() => setViewPartner(null)} className="btn-primary">Tutup</button>
            </div>

            <div className="print-sheet">
              <div className="print-brand">
                <img src={settings.logo_url || LOGO_URL} alt="Logo Standupindo Cilegon" />
                <div>
                  <h1>LAPORAN PARTNER - {viewPartner.name}</h1>
                  <p>{viewPartner.category}</p>
                </div>
              </div>

              <table>
                <thead>
                  <tr>
                    <th>No.</th>
                    <th>Nama Event</th>
                    <th>Tanggal</th>
                    <th>Role</th>
                    <th>Dukungan / Bentuk Kerja Sama</th>
                    <th>PIC</th>
                    <th>Kontak PIC</th>
                  </tr>
                </thead>
                <tbody>
                  {getLinkedEvents(viewPartner.id).map((entry, index) => (
                    <tr key={entry.id}>
                      <td>{index + 1}</td>
                      <td>{entry.title}</td>
                      <td>{entry.eventDate ? formatDate(entry.eventDate) : '-'}</td>
                      <td>{entry.role}</td>
                      <td>{entry.notes || '-'}</td>
                      <td>{entry.picName || '-'}</td>
                      <td>{entry.picPhone || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function getKomikaTenure(joinedAt: string | null): { label: string; description: string } | null {
  const yearMatch = joinedAt?.trim().match(/(?:^|[\s/-])(\d{4})(?=$|[\s/-])/);
  if (!yearMatch) return null;

  const joinedYear = Number(yearMatch[1]);
  const currentYear = new Date().getFullYear();
  if (!Number.isInteger(joinedYear) || joinedYear < 1 || joinedYear > currentYear) return null;

  const years = currentYear - joinedYear;
  return years === 0
    ? { label: '<1 Tahun', description: 'Bergabung kurang dari 1 tahun' }
    : { label: `±${years} Tahun`, description: `Bergabung sekitar ${years} tahun` };
}

function KomikaManagement({ isAdmin, rows, attendanceCounts, externalOpenMicCounts, loading, onReload, onNotice, onAdd, onEdit, onDelete }: { isAdmin: boolean; rows: Komika[]; attendanceCounts: Record<string, number>; externalOpenMicCounts: Record<string, number>; loading: boolean; onReload: () => Promise<void>; onNotice: AdminNoticeHandler; onAdd: () => void; onEdit: (row: Komika) => void; onDelete: (id: string) => void }) {
  const { confirm } = useAppDialog();
  const { settings, refreshSettings } = useSiteSettings();
  const [viewKomika, setViewKomika] = useState<Komika | null>(null);
  const [accountAction, setAccountAction] = useState<{ mode: 'create' | 'manage'; komika: Komika } | null>(null);
  const [accountEmail, setAccountEmail] = useState('');
  const [accountPassword, setAccountPassword] = useState('');
  const [showAccountPassword, setShowAccountPassword] = useState(false);
  const [accountActionSaving, setAccountActionSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [folder, setFolder] = useState<'activity' | 'active' | 'archived'>('active');
  const [sortOrderSaving, setSortOrderSaving] = useState(false);
  const [sortOrderModalOpen, setSortOrderModalOpen] = useState(false);
  const [draftSortOrder, setDraftSortOrder] = useState<'alphabetical' | 'random'>(settings.public_komika_sort_order);
  const [activitySources, setActivitySources] = useState<{
    registrations: OpenMicRegistration[];
    openMics: OpenMic[];
    history: MemberOpenMicHistorySubmission[];
    lineups: RecapOfficialLineup[];
    experiences: RecapStageExperience[];
  } | null>(null);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState('');
  const folderRows = folder === 'activity' ? [] : rows.filter((row) => row.status === folder);
  const activeMemberCount = rows.filter((row) => row.status === 'active').length;
  const isPublicKomikaRandomOrder = settings.public_komika_sort_order === 'random';
  const filteredRows = folderRows.filter((row) => {
    const query = search.trim().toLowerCase();
    return !query || row.full_name.toLowerCase().includes(query) || row.stage_name.toLowerCase().includes(query) || row.specialties.join(' ').toLowerCase().includes(query);
  });
  const printRows = [...filteredRows].sort((first, second) => first.stage_name.localeCompare(second.stage_name, 'id', { sensitivity: 'base' }));
  async function updatePublicKomikaSortOrder(sortOrder: 'alphabetical' | 'random') {
    if (sortOrder === settings.public_komika_sort_order) {
      setSortOrderModalOpen(false);
      return;
    }
    setSortOrderSaving(true);
    const { error } = await supabase.from('site_settings').update({ public_komika_sort_order: sortOrder }).eq('id', settings.id);
    setSortOrderSaving(false);
    if (error) {
      onNotice('Pengaturan urutan Komika publik gagal disimpan.', 'error');
      return;
    }
    await refreshSettings();
    setSortOrderModalOpen(false);
    onNotice('Pengaturan urutan Komika publik berhasil disimpan.', 'success');
  }

  function printKomika() {
    const printMode = folder === 'activity' ? 'komika-ranking' : 'komika-roster';
    const clearPrintMode = () => {
      delete document.body.dataset.printMode;
      window.removeEventListener('afterprint', clearPrintMode);
    };
    document.body.dataset.printMode = printMode;
    window.addEventListener('afterprint', clearPrintMode);
    window.setTimeout(() => window.print(), 0);
  }
  const loadActivityData = useCallback(async () => {
    setActivityLoading(true);
    setActivityError('');
    try {
      const [registrationResult, openMicResult, historyResult, lineupResult, experienceResult] = await Promise.all([
        loadAllAdminRows<OpenMicRegistration>((from, to) => supabase.from('open_mic_registrations').select('*').order('id').range(from, to)),
        loadAllAdminRows<OpenMic>((from, to) => supabase.from('open_mics').select('*').order('id').range(from, to)),
        loadAllAdminRows<MemberOpenMicHistorySubmission>((from, to) => supabase.from('member_open_mic_history_submissions').select('*').order('id').range(from, to)),
        loadAllAdminRows<RecapOfficialLineupQuery>((from, to) => supabase.from('event_lineups')
          .select('id, komika_id, event_id, role_category, role_title, event:events!inner(id, title, date, status, published, venue, location)')
          .eq('events.published', true)
          .order('id')
          .range(from, to)),
        loadAllAdminRows<RecapStageExperience>((from, to) => supabase.from('member_stage_experiences')
          .select('id, komika_id, event_date, event_name, organizer, role, custom_role, city')
          .order('id')
          .range(from, to)),
      ]);
      const error = registrationResult.error || openMicResult.error || historyResult.error || lineupResult.error || experienceResult.error;
      if (error) {
        console.error('Data leaderboard keaktifan Komika gagal dimuat.', error);
        setActivitySources(null);
        setActivityError('Data keaktifan Komika gagal dimuat. Coba muat ulang data.');
        return;
      }
      setActivitySources({
        registrations: registrationResult.data ?? [],
        openMics: openMicResult.data ?? [],
        history: historyResult.data ?? [],
        lineups: ((lineupResult.data as unknown as RecapOfficialLineupQuery[]) ?? []).map((item) => ({
          ...item,
          event: Array.isArray(item.event) ? item.event[0] ?? null : item.event,
        })),
        experiences: (experienceResult.data as unknown as RecapStageExperience[]) ?? [],
      });
    } catch (error) {
      console.error('Data leaderboard keaktifan Komika gagal dimuat.', error);
      setActivitySources(null);
      setActivityError('Data keaktifan Komika gagal dimuat. Coba muat ulang data.');
    } finally {
      setActivityLoading(false);
    }
  }, []);

  useEffect(() => {
    if (folder === 'activity' && !activitySources && !activityLoading && !activityError) void loadActivityData();
  }, [activityError, activityLoading, activitySources, folder, loadActivityData]);

  function openAccountAction(mode: 'create' | 'manage', komika: Komika) {
    setAccountEmail('');
    setAccountPassword('');
    setShowAccountPassword(false);
    setAccountAction({ mode, komika });
  }

  async function submitAccountAction(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accountAction) return;
    const { mode, komika } = accountAction;
    if (mode !== 'create' && !komika.user_id) {
      onNotice('Profil Komika belum memiliki akun login.', 'warning');
      return;
    }

    setAccountActionSaving(true);
    try {
      const result = mode === 'create'
        ? await supabase.functions.invoke('admin-create-member', { body: { email: accountEmail.trim(), password: accountPassword, komika_id: komika.id } })
        : await supabase.functions.invoke('admin-manage-members', { body: { action: 'reset-password', user_id: komika.user_id, password: accountPassword } });
      if (result.error || result.data?.error) {
        onNotice(result.data?.error ?? (result.error ? await getFunctionErrorMessage(result.error, 'Aksi akun login gagal.') : 'Aksi akun login gagal.'), 'error');
        return;
      }
      setAccountAction(null);
      setAccountEmail('');
      setAccountPassword('');
      await onReload();
      onNotice(mode === 'create' ? 'Akun login berhasil dibuat dan ditautkan ke Komika.' : 'Password akun login berhasil direset.', 'success');
    } catch (error) {
      onNotice(error instanceof Error ? error.message : 'Aksi akun login gagal.', 'error');
    } finally {
      setAccountActionSaving(false);
    }
  }

  async function deleteLinkedLogin() {
    const komika = accountAction?.komika;
    if (!komika?.user_id || !await confirm(`Hapus akun login untuk ${komika.stage_name}? Profil Komika tetap tersimpan.`, { title: 'Hapus Akun Login?', destructive: true, confirmLabel: 'Ya, Hapus Akun' })) return;
    setAccountActionSaving(true);
    try {
      const { data, error } = await supabase.functions.invoke('admin-manage-members', { body: { action: 'delete', user_id: komika.user_id } });
      if (error || data?.error) {
        onNotice(error?.message ?? data?.error ?? 'Akun login gagal dihapus.', 'error');
        return;
      }
      setAccountAction(null);
      await onReload();
      onNotice(`Akun login ${komika.stage_name} dihapus. Profil Komika tetap tersimpan.`, 'success');
    } catch (error) {
      onNotice(error instanceof Error ? error.message : 'Akun login gagal dihapus.', 'error');
    } finally {
      setAccountActionSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <WorkspacePageHeader
        eyebrow="Komika Workspace"
        title="Komika"
        subtitle="Kelola profil komika yang tampil di website."
        action={<div className="flex shrink-0 items-center gap-2">
          <div className="flex h-10 items-center gap-1.5 rounded-xl bg-white px-2.5 text-blue-700 shadow-sm" title={`${activeMemberCount} member Komika aktif`} aria-label={`${activeMemberCount} member Komika aktif`}><Users className="h-4 w-4" /><span className="text-sm font-extrabold">{activeMemberCount}</span><span className="hidden text-xs font-bold sm:inline">Member</span></div>
          {isAdmin && <button type="button" onClick={() => { setDraftSortOrder(settings.public_komika_sort_order); setSortOrderModalOpen(true); }} aria-haspopup="dialog" aria-expanded={sortOrderModalOpen} aria-label={`Urutan Komika publik: ${isPublicKomikaRandomOrder ? 'Acak' : 'Alfabet A-Z'}. Ubah pengaturan`} title={`Urutan saat ini: ${isPublicKomikaRandomOrder ? 'Acak' : 'Alfabet A-Z'}`} className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-blue-700 shadow-sm transition hover:bg-blue-50">{isPublicKomikaRandomOrder ? <Shuffle className="h-5 w-5" /> : <span className="text-[10px] font-black tracking-tight">A–Z</span>}</button>}
          <button type="button" onClick={printKomika} disabled={folder === 'activity' && (!activitySources || activityLoading || !!activityError)} aria-label="Print daftar komika sesuai tab dan filter" title="Print sesuai tab dan filter" className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-blue-700 shadow-sm transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto sm:px-3"><Printer className="h-4 w-4" /><span className="ml-2 hidden text-sm font-bold sm:inline">Print</span></button>
          <button type="button" onClick={onAdd} aria-label="Tambah komika" title="Tambah komika" className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-blue-700 shadow-sm transition hover:bg-blue-50 sm:w-auto sm:px-3"><Plus className="h-5 w-5" /><span className="ml-2 hidden text-sm font-bold sm:inline">Tambah</span></button>
        </div>}
      />
      {isAdmin && <Modal open={sortOrderModalOpen} onClose={() => !sortOrderSaving && setSortOrderModalOpen(false)} title="Urutan Komika Publik" size="sm" mobilePresentation="bottom-sheet">
        <div className="space-y-4">
          <p className="text-sm leading-6 text-slate-600">Pilih cara mengurutkan profil Komika yang tampil di halaman publik.</p>
          <div className="space-y-2" role="radiogroup" aria-label="Pilihan urutan Komika publik">
            {([
              ['alphabetical', 'Alfabet (A–Z)', 'Urut berdasarkan nama panggung.'],
              ['random', 'Acak', 'Urutan diacak saat halaman publik dibuka.'],
            ] as const).map(([value, title, description]) => {
              const selected = draftSortOrder === value;
              return <button
                key={value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setDraftSortOrder(value)}
                className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition ${selected ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-100' : 'border-slate-200 bg-white hover:border-blue-200 hover:bg-slate-50'}`}
              >
                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xs font-black ${selected ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-600'}`}>{value === 'alphabetical' ? 'A–Z' : <Shuffle className="h-5 w-5" />}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-extrabold text-slate-900">{title}</span>
                  <span className="mt-0.5 block text-xs leading-5 text-slate-500">{description}</span>
                </span>
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${selected ? 'border-blue-700 bg-blue-700 text-white' : 'border-slate-300 bg-white'}`}>{selected && <Check className="h-3 w-3" />}</span>
              </button>;
            })}
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setSortOrderModalOpen(false)} disabled={sortOrderSaving} className="btn-secondary min-h-11 flex-1">Batal</button>
            <button type="button" onClick={() => void updatePublicKomikaSortOrder(draftSortOrder)} disabled={sortOrderSaving} className="btn-primary min-h-11 flex-1">{sortOrderSaving ? 'Menyimpan...' : 'Simpan Pilihan'}</button>
          </div>
        </div>
      </Modal>}

      <div className="relative grid grid-cols-3 gap-1 rounded-2xl border border-slate-200 bg-slate-100 p-1" role="tablist" aria-label="Daftar Komika">
        <span aria-hidden="true" className={`absolute bottom-1 left-1 top-1 w-[calc((100%-1rem)/3)] rounded-xl bg-blue-700 shadow-sm transition-transform duration-300 ease-in-out ${folder === 'activity' ? 'translate-x-0' : folder === 'active' ? 'translate-x-[calc(100%+0.25rem)]' : 'translate-x-[calc(200%+0.5rem)]'}`} />
        <button type="button" role="tab" aria-selected={folder === 'activity'} onClick={() => setFolder('activity')} className={`relative z-10 min-w-0 rounded-xl px-1 py-3 text-center text-xs font-bold transition-colors sm:text-sm ${folder === 'activity' ? 'text-white' : 'text-slate-600 hover:text-slate-900'}`}>
          Ranking
        </button>
        <button type="button" role="tab" aria-selected={folder === 'active'} onClick={() => setFolder('active')} className={`relative z-10 min-w-0 rounded-xl px-1 py-3 text-center text-xs font-bold transition-colors sm:text-sm ${folder === 'active' ? 'text-white' : 'text-slate-600 hover:text-slate-900'}`}>
          Komika Aktif
        </button>
        <button type="button" role="tab" aria-selected={folder === 'archived'} onClick={() => setFolder('archived')} className={`relative z-10 min-w-0 rounded-xl px-1 py-3 text-center text-xs font-bold transition-colors sm:text-sm ${folder === 'archived' ? 'text-white' : 'text-slate-600 hover:text-slate-900'}`}>
          Arsip
        </button>
      </div>

      <div className="print-sheet komika-roster-print">
        <div className="print-brand"><img src={settings.logo_url || LOGO_URL} alt="Logo Standupindo Cilegon" /><div><p className="print-kicker">STANDUPINDO CILEGON</p><h1>DAFTAR KOMIKA {folder === 'archived' ? 'ARSIP' : 'AKTIF'}</h1><p>Diurutkan alfabetis berdasarkan nama panggung{search.trim() ? ` · Pencarian: ${search.trim()}` : ''}</p></div></div>
        <table>
          <thead><tr><th>No.</th><th>Foto</th><th>Nama Lengkap</th><th>Nama Panggung</th><th>Spesialis</th><th>Bergabung</th><th>Status</th></tr></thead>
          <tbody>{printRows.map((row, index) => <tr key={row.id}><td>{index + 1}</td><td>{row.photo ? <img src={row.photo} alt="" style={{ width: '12mm', height: '12mm', objectFit: 'cover', borderRadius: '50%' }} /> : '-'}</td><td>{row.full_name}</td><td>{row.stage_name}</td><td>{row.specialties.join(', ') || '-'}</td><td>{row.joined_at || '-'}</td><td>{row.status === 'active' ? 'Aktif' : 'Arsip'}</td></tr>)}</tbody>
        </table>
      </div>

      {folder !== 'activity' && <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={`Cari ${folder === 'archived' ? 'komika archived' : 'komika aktif'} atau specialty...`} className="input-field pl-10" aria-label="Cari komika" />
      </div>}

      {folder === 'activity' && <KomikaActivityLeaderboard
        rows={rows}
        sources={activitySources}
        loading={activityLoading}
        error={activityError}
        onRetry={loadActivityData}
      />}

      {/* Desktop Table */}
      {folder !== 'activity' && <div className="hidden overflow-hidden rounded-2xl bg-white shadow-soft ring-1 ring-slate-200/70 lg:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
              <tr><th className="px-5 py-4">Nama Lengkap / Stage Name</th><th className="px-5 py-4">Specialties</th><th className="px-5 py-4">Lama Bergabung</th><th className="px-5 py-4">Status</th><th className="px-5 py-4">Akun Login</th><th className="px-5 py-4 text-right">Actions</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? <tr><td colSpan={6} className="px-5 py-10 text-center text-slate-400">Memuat data...</td></tr> : filteredRows.map((k) => {
                const tenure = getKomikaTenure(k.joined_at);
                return (
                  <tr key={k.id} onClick={() => setViewKomika(k)} className="cursor-pointer hover:bg-slate-50/70">
                    <td className="px-5 py-4"><div className="flex items-center gap-3">{k.photo ? <img src={k.photo} alt={k.stage_name} className="h-11 w-11 shrink-0 rounded-full object-cover ring-1 ring-slate-200" /> : <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-700 ring-1 ring-blue-100"><Users className="h-5 w-5" /></div>}<div><p className="font-semibold text-slate-800">{k.full_name}</p><p className="text-xs text-slate-500">{k.stage_name}</p></div></div></td>
                    <td className="px-5 py-4 text-slate-500"><span>{k.specialties.join(', ') || '—'}</span><span className="mt-1 block text-xs font-semibold text-slate-400">{attendanceCounts[k.id] ?? 0}x Tampil</span></td>
                    <td className="px-5 py-4">{tenure && <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600" title={tenure.description} aria-label={tenure.description}><CalendarDays className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />{tenure.label}</span>}</td>
                    <td className="px-5 py-4"><StatusBadge status={k.status} /></td>
                    <td className="px-5 py-4"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${k.user_id ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}><Link2 className="h-3.5 w-3.5" />{k.user_id ? 'Akun Terhubung' : 'Belum Terhubung'}</span></td>
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-1">
                        {k.whatsapp && <a href={waLink(k.whatsapp)} target="_blank" rel="noopener noreferrer" onClick={(event) => event.stopPropagation()} className="rounded-lg p-2 text-green-600 hover:bg-green-50 hover:text-green-700" title="Hubungi via WhatsApp" aria-label={`Hubungi ${k.stage_name} via WhatsApp`}><WhatsAppIcon className="h-4 w-4" /></a>}
                        <button type="button" onClick={(event) => { event.stopPropagation(); openAccountAction(k.user_id ? 'manage' : 'create', k); }} className={`rounded-lg p-2 ${k.user_id ? 'text-emerald-700 hover:bg-emerald-50' : 'text-blue-600 hover:bg-blue-50'}`} title={k.user_id ? 'Kelola akun login' : 'Buat akun login'} aria-label={k.user_id ? `Kelola akun login ${k.stage_name}` : `Buat akun login untuk ${k.stage_name}`}>{k.user_id ? <KeyRound className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}</button>
                        <button onClick={(event) => { event.stopPropagation(); onEdit(k); }} className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700" title="Edit"><Pencil className="h-4 w-4" /></button>
                        <button onClick={(event) => { event.stopPropagation(); onDelete(k.id); }} className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-700" title="Hapus"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!loading && filteredRows.length === 0 && <tr><td colSpan={6} className="px-5 py-10 text-center text-slate-400">{search ? 'Komika tidak ditemukan.' : 'Belum ada data.'}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>}

      {/* Mobile Card Grid */}
      {folder !== 'activity' && <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:hidden">
        {loading ? (
          <>{[1,2,3,4].map((n) => <div key={n} className="h-48 skeleton" />)}</>
        ) : filteredRows.length === 0 ? (
          <div className="col-span-full"><AdminEmptyState title={search ? 'Komika tidak ditemukan.' : folder === 'archived' ? 'Belum ada Komika Archived.' : 'Belum ada Komika Aktif.'} /></div>
        ) : filteredRows.map((k) => {
          const tenure = getKomikaTenure(k.joined_at);
          return (
            <div key={k.id} onClick={() => setViewKomika(k)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') setViewKomika(k); }} role="button" tabIndex={0} aria-label={`Lihat detail ${k.stage_name}${tenure ? `; ${tenure.description}` : ''}`} className="flex h-full cursor-pointer flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_4px_16px_rgba(15,23,42,0.06)] transition hover:-translate-y-0.5 hover:shadow-md">
              {k.photo ? (
                <img src={k.photo} alt={k.stage_name} className="aspect-[4/3] w-full bg-slate-100 object-cover" />
              ) : (
                <div className="flex aspect-[4/3] w-full items-center justify-center bg-slate-100"><Users className="h-8 w-8 text-slate-400" /></div>
              )}
              <div className="flex flex-1 flex-col gap-2.5 p-3">
                <div className="min-w-0">
                  <p className="line-clamp-2 break-words text-sm font-bold leading-snug text-slate-900">{k.full_name}</p>
                  <p className="mt-0.5 line-clamp-2 break-words text-xs font-medium text-blue-700">{k.stage_name}</p>
                  <span className={`mt-1 inline-flex items-center gap-1 text-[10px] font-semibold ${k.user_id ? 'text-emerald-700' : 'text-slate-500'}`}><Link2 className="h-3 w-3" />{k.user_id ? 'Akun Terhubung' : 'Belum Terhubung'}</span>
                  {tenure && <span className="mt-1 flex w-fit max-w-full items-center gap-1.5 whitespace-nowrap rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-[10px] font-bold leading-tight text-blue-800 sm:text-xs" aria-hidden="true"><CalendarDays className="h-3 w-3 shrink-0 text-blue-700" aria-hidden="true" />{tenure.label}</span>}
                </div>
                <div className="mt-auto border-t border-slate-100 pt-2.5">
                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-semibold ${k.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}><span className={`h-1.5 w-1.5 rounded-full ${k.status === 'active' ? 'bg-emerald-500' : 'bg-slate-400'}`} />{k.status === 'active' ? 'Aktif' : 'Nonaktif'}</span>
                  <div className="mt-2 grid grid-cols-4 gap-1.5">
                    {k.whatsapp ? <a href={waLink(k.whatsapp)} target="_blank" rel="noopener noreferrer" onClick={(event) => event.stopPropagation()} className={ADMIN_COMPACT_CARD_CONTACT_ACTION_CLASS} title="Hubungi via WhatsApp" aria-label={`Hubungi ${k.stage_name} via WhatsApp`}><WhatsAppIcon className="h-4 w-4" /></a> : <button type="button" disabled className="flex h-8 min-w-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 disabled:cursor-not-allowed disabled:opacity-60" title="Nomor WhatsApp belum diisi" aria-label="Nomor WhatsApp belum diisi"><WhatsAppIcon className="h-4 w-4" /></button>}
                    <button type="button" onClick={(event) => { event.stopPropagation(); openAccountAction(k.user_id ? 'manage' : 'create', k); }} className={ADMIN_COMPACT_CARD_ACTION_CLASS} title={k.user_id ? 'Kelola akun login' : 'Buat akun login'} aria-label={k.user_id ? `Kelola akun login ${k.stage_name}` : `Buat akun login untuk ${k.stage_name}`}>{k.user_id ? <KeyRound className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}</button>
                    <button type="button" onClick={(event) => { event.stopPropagation(); onEdit(k); }} className={ADMIN_COMPACT_CARD_ACTION_CLASS} title="Edit Komika" aria-label={`Edit ${k.stage_name}`}><Pencil className="h-4 w-4" /></button>
                    <button type="button" onClick={(event) => { event.stopPropagation(); onDelete(k.id); }} className={ADMIN_COMPACT_CARD_DELETE_ACTION_CLASS} title="Hapus Komika" aria-label={`Hapus ${k.stage_name}`}><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>}

      <Modal open={accountAction?.mode === 'create'} onClose={() => { if (!accountActionSaving) setAccountAction(null); }} title="Buat Akun Login" size="sm">
        {accountAction?.mode === 'create' && <form onSubmit={submitAccountAction} className="space-y-4">
          <div className="rounded-xl bg-blue-50 p-3 text-sm text-blue-900"><p className="font-bold">{accountAction.komika.stage_name}</p><p className="mt-0.5 text-xs text-blue-700">Akun akan langsung ditautkan ke profil Komika ini.</p></div>
          <div><label className="label-field" htmlFor="komika-login-email">Email login</label><input id="komika-login-email" type="email" required autoComplete="off" value={accountEmail} onChange={(event) => setAccountEmail(event.target.value)} className="input-field" placeholder="Email Akun Komika" /></div>
          <div><label className="label-field" htmlFor="komika-login-password">Password awal</label><div className="relative"><input id="komika-login-password" type={showAccountPassword ? 'text' : 'password'} required minLength={6} autoComplete="new-password" value={accountPassword} onChange={(event) => setAccountPassword(event.target.value)} className="input-field !pr-12" placeholder="Minimal 6 karakter" /><button type="button" onClick={() => setShowAccountPassword((visible) => !visible)} className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-blue-700" aria-label={showAccountPassword ? 'Sembunyikan password' : 'Tampilkan password'} title={showAccountPassword ? 'Sembunyikan password' : 'Tampilkan password'}>{showAccountPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div></div>
          <div className="flex gap-2 border-t border-slate-100 pt-3"><button type="button" onClick={() => setAccountAction(null)} disabled={accountActionSaving} className="btn-secondary flex-1">Batal</button><button type="submit" disabled={accountActionSaving} className="btn-primary flex-1"><UserPlus className="h-4 w-4" />{accountActionSaving ? 'Membuat...' : 'Buat Akun'}</button></div>
        </form>}
      </Modal>
      <Modal open={accountAction?.mode === 'manage'} onClose={() => { if (!accountActionSaving) setAccountAction(null); }} title="Kelola Akun Login" size="sm">
        {accountAction?.mode === 'manage' && <div className="space-y-4">
          <div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900"><p className="font-bold">{accountAction.komika.stage_name}</p><p className="mt-0.5 flex items-center gap-1.5 text-xs text-emerald-700"><Link2 className="h-3.5 w-3.5" />Akun Login Terhubung</p></div>
          <form onSubmit={submitAccountAction} className="space-y-3"><div><label className="label-field" htmlFor="komika-reset-password">Password baru</label><div className="relative"><input id="komika-reset-password" type={showAccountPassword ? 'text' : 'password'} required minLength={6} autoComplete="new-password" value={accountPassword} onChange={(event) => setAccountPassword(event.target.value)} className="input-field !pr-12" placeholder="Minimal 6 karakter" /><button type="button" onClick={() => setShowAccountPassword((visible) => !visible)} className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-blue-700" aria-label={showAccountPassword ? 'Sembunyikan password' : 'Tampilkan password'} title={showAccountPassword ? 'Sembunyikan password' : 'Tampilkan password'}>{showAccountPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div></div><button type="submit" disabled={accountActionSaving || accountPassword.length < 6} className="btn-primary w-full justify-center"><KeyRound className="h-4 w-4" />{accountActionSaving ? 'Menyimpan...' : 'Reset Password'}</button></form>
          <div className="flex gap-2 border-t border-slate-100 pt-3"><button type="button" onClick={() => setAccountAction(null)} disabled={accountActionSaving} className="btn-secondary flex-1">Tutup</button><button type="button" onClick={() => void deleteLinkedLogin()} disabled={accountActionSaving} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"><Trash2 className="h-4 w-4" />Hapus Akun</button></div>
        </div>}
      </Modal>

      <Modal open={Boolean(viewKomika)} onClose={() => setViewKomika(null)} title="Detail Komika" size="lg">
        {viewKomika && (
          <div className="-mx-1 space-y-5 sm:space-y-6">
            <div className="grid gap-4 sm:grid-cols-[190px_minmax(0,1fr)] sm:gap-6">
              <div className="overflow-hidden rounded-2xl bg-slate-100 ring-1 ring-slate-200">
                {viewKomika.photo ? <img src={viewKomika.photo} alt={viewKomika.stage_name} className="h-48 w-full object-contain sm:h-auto sm:aspect-[4/4.5]" /> : <div className="flex h-48 w-full items-center justify-center bg-gradient-to-br from-blue-100 to-blue-50 text-5xl font-extrabold text-blue-700 sm:h-auto sm:aspect-[4/4.5]">{viewKomika.stage_name.charAt(0)}</div>}
              </div>
              <div className="min-w-0 space-y-3 sm:space-y-4 sm:pt-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-600">Komika</p><h4 className="mt-1 truncate text-2xl font-black tracking-[-0.04em] text-slate-900 sm:text-3xl">{viewKomika.stage_name}</h4><p className="mt-1 truncate text-sm font-medium text-slate-500">{viewKomika.full_name}</p></div>
                  <StatusBadge status={viewKomika.status} />
                </div>
                {viewKomika.specialties.length > 0 && <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Specialties</p><div className="mt-2 flex flex-wrap gap-2">{viewKomika.specialties.map((specialty) => <span key={specialty} className="chip">{specialty}</span>)}</div></div>}
                {viewKomika.bio && <div className="border-t border-slate-200 pt-4"><p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Bio</p><p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-600">{viewKomika.bio}</p></div>}
                <div className="flex items-center gap-2 border-t border-slate-200 pt-4">
                  <SocialIconButton instagram={viewKomika.instagram_url} tiktok={viewKomika.tiktok_url} youtube={viewKomika.youtube_url} />
                  {viewKomika.whatsapp && <a href={waLink(viewKomika.whatsapp)} target="_blank" rel="noopener noreferrer" className="flex h-9 w-9 items-center justify-center rounded-full bg-green-50 text-green-700 transition hover:bg-green-100" title="Hubungi via WhatsApp" aria-label={`Hubungi ${viewKomika.stage_name} via WhatsApp`}><WhatsAppIcon className="h-4 w-4" /></a>}
                </div>
              </div>
            </div>
            <div className="flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-500"><CalendarDays className="h-5 w-5" /></span><div><p className="text-xs text-slate-500">Bergabung</p><p className="text-sm font-semibold text-slate-700">{viewKomika.joined_at || 'Belum diisi'}</p></div></div>
              <button onClick={() => { setViewKomika(null); onEdit(viewKomika); }} className="btn-secondary w-full !border-blue-200 !bg-blue-50 !text-blue-700 sm:w-auto"><Pencil className="h-4 w-4" /> Edit Komika</button>
            </div>
            <div className="border-t border-slate-200 pt-4">
              <h5 className="text-sm font-bold text-slate-900">Riwayat Open Mic</h5>
              <div className="mt-3 overflow-hidden rounded-xl border border-slate-200">
                <div className="flex items-center justify-between gap-3 bg-blue-50 px-3.5 py-3">
                  <span className="text-sm font-bold text-blue-900">Total Open Mic</span>
                  <span className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-sm font-extrabold text-blue-700">{(attendanceCounts[viewKomika.id] ?? 0) + (externalOpenMicCounts[viewKomika.id] ?? 0)}x</span>
                </div>
                <div className="divide-y divide-slate-100 bg-white px-3.5">
                  <div className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="text-slate-600">Internal</span>
                    <span className="font-bold text-slate-900">{attendanceCounts[viewKomika.id] ?? 0}x</span>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="text-slate-600">Eksternal</span>
                    <span className="font-bold text-slate-900">{externalOpenMicCounts[viewKomika.id] ?? 0}x</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function KomikaActivityLeaderboard({ rows, sources, loading, error, onRetry }: { rows: Komika[]; sources: { registrations: OpenMicRegistration[]; openMics: OpenMic[]; history: MemberOpenMicHistorySubmission[]; lineups: RecapOfficialLineup[]; experiences: RecapStageExperience[] } | null; loading: boolean; error: string; onRetry: () => Promise<void> }) {
  const { settings } = useSiteSettings();
  const [sortBy, setSortBy] = useState<'total' | 'open-mic' | 'journey'>('total');
  const [period, setPeriod] = useState<'all' | 'year'>('all');
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const todayParts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const today = `${todayParts.find((part) => part.type === 'year')?.value}-${todayParts.find((part) => part.type === 'month')?.value}-${todayParts.find((part) => part.type === 'day')?.value}`;
  const currentYear = Number(today.slice(0, 4));
  const activityYear = selectedYear ?? currentYear;
  const years = Array.from({ length: Math.max(0, currentYear - 2014 + 1) }, (_, index) => currentYear - index);
  const summaries = useMemo(() => !sources ? [] : rows.map((member) => {
    const memberRegistrations = sources.registrations.filter((item) => item.komika_id === member.id);
    const openMicIds = new Set(memberRegistrations.map((item) => item.open_mic_id));
    const recapSources: RecapSources = {
      registrations: memberRegistrations.map((item) => ({
        id: item.id,
        open_mic_id: item.open_mic_id,
        attendance_status: item.attendance_status,
        status: item.status,
      })),
      openMics: sources.openMics.filter((item) => openMicIds.has(item.id)).map((item) => ({
        id: item.id,
        title: item.title,
        date: item.date,
        venue: item.venue,
        location: item.location,
        status: item.status,
      })),
      history: sources.history.filter((item) => item.komika_id === member.id).map((item) => ({
        id: item.id,
        activity_type: item.activity_type ?? null,
        internal_open_mic_id: item.internal_open_mic_id ?? null,
        title: item.title,
        event_date: item.event_date,
        venue: item.venue,
        city: item.city,
        status: item.status,
      })),
      lineups: sources.lineups.filter((item) => item.komika_id === member.id),
      experiences: sources.experiences.filter((item) => item.komika_id === member.id),
    };
    const activity = period === 'all'
      ? buildKomikaLifetimeActivity(recapSources, today)
      : buildKomikaYearActivity(recapSources, activityYear, today);
    return { member, activity };
  }), [activityYear, period, rows, sources, today]);
  const rankedRows = [...summaries].sort((first, second) => {
    const firstValue = sortBy === 'total' ? first.activity.totalUniqueActivities : sortBy === 'open-mic' ? first.activity.openMicTotal : first.activity.journeyTotal;
    const secondValue = sortBy === 'total' ? second.activity.totalUniqueActivities : sortBy === 'open-mic' ? second.activity.openMicTotal : second.activity.journeyTotal;
    return secondValue - firstValue
      || first.member.stage_name.localeCompare(second.member.stage_name, 'id', { sensitivity: 'base' })
      || first.member.full_name.localeCompare(second.member.full_name, 'id', { sensitivity: 'base' })
      || first.member.id.localeCompare(second.member.id);
  }).map((entry, index) => ({ ...entry, rank: index + 1 }));
  const normalizedQuery = query.trim().toLocaleLowerCase('id-ID');
  const visibleRows = rankedRows.filter(({ member }) => !normalizedQuery
    || member.full_name.toLocaleLowerCase('id-ID').includes(normalizedQuery)
    || member.stage_name.toLocaleLowerCase('id-ID').includes(normalizedQuery));
  const sortLabel = sortBy === 'total' ? 'Semua Aktivitas' : sortBy === 'open-mic' ? 'Frekuensi Open Mic' : 'Pengalaman Panggung';
  const memberRankingWhatsAppLink = (member: Komika, activity: KomikaLifetimeActivity, rank: number) => {
    if (!member.whatsapp || !normalizeWhatsappNumber(member.whatsapp)) return null;
    const periodLabel = period === 'all' ? 'sepanjang masa' : `season ${activityYear}`;
    const message = `Halo, *${member.stage_name.trim() || member.full_name}*! 👋\n\nSelamat! 🎉 Kamu berhasil meraih *Ranking ${rank}* berdasarkan *${sortLabel}* dengan total *${activity.totalUniqueActivities} aktivitas unik* di Standupindo Cilegon untuk periode *${periodLabel}*.\n\nRincian aktivitasmu:\n• Open Mic internal: *${activity.openMicInternal} kali*\n• Open Mic eksternal: *${activity.openMicExternal} kali*\n• Pengalaman panggung internal: *${activity.journeyInternal} kali*\n• Pengalaman panggung eksternal: *${activity.journeyExternal} kali*\n\nTerima kasih sudah terus menjadi bagian dari perjalanan dan perkembangan komunitas Standupindo Cilegon.\n\nSebagai bentuk apresiasi atas konsistensi dan partisipasimu, kamu berhak mendapatkan reward dari Standupindo Cilegon.\n\nSilakan balas pesan ini untuk informasi lebih lanjut mengenai reward yang bisa kamu dapatkan, ya!\n\nTerus berkarya dan sampai jumpa di panggung berikutnya! 🎤`;
    return waLink(member.whatsapp, message);
  };

  return (
    <section aria-label="List Keaktifan Komika" className="space-y-3">
      <div className="print-sheet komika-ranking-print">
        <div className="print-brand">
          <img src={settings.logo_url || LOGO_URL} alt="Logo Standupindo Cilegon" />
          <div>
            <p className="print-kicker">LAPORAN KEAKTIFAN KOMIKA</p>
            <h1>RANKING KOMIKA</h1>
            <p>{settings.site_name} · {period === 'all' ? 'Sepanjang Masa' : `Per Tahun ${activityYear}`} · Urutan: {sortLabel}{query.trim() ? ` · Pencarian: ${query.trim()}` : ''}</p>
          </div>
        </div>
        <table>
          <thead><tr><th>Peringkat</th><th>Nama Panggung</th><th>Nama Lengkap</th><th>Open Mic Internal</th><th>Open Mic Eksternal</th><th>Total Open Mic</th><th>Panggung Internal</th><th>Panggung Eksternal</th><th>Total Panggung</th><th>Total Aktivitas</th></tr></thead>
          <tbody>{visibleRows.map(({ member, activity, rank }) => (
            <tr key={member.id}>
              <td>{rank}</td><td>{member.stage_name || '-'}</td><td>{member.full_name}</td>
              <td>{activity.openMicInternal}</td><td>{activity.openMicExternal}</td><td>{activity.openMicTotal}</td>
              <td>{activity.journeyInternal}</td><td>{activity.journeyExternal}</td><td>{activity.journeyTotal}</td><td>{activity.totalUniqueActivities}</td>
            </tr>
          ))}{visibleRows.length === 0 && <tr><td colSpan={10}>Tidak ada data untuk filter yang dipilih.</td></tr>}</tbody>
        </table>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_180px_150px_180px]">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari nama lengkap atau nama panggung..." className="input-field pl-10" aria-label="Cari Komika pada daftar keaktifan" />
        </div>
        <label className="sr-only" htmlFor="komika-activity-period">Filter periode</label>
        <select id="komika-activity-period" value={period} onChange={(event) => setPeriod(event.target.value as 'all' | 'year')} className="input-field">
          <option value="all">Sepanjang Masa</option>
          <option value="year">Per Tahun</option>
        </select>
        {period === 'year' && <>
          <label className="sr-only" htmlFor="komika-activity-year">Pilih tahun</label>
          <select id="komika-activity-year" value={activityYear} onChange={(event) => setSelectedYear(Number(event.target.value))} className="input-field">
            {years.map((year) => <option key={year} value={year}>{year}</option>)}
          </select>
        </>}
        <label className="sr-only" htmlFor="komika-activity-sort">Urutkan leaderboard</label>
        <select id="komika-activity-sort" value={sortBy} onChange={(event) => setSortBy(event.target.value as 'total' | 'open-mic' | 'journey')} className="input-field">
          <option value="total">Semua Aktivitas</option>
          <option value="open-mic">Frekuensi Open Mic</option>
          <option value="journey">Pengalaman Panggung</option>
        </select>
      </div>
      <p className="text-[11px] leading-4 text-slate-500">{period === 'all' ? 'Sepanjang masa' : `Tahun ${activityYear}`} · Aktif dan Archived. Aktivitas unik mencocokkan tanggal, nama acara, dan lokasi untuk mencegah hitung ganda.</p>
      {error ? <div className="flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center sm:justify-between">
        <p role="alert" className="text-sm font-semibold text-red-800">{error}</p>
        <button type="button" onClick={() => void onRetry()} className="rounded-xl bg-white px-3 py-2 text-sm font-bold text-red-700 ring-1 ring-red-200 hover:bg-red-100">Coba lagi</button>
      </div> : loading || !sources ? <div className="space-y-3">{[1, 2, 3].map((item) => <div key={item} className="h-40 skeleton" />)}</div>
        : visibleRows.length === 0 ? <AdminEmptyState title={normalizedQuery ? 'Komika tidak ditemukan.' : 'Belum ada data keaktifan Komika.'} />
          : <ol className="space-y-3">
            {visibleRows.map(({ member, activity, rank }) => (
              <li key={member.id} className={`overflow-hidden rounded-2xl border shadow-sm ${rank === 1 ? 'border-[#d4af37] bg-[linear-gradient(135deg,#fff8d6_0%,#f3d37a_45%,#c9972b_100%)] shadow-[0_0_22px_rgba(212,175,55,0.42),0_8px_20px_rgba(146,102,18,0.18)]' : rank === 2 ? 'border-[#aeb7c2] bg-[linear-gradient(135deg,#f8fafc_0%,#d7dde4_46%,#aeb7c2_100%)] shadow-[0_0_22px_rgba(192,192,192,0.5),0_8px_20px_rgba(71,85,105,0.16)]' : rank === 3 ? 'border-[#b87333] bg-[linear-gradient(135deg,#ffe0bd_0%,#cd7f32_48%,#934b1d_100%)] shadow-[0_0_22px_rgba(205,127,50,0.42),0_8px_20px_rgba(120,53,15,0.18)]' : 'border-slate-200 bg-white'}`}>
                <div className={`flex items-center gap-2.5 p-2.5 sm:gap-3 sm:p-3 ${rank <= 3 ? 'bg-white/55' : ''}`}>
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-extrabold shadow-sm ${rank === 1 ? 'border-[#a67c00] bg-[linear-gradient(145deg,#fff1a8,#d4af37_55%,#9c761b)] text-[#4a3500] shadow-[0_0_10px_rgba(255,235,130,0.9)]' : rank === 2 ? 'border-[#7d8792] bg-[linear-gradient(145deg,#ffffff,#c0c0c0_55%,#8d969f)] text-slate-800 shadow-[0_0_10px_rgba(255,255,255,0.85)]' : rank === 3 ? 'border-[#8f451d] bg-[linear-gradient(145deg,#f5bd82,#cd7f32_55%,#8f451d)] text-[#3d1b08] shadow-[0_0_10px_rgba(255,190,120,0.75)]' : 'border-slate-200 bg-slate-50 text-slate-600'}`} aria-label={`Peringkat ${rank}`}>{rank}</span>
                  {member.photo ? <img src={member.photo} alt={member.stage_name} className="h-10 w-10 shrink-0 rounded-full bg-slate-100 object-cover ring-1 ring-slate-200 sm:h-11 sm:w-11" /> : <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-700 ring-1 ring-blue-100 sm:h-11 sm:w-11"><Users className="h-5 w-5" /></div>}
                  <div className="min-w-0 flex-1">
                    <p className="flex min-w-0 items-center gap-1.5 text-sm font-extrabold text-slate-900">
                      <span className="truncate">{member.stage_name.trim() || member.full_name}</span>
                      {rank <= 3 && <Crown className={`h-5 w-5 shrink-0 drop-shadow-sm ${rank === 1 ? 'fill-amber-400 text-amber-500' : rank === 2 ? 'fill-slate-300 text-slate-500' : 'fill-orange-700 text-orange-800'}`} aria-label={`Peringkat ${rank}`} />}
                    </p>
                    {member.stage_name.trim() && <p className="truncate text-xs text-slate-500">{member.full_name}</p>}
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[8px] font-bold uppercase leading-tight tracking-wide text-slate-500 sm:text-[9px]">Total Semua Aktivitas</p>
                    <p className="text-base font-black leading-tight tabular-nums text-blue-800">{activity.totalUniqueActivities}</p>
                  </div>
                  {period === 'year' && rank <= 3 && memberRankingWhatsAppLink(member, activity, rank) && (
                    <a
                      href={memberRankingWhatsAppLink(member, activity, rank) ?? undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-green-100 text-green-700 transition hover:bg-green-200"
                      aria-label={`Hubungi ${member.stage_name || member.full_name} melalui WhatsApp`}
                      title={`Kirim apresiasi ranking ${rank} via WhatsApp`}
                    >
                      <WhatsAppIcon className="h-4 w-4" />
                    </a>
                  )}
                </div>
                <div className={`grid grid-cols-2 gap-2 border-t px-2.5 py-2 sm:px-3 ${rank === 1 ? 'border-[#d4af37]/50 bg-white/35' : rank === 2 ? 'border-[#aeb7c2]/60 bg-white/35' : rank === 3 ? 'border-[#b87333]/50 bg-white/30' : 'border-slate-100'}`}>
                  <div className={`flex min-w-0 items-center justify-between gap-2 rounded-xl px-2.5 py-2 ${rank === 1 ? 'bg-white/75' : rank === 2 ? 'bg-white/75' : rank === 3 ? 'bg-white/70' : 'bg-blue-50/70'}`}>
                    <div className="min-w-0">
                      <p className="truncate text-[9px] font-bold uppercase leading-tight tracking-wide text-blue-800">Open Mic</p>
                      <p className="mt-1 text-[10px] font-medium leading-tight text-slate-600">Int {activity.openMicInternal} · Eks {activity.openMicExternal}</p>
                    </div>
                    <p className="shrink-0 text-lg font-black leading-none tabular-nums text-slate-900">{activity.openMicTotal}</p>
                  </div>
                  <div className={`flex min-w-0 items-center justify-between gap-2 rounded-xl px-2.5 py-2 ${rank <= 3 ? 'bg-white/75' : 'bg-slate-50'}`}>
                    <div className="min-w-0">
                      <p className="truncate text-[9px] font-bold uppercase leading-tight tracking-wide text-slate-600">Pengalaman Panggung</p>
                      <p className="mt-1 text-[10px] font-medium leading-tight text-slate-600">Int {activity.journeyInternal} · Eks {activity.journeyExternal}</p>
                    </div>
                    <p className="shrink-0 text-lg font-black leading-none tabular-nums text-slate-900">{activity.journeyTotal}</p>
                  </div>
                </div>
              </li>
            ))}
          </ol>}
    </section>
  );
}

function TicketOrdersPage({ orders, events, loading, onStatusChange, onDelete, audienceMode = false }: { orders: TicketOrder[]; events: EventItem[]; loading: boolean; onStatusChange: (id: string, status: TicketOrderStatus) => void; onDelete: (id: string) => void; audienceMode?: boolean }) {
  const { settings } = useSiteSettings();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TicketOrderStatus>('all');
  const [eventFilter, setEventFilter] = useState<string>('all');
  const [expandedOrders, setExpandedOrders] = useState<Record<string, boolean>>({});

  const eventMap = useMemo(() => new Map(events.map((event) => [event.id, event.title])), [events]);
  const statusOptions: TicketOrderStatus[] = audienceMode ? ['Lunas', 'Terverifikasi', 'Selesai'] : ['Menunggu Pembayaran', 'Menunggu Verifikasi', 'Lunas', 'Ditolak', 'Expired', 'Sudah Bayar', 'Terverifikasi', 'Selesai', 'Dibatalkan'];

  const filteredOrders = useMemo(() => {
    const query = search.trim().toLowerCase();

    return orders.filter((order) => {
      const matchesSearch = !query || [order.order_number ?? '', order.full_name, order.email ?? '', order.ticket_category, order.notes ?? '', order.whatsapp, eventMap.get(order.event_id) ?? ''].join(' ').toLowerCase().includes(query);
      const matchesStatus = statusFilter === 'all' || order.status === statusFilter;
      const matchesEvent = eventFilter === 'all' || order.event_id === eventFilter;
      return matchesSearch && matchesStatus && matchesEvent;
    });
  }, [eventFilter, eventMap, orders, search, statusFilter]);

  function printTicketOrders() {
    document.body.dataset.printMode = 'ticket-orders';
    window.setTimeout(() => {
      window.print();
      delete document.body.dataset.printMode;
    }, 0);
  }

  const selectedEventTitle = eventFilter === 'all' ? 'Semua Event' : eventMap.get(eventFilter) ?? 'Event tidak ditemukan';
  const selectedStatusTitle = statusFilter === 'all' ? 'Semua Status' : statusFilter;

  async function openTicketOrderWhatsApp(order: TicketOrder) {
    const popup = window.open('about:blank', '_blank');
    if (!popup) return;

    const { data } = await supabase.from('ticket_orders').select('*').eq('id', order.id).maybeSingle();
    const latestOrder = (data as TicketOrder | null) ?? order;
    const eventTitle = eventMap.get(latestOrder.event_id) ?? 'Event';
    const href = generateTicketOrderWhatsAppUrl(latestOrder.whatsapp, latestOrder, eventTitle, latestOrder.status);
    if (href === '#') {
      popup.close();
      return;
    }
    popup.location.href = href;
  }

  return (
    <div className="space-y-5">
      <WorkspacePageHeader title={audienceMode ? 'Penonton' : 'Order Tiket'} subtitle={`${filteredOrders.length} ${audienceMode ? 'order lunas' : 'order'} sesuai filter.`} eyebrow={audienceMode ? 'Event Workspace' : 'Ticket Workspace'} action={<button type="button" onClick={printTicketOrders} disabled={loading || filteredOrders.length === 0} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-blue-700 shadow-sm transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40" title="Print data sesuai filter" aria-label="Print data sesuai filter"><Printer className="h-4 w-4" /></button>} />

      <div className="grid gap-3 md:grid-cols-[1fr_220px]">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari nama, nomor order, atau WhatsApp..."
            className="input-field !text-slate-900 pl-10"
            aria-label="Cari data penonton"
          />
        </div>

        <select value={eventFilter} onChange={(event) => setEventFilter(event.target.value)} className="input-field !text-slate-900">
          <option value="all">Semua Event</option>
          {events.map((event) => (
            <option key={event.id} value={event.id}>{event.title}</option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${statusFilter === 'all' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}
        >
          Semua
        </button>
        {statusOptions.map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setStatusFilter(status)}
            className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${statusFilter === status ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}
          >
            {status}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">{[1, 2, 3].map((n) => <div key={n} className="h-24 skeleton rounded-2xl" />)}</div>
      ) : filteredOrders.length === 0 ? (
        <AdminEmptyState title={search || statusFilter !== 'all' || eventFilter !== 'all' ? 'Data penonton tidak ditemukan.' : 'Belum ada pemesanan tiket.'} />
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-2xl bg-white shadow-soft ring-1 ring-slate-200/70 lg:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1380px] table-auto text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="whitespace-nowrap px-4 py-3">No. Pesanan</th>
                    <th className="whitespace-nowrap px-4 py-3">Nama</th>
                    <th className="whitespace-nowrap px-4 py-3">Email</th>
                    <th className="whitespace-nowrap px-4 py-3">WhatsApp</th>
                    <th className="min-w-[180px] px-4 py-3">Event</th>
                    <th className="whitespace-nowrap px-4 py-3">Kategori</th>
                    <th className="whitespace-nowrap px-4 py-3">Jumlah</th>
                    <th className="whitespace-nowrap px-4 py-3">Harga Satuan</th>
                    <th className="whitespace-nowrap px-4 py-3">Total</th>
                    <th className="min-w-[150px] px-4 py-3">Catatan</th>
                    <th className="whitespace-nowrap px-4 py-3">Waktu</th>
                    <th className="min-w-[175px] whitespace-nowrap px-4 py-3">Status</th>
                    <th className="whitespace-nowrap px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredOrders.map((order) => (
                    <tr key={order.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-bold text-blue-700">{order.order_number || '—'}</td>
                      <td className="px-4 py-3 font-semibold text-slate-800">{order.full_name}</td>
                      <td className="px-4 py-3 text-slate-600">{order.email || '—'}</td>
                      <td className="px-4 py-3">
                        {audienceMode ? order.whatsapp : <button type="button" onClick={() => void openTicketOrderWhatsApp(order)} className="font-medium text-green-700 hover:text-green-800" title="Kirim pesan WhatsApp sesuai status terbaru" aria-label={`Kirim pesan WhatsApp untuk ${order.order_number || order.full_name}`}>{order.whatsapp}</button>}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{eventMap.get(order.event_id) ?? 'Event tidak ditemukan'}</td>
                      <td className="px-4 py-3 text-slate-600">{order.ticket_category}</td>
                      <td className="px-4 py-3 text-slate-600">{order.quantity}</td>
                      <td className="px-4 py-3 text-slate-600">{formatPrice(order.unit_price)}</td>
                      <td className="px-4 py-3 font-bold text-slate-800">{formatPrice(order.total_price)}</td>
                      <td className="px-4 py-3 text-slate-500">{order.notes || '—'}</td>
                      <td className="px-4 py-3 text-slate-500">{new Date(order.created_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}</td>
                      <td className="min-w-[175px] whitespace-nowrap px-4 py-3">
                        {audienceMode ? <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${ticketOrderStatusTone(order.status)}`}>{order.status}</span> : <select
                          value={order.status}
                          onChange={(event) => onStatusChange(order.id, event.target.value as TicketOrderStatus)}
                          className="input-field !min-h-0 !w-full !min-w-[155px] !py-1.5 !text-xs !font-bold !text-slate-800"
                          aria-label={`Status pesanan ${order.order_number || order.full_name}`}
                        >
                          {statusOptions.map((status) => (
                            <option key={status} value={status}>{status}</option>
                          ))}
                        </select>}
                      </td>
                      <td className="px-4 py-3">
                        {!audienceMode && <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => onDelete(order.id)}
                            className="rounded-lg p-2 text-red-600 transition hover:bg-red-50"
                            title="Hapus pemesanan"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-2 lg:hidden">
            {filteredOrders.map((order) => (
              <div key={order.id} className="rounded-2xl bg-white p-3 shadow-soft ring-1 ring-slate-200/70">
                <div className="flex items-start justify-between gap-3">
                  <button type="button" onClick={() => setExpandedOrders((current) => ({ ...current, [order.id]: !current[order.id] }))} className="flex min-w-0 items-start gap-2 text-left">
                    <ChevronRight className={`mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform ${expandedOrders[order.id] ? 'rotate-90' : ''}`} />
                    <div className="min-w-0">
                    <p className="font-mono text-xs font-bold text-blue-700">{order.order_number || '—'}</p>
                    <p className="mt-0.5 truncate text-base font-extrabold text-slate-950">{order.full_name}</p>
                    <p className="mt-0.5 truncate text-xs font-semibold text-slate-600">{eventMap.get(order.event_id) ?? 'Event tidak ditemukan'}</p>
                    </div>
                  </button>
                  {!audienceMode && <button type="button" onClick={() => onDelete(order.id)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-red-600 transition hover:bg-red-50" title="Hapus pemesanan" aria-label={`Hapus pemesanan ${order.order_number || order.full_name}`}>
                    <Trash2 className="h-4 w-4" />
                  </button>}
                </div>

                {expandedOrders[order.id] && <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-2 text-xs text-slate-700">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">Email</p>
                    <p className="mt-0.5 truncate font-semibold text-slate-800" title={order.email || '—'}>{order.email || '—'}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">WhatsApp</p>
                    {audienceMode ? <p className="mt-0.5 font-bold text-slate-800">{order.whatsapp}</p> : <button type="button" onClick={() => void openTicketOrderWhatsApp(order)} className="mt-0.5 block font-bold text-green-700" title="Kirim pesan WhatsApp sesuai status terbaru" aria-label={`Kirim pesan WhatsApp untuk ${order.order_number || order.full_name}`}>{order.whatsapp}</button>}
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">Tiket</p>
                    <p className="mt-0.5 font-semibold text-slate-800">{order.ticket_category} · {order.quantity}x</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">Total</p>
                    <p className="mt-0.5 font-extrabold text-slate-950">{formatPrice(order.total_price)}</p>
                  </div>
                </div>}

                {expandedOrders[order.id] && order.notes && (
                  <div className="mt-2 rounded-lg bg-slate-100 px-2.5 py-2 text-xs leading-4 text-slate-700">
                    <span className="font-bold text-slate-500">Catatan: </span>{order.notes}
                  </div>
                )}

                {!audienceMode && <div className="mt-2.5 flex items-center gap-2">
                  <p className="shrink-0 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">Status</p>
                  <select
                    value={order.status}
                    onChange={(event) => onStatusChange(order.id, event.target.value as TicketOrderStatus)}
                    className="input-field !min-h-0 !w-full !min-w-0 flex-1 !py-1.5 !text-xs !font-bold !text-slate-800"
                    aria-label={`Status pesanan ${order.order_number || order.full_name}`}
                  >
                    {statusOptions.map((status) => (
                      <option key={status} value={status}>{status}</option>
                    ))}
                  </select>
                </div>}
                {audienceMode && <div className="mt-2.5 flex items-center gap-2"><p className="shrink-0 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">Status</p><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${ticketOrderStatusTone(order.status)}`}>{order.status}</span></div>}
              </div>
            ))}
          </div>

          <div className="print-sheet ticket-orders-print">
            <div className="print-brand">
              <img src={settings.logo_url || LOGO_URL} alt="Logo Standupindo Cilegon" />
              <div>
                <h1>DATA PENONTON</h1>
                <p>{settings.site_name} · {selectedEventTitle} · {selectedStatusTitle}</p>
                {search.trim() && <p>Pencarian: {search.trim()}</p>}
              </div>
            </div>
            <table>
              <thead>
                <tr><th>No. Pesanan</th><th>Nama</th><th>Email</th><th>WhatsApp</th><th>Tiket</th><th>Jumlah</th><th>Total</th><th>Waktu</th><th>Status</th><th>Catatan</th></tr>
              </thead>
              <tbody>
                {filteredOrders.map((order) => (
                  <tr key={order.id}>
                    <td>{order.order_number || '-'}</td>
                    <td>{order.full_name}</td>
                    <td>{order.email || '-'}</td>
                    <td>{order.whatsapp}</td>
                    <td>{eventMap.get(order.event_id) ?? 'Event tidak ditemukan'}<br />{order.ticket_category}</td>
                    <td>{order.quantity}</td>
                    <td>{formatPrice(order.total_price)}</td>
                    <td>{new Date(order.created_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}</td>
                    <td>{order.status}</td>
                    <td>{order.notes || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

interface EvaluatorMemberAccount {
  id: string;
  email?: string;
  active: boolean;
  role: 'member' | 'evaluator';
  profile?: { stage_name: string; full_name: string; photo: string | null; status: string } | null;
}

function EvaluatorAssignmentView({ openMics, komika, assignments, currentUserId, onReload, onNotice }: { openMics: OpenMic[]; komika: Komika[]; assignments: EvaluatorAssignment[]; currentUserId: string | null; onReload: () => Promise<void>; onNotice: AdminNoticeHandler }) {
  const [openMicId, setOpenMicId] = useState<string>('');
  const [scope, setScope] = useState<'all' | 'selected'>('all');
  const [openMicSearch, setOpenMicSearch] = useState('');
  const [openMicPickerOpen, setOpenMicPickerOpen] = useState(false);
  const [evaluatorUserId, setEvaluatorUserId] = useState('');
  const [evaluatorSearch, setEvaluatorSearch] = useState('');
  const [evaluatorPickerOpen, setEvaluatorPickerOpen] = useState(false);
  const [memberEvaluators, setMemberEvaluators] = useState<EvaluatorMemberAccount[]>([]);
  const [memberEvaluatorsLoading, setMemberEvaluatorsLoading] = useState(true);
  const [memberEvaluatorsError, setMemberEvaluatorsError] = useState('');
  const [status, setStatus] = useState<'active' | 'inactive'>('active');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [deleteAssignment, setDeleteAssignment] = useState<EvaluatorAssignment | null>(null);
  const [assignmentSearch, setAssignmentSearch] = useState('');
  const [unassignedEvaluatorSearch, setUnassignedEvaluatorSearch] = useState('');
  const [expandedAssignmentIds, setExpandedAssignmentIds] = useState<Set<string>>(new Set());
  const loadMemberEvaluators = useCallback(async () => {
    setMemberEvaluatorsLoading(true);
    setMemberEvaluatorsError('');
    const { data, error } = await supabase.functions.invoke('admin-manage-members', { body: { action: 'list' } });
    setMemberEvaluatorsLoading(false);
    if (error || data?.error) {
      setMemberEvaluatorsError(error?.message ?? data?.error ?? 'Daftar evaluator gagal dimuat.');
      return;
    }
    setMemberEvaluators(((data?.members as EvaluatorMemberAccount[]) ?? []).filter((account) => account.role === 'evaluator'));
  }, []);
  useEffect(() => { void loadMemberEvaluators(); }, [loadMemberEvaluators]);

  const assignedEvaluatorIds = new Set(assignments.filter((assignment) => assignment.status === 'active' && (scope === 'all' || assignment.open_mic_id === null || assignment.open_mic_id === openMicId)).map((assignment) => assignment.evaluator_user_id));
  const evaluatorProfiles = komika
    .filter((profile) => profile.user_id && !assignedEvaluatorIds.has(profile.user_id))
    .sort((a, b) => a.stage_name.localeCompare(b.stage_name, 'id', { sensitivity: 'base' }));
  const filteredEvaluatorProfiles = evaluatorProfiles.filter((profile) => `${profile.stage_name} ${profile.full_name}`.toLowerCase().includes(evaluatorSearch.trim().toLowerCase()));
  const selectedEvaluatorProfile = komika.find((profile) => profile.user_id === evaluatorUserId);
  const selectedEvaluatorAccount = memberEvaluators.find((account) => account.id === evaluatorUserId);
  const selectedOpenMic = openMics.find((mic) => mic.id === openMicId);
  const filteredOpenMics = openMics
    .filter((mic) => mic.title.toLowerCase().includes(openMicSearch.trim().toLowerCase()))
    .sort((a, b) => a.title.localeCompare(b.title, 'id', { sensitivity: 'base' }));
  const assignedEvaluatorAccountIds = new Set(assignments.map((assignment) => assignment.evaluator_user_id));
  const unassignedEvaluatorAccounts = memberEvaluators.filter((account) => !assignedEvaluatorAccountIds.has(account.id));
  const normalizedUnassignedSearch = unassignedEvaluatorSearch.trim().toLowerCase();
  const filteredUnassignedEvaluatorAccounts = unassignedEvaluatorAccounts.filter((account) => (
    `${account.profile?.stage_name ?? ''} ${account.profile?.full_name ?? ''} ${account.email ?? ''}`
      .toLowerCase()
      .includes(normalizedUnassignedSearch)
  ));
  const getEvaluatorDisplay = (userId: string) => {
    const profile = komika.find((item) => item.user_id === userId);
    const account = memberEvaluators.find((item) => item.id === userId);
    return {
      name: profile?.stage_name ?? account?.profile?.stage_name ?? account?.email ?? 'Evaluator',
      fullName: profile?.full_name ?? account?.profile?.full_name ?? account?.email ?? '',
      photo: profile?.photo ?? account?.profile?.photo ?? null,
      account,
    };
  };
  const visibleAssignments = assignments.filter((assignment) => {
    const mic = openMics.find((row) => row.id === assignment.open_mic_id);
    const evaluator = getEvaluatorDisplay(assignment.evaluator_user_id);
    const searchText = `${mic?.title ?? 'Semua Open Mic'} ${evaluator.name} ${evaluator.fullName} ${assignment.status}`.toLowerCase();
    return searchText.includes(assignmentSearch.trim().toLowerCase());
  });

  function startAssignmentForAccount(account: EvaluatorMemberAccount) {
    setScope('selected');
    setOpenMicId('');
    setOpenMicSearch('');
    setEvaluatorUserId(account.id);
    setEvaluatorSearch('');
    setStatus('active');
    setFormError('');
    setCreateModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError('');
    if ((scope === 'selected' && !openMicId.trim()) || !evaluatorUserId.trim()) {
      setFormError(`${scope === 'selected' ? 'Pilih Open Mic dan ' : ''}nama evaluator.`);
      return;
    }

    setSaving(true);
    const { error } = await supabase.from('evaluator_assignments').insert({
      open_mic_id: scope === 'all' ? null : openMicId,
      evaluator_user_id: evaluatorUserId,
      assigned_by: currentUserId,
      status,
    });
    setSaving(false);

    if (error) {
      onNotice('Gagal menambah assignment evaluator: ' + error.message, 'error');
      return;
    }

    const { data: roleData, error: roleError } = await supabase.functions.invoke('admin-manage-members', {
      body: { action: 'update-role', user_id: evaluatorUserId, role: 'evaluator' },
    });
    await loadMemberEvaluators();

    setOpenMicId('');
    setScope('all');
    setOpenMicSearch('');
    setOpenMicPickerOpen(false);
    setEvaluatorUserId('');
    setEvaluatorSearch('');
    setEvaluatorPickerOpen(false);
    setStatus('active');
    setCreateModalOpen(false);
    onNotice(roleError || roleData?.error ? 'Assignment tersimpan, tetapi role akun belum berubah. Coba ubah role dari menu Akun Member.' : 'Assignment evaluator berhasil disimpan dan akun ditetapkan sebagai Evaluator.', roleError || roleData?.error ? 'warning' : 'success');
    await onReload();
  }

  async function handleDelete(id: string) {
    const { error } = await supabase.from('evaluator_assignments').delete().eq('id', id);
    if (error) {
      onNotice('Gagal menghapus assignment evaluator.', 'error');
      return;
    }
    setDeleteAssignment(null);
    onNotice('Assignment evaluator berhasil dihapus.', 'success');
    await onReload();
  }

  async function handleToggle(assignment: EvaluatorAssignment) {
    const nextStatus = assignment.status === 'active' ? 'inactive' : 'active';
    const evaluatorAccount = memberEvaluators.find((account) => account.id === assignment.evaluator_user_id);
    if (nextStatus === 'active' && (!evaluatorAccount || !evaluatorAccount.active)) {
      onNotice(evaluatorAccount ? 'Aktifkan akun evaluator terlebih dahulu.' : 'Aktifkan role Evaluator dari menu Akun Member terlebih dahulu.', 'error');
      return;
    }
    const { error } = await supabase.from('evaluator_assignments').update({ status: nextStatus, updated_at: new Date().toISOString() }).eq('id', assignment.id);
    if (error) {
      onNotice('Gagal mengubah status assignment evaluator: ' + error.message, 'error');
      return;
    }
    onNotice(`Assignment evaluator ${nextStatus === 'active' ? 'diaktifkan' : 'dinonaktifkan'}.`, 'success');
    await onReload();
  }

  return (
    <div className="space-y-5">
      <WorkspacePageHeader eyebrow="Menu Lainnya" title="Evaluator" subtitle="Tetapkan evaluator ke Open Mic berdasarkan profil komika yang sudah terhubung ke akun." action={<button type="button" onClick={() => setCreateModalOpen(true)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-blue-700 shadow-sm transition hover:bg-blue-50" aria-label="Tambah assignment evaluator" title="Tambah assignment evaluator"><Plus className="h-5 w-5" /></button>} />

      <Modal open={createModalOpen} onClose={() => setCreateModalOpen(false)} title="Tambah Assignment Evaluator" titleEyebrow="Kelola Evaluator" size="lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}
        <div className="grid gap-4 md:grid-cols-3">
          <div className="md:col-span-1">
            <span className="label-field">Cakupan Assignment</span>
            <div className="grid gap-2">
              <label className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition ${scope === 'all' ? 'border-blue-700 bg-blue-700 text-white shadow-sm' : 'border-slate-200 bg-white hover:border-blue-300'}`}>
                <input type="radio" name="evaluator-scope" value="all" checked={scope === 'all'} onChange={() => { setScope('all'); setOpenMicPickerOpen(false); }} className="mt-0.5 h-4 w-4 text-blue-600" />
                <span><span className={`block text-sm font-bold ${scope === 'all' ? 'text-white' : 'text-slate-900'}`}>Semua Open Mic</span><span className={`mt-0.5 block text-xs ${scope === 'all' ? 'text-blue-100' : 'text-slate-500'}`}>Mulai setelah evaluator ditugaskan</span></span>
              </label>
              <label className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition ${scope === 'selected' ? 'border-blue-700 bg-blue-700 text-white shadow-sm' : 'border-slate-200 bg-white hover:border-blue-300'}`}>
                <input type="radio" name="evaluator-scope" value="selected" checked={scope === 'selected'} onChange={() => setScope('selected')} className="mt-0.5 h-4 w-4 text-blue-600" />
                <span><span className={`block text-sm font-bold ${scope === 'selected' ? 'text-white' : 'text-slate-900'}`}>Open Mic tertentu</span><span className={`mt-0.5 block text-xs ${scope === 'selected' ? 'text-blue-100' : 'text-slate-500'}`}>Pilih satu Open Mic</span></span>
              </label>
            </div>
          </div>

          <div className="md:col-span-1">
            <label className="label-field" htmlFor="eval-open-mic">Open Mic pilihan</label>
            <div className="relative">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="eval-open-mic"
                  value={scope === 'all' ? 'Semua Open Mic' : selectedOpenMic?.title ?? openMicSearch}
                  onChange={(e) => { setOpenMicId(''); setOpenMicSearch(e.target.value); setOpenMicPickerOpen(true); }}
                  onFocus={() => scope === 'selected' && setOpenMicPickerOpen(true)}
                  disabled={scope === 'all'}
                  className="input-field !pr-10 !pl-10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                  placeholder="Cari Open Mic..."
                  autoComplete="off"
                />
                <button type="button" onClick={() => setOpenMicPickerOpen((value) => !value)} disabled={scope === 'all'} className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50" aria-label="Buka pilihan Open Mic">
                  <ChevronRight className={`h-4 w-4 transition-transform ${openMicPickerOpen ? 'rotate-90 text-blue-600' : ''}`} />
                </button>
              </div>
              {openMicPickerOpen && scope === 'selected' && <>
                <button type="button" className="fixed inset-0 z-20 cursor-default" onClick={() => setOpenMicPickerOpen(false)} aria-label="Tutup pilihan Open Mic" />
                <div className="absolute left-0 right-0 top-full z-30 mt-2 max-h-64 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-[0_16px_36px_rgba(15,23,42,0.18)]">
                  {filteredOpenMics.map((mic) => <button key={mic.id} type="button" onClick={() => { setOpenMicId(mic.id); setOpenMicSearch(''); setOpenMicPickerOpen(false); }} className={`flex min-h-[60px] w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left transition ${mic.id === openMicId ? 'bg-blue-700 text-white' : 'text-slate-800 hover:bg-slate-100'}`}>
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="relative flex h-12 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-100 text-slate-400">
                        <CalendarDays className="h-5 w-5" aria-hidden="true" />
                        {mic.poster && <img src={mic.poster} alt="" onError={(event) => { event.currentTarget.style.display = 'none'; }} className="absolute inset-0 h-full w-full object-cover" />}
                      </span>
                      <span className="min-w-0">
                        <span className={`block truncate text-sm font-bold ${mic.id === openMicId ? 'text-white' : 'text-slate-800'}`}>{mic.title}</span>
                        <span className={`mt-0.5 block truncate text-xs ${mic.id === openMicId ? 'text-blue-100' : 'text-slate-500'}`}>{formatDate(mic.date)} · {mic.venue}</span>
                      </span>
                    </span>
                    {mic.id === openMicId && <Check className="h-4 w-4 shrink-0 text-white" />}
                  </button>)}
                  {filteredOpenMics.length === 0 && <p className="px-3 py-3 text-sm text-slate-500">Open Mic tidak ditemukan.</p>}
                </div>
              </>}
            </div>
          </div>

          <div className="md:col-span-1">
            <label className="label-field" htmlFor="eval-komika">Akun Evaluator</label>
            <div className="relative">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="eval-komika"
                  value={selectedEvaluatorProfile?.stage_name ?? selectedEvaluatorAccount?.profile?.stage_name ?? selectedEvaluatorAccount?.email ?? evaluatorSearch}
                  onChange={(e) => { setEvaluatorUserId(''); setEvaluatorSearch(e.target.value); setEvaluatorPickerOpen(true); }}
                  onFocus={() => setEvaluatorPickerOpen(true)}
                  className="input-field !pr-10 !pl-10"
                  placeholder="Cari akun evaluator..."
                  autoComplete="off"
                />
                <button type="button" onClick={() => setEvaluatorPickerOpen((value) => !value)} className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100" aria-label="Buka pilihan evaluator">
                  <ChevronRight className={`h-4 w-4 transition-transform ${evaluatorPickerOpen ? 'rotate-90 text-blue-600' : ''}`} />
                </button>
              </div>
              {evaluatorPickerOpen && <>
                <button type="button" className="fixed inset-0 z-20 cursor-default" onClick={() => setEvaluatorPickerOpen(false)} aria-label="Tutup pilihan evaluator" />
                <div className="absolute left-0 right-0 top-full z-30 mt-2 max-h-64 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-[0_16px_36px_rgba(15,23,42,0.18)]">
                  {filteredEvaluatorProfiles.map((profile) => <button key={profile.id} type="button" onClick={() => { setEvaluatorUserId(profile.user_id ?? ''); setEvaluatorSearch(''); setEvaluatorPickerOpen(false); }} className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition ${profile.user_id === evaluatorUserId ? 'bg-blue-700 text-white' : 'hover:bg-slate-100'}`}><span className="min-w-0"><span className={`block truncate text-sm font-bold ${profile.user_id === evaluatorUserId ? 'text-white' : 'text-slate-800'}`}>{profile.stage_name}</span><span className={`block truncate text-xs ${profile.user_id === evaluatorUserId ? 'text-blue-100' : 'text-slate-500'}`}>{profile.full_name}</span></span>{profile.user_id === evaluatorUserId && <Check className="h-4 w-4 shrink-0 text-white" />}</button>)}
                  {filteredEvaluatorProfiles.length === 0 && <p className="px-3 py-3 text-sm text-slate-500">{evaluatorProfiles.length === 0 ? 'Semua akun yang tersedia sudah terdaftar.' : 'Akun evaluator tidak ditemukan.'}</p>}
                </div>
              </>}
            </div>
            {evaluatorProfiles.length === 0 && <p className="mt-1.5 text-xs text-amber-600">Semua akun evaluator sudah terdaftar untuk cakupan ini.</p>}
          </div>

          <div className="md:col-span-1">
            <span className="label-field">Status Assignment</span>
            <label className="flex min-h-[50px] cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 transition hover:border-blue-300">
              <span>
                <span className="block text-sm font-bold text-slate-900">{status === 'active' ? 'Aktif' : 'Nonaktif'}</span>
                <span className="block text-xs text-slate-500">{status === 'active' ? 'Bisa membuka evaluasi' : 'Akses evaluasi dimatikan'}</span>
              </span>
              <span className={`relative h-6 w-11 rounded-full transition-colors ${status === 'active' ? 'bg-emerald-600' : 'bg-slate-300'}`}>
                <input id="eval-status" type="checkbox" checked={status === 'active'} onChange={(e) => setStatus(e.target.checked ? 'active' : 'inactive')} className="peer sr-only" />
                <span className="absolute left-1 top-1 h-4 w-4 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-5" />
              </span>
            </label>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
          <button type="button" onClick={() => setCreateModalOpen(false)} className="btn-secondary min-h-11 justify-center sm:min-w-28">Batal</button>
          <button type="submit" disabled={saving} className="btn-primary min-h-11 justify-center sm:min-w-44">
            {saving ? 'Menyimpan...' : 'Simpan Assignment'}
          </button>
        </div>
      </form>
      </Modal>

      <section className="rounded-[28px] border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div><h2 className="text-lg font-extrabold text-slate-900">Evaluator Belum Ditugaskan</h2><p className="mt-1 text-sm text-slate-500">Akun dengan role Evaluator yang belum memiliki assignment Open Mic.</p></div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">{unassignedEvaluatorAccounts.length} akun</span>
            <button type="button" onClick={() => { void onReload(); void loadMemberEvaluators(); }} disabled={memberEvaluatorsLoading} className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-blue-300 hover:text-blue-700 disabled:opacity-60" aria-label="Muat ulang daftar evaluator" title="Muat ulang daftar evaluator"><RefreshCw className={`h-4 w-4 ${memberEvaluatorsLoading ? 'animate-spin' : ''}`} /></button>
          </div>
        </div>
        {memberEvaluatorsError && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{memberEvaluatorsError}</p>}
        {!memberEvaluatorsError && memberEvaluatorsLoading ? (
          <div className="mt-4 h-20 animate-pulse rounded-2xl bg-slate-100" />
        ) : !memberEvaluatorsError && (
          <>
            <div className="relative mt-4">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input value={unassignedEvaluatorSearch} onChange={(event) => setUnassignedEvaluatorSearch(event.target.value)} className="input-field !pl-10 sm:max-w-sm" placeholder="Cari nama evaluator..." aria-label="Cari evaluator yang belum ditugaskan" />
            </div>
            <p className="mt-2 text-xs font-semibold text-slate-500">{filteredUnassignedEvaluatorAccounts.length} dari {unassignedEvaluatorAccounts.length} evaluator</p>
            {unassignedEvaluatorAccounts.length === 0 ? (
              <p className="mt-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center text-sm text-slate-500">Semua akun ber-role Evaluator sudah memiliki assignment, atau belum ada akun ber-role Evaluator.</p>
            ) : filteredUnassignedEvaluatorAccounts.length === 0 ? (
              <p className="mt-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center text-sm text-slate-500">Tidak ada evaluator yang cocok dengan pencarian.</p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
                {filteredUnassignedEvaluatorAccounts.map((account) => {
                  const stageName = account.profile?.stage_name ?? 'Profil Komika belum terhubung';
                  const fullName = account.profile?.full_name ?? account.email ?? 'Nama lengkap belum tersedia';
                  return (
                    <div key={account.id} className="flex items-center gap-3 px-3 py-2.5 sm:px-4">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-blue-50 text-sm font-black text-blue-700">{account.profile?.photo ? <img src={account.profile.photo} alt="" className="h-full w-full object-cover" /> : stageName.charAt(0).toUpperCase()}</span>
                      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-extrabold text-slate-900">{stageName}</span><span className="mt-0.5 block truncate text-xs text-slate-500">{fullName}</span></span>
                      <button type="button" onClick={() => startAssignmentForAccount(account)} disabled={!account.active} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-200 text-blue-700 transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40" aria-label={account.active ? `Atur cakupan untuk ${stageName}` : `Akun ${stageName} nonaktif`} title={account.active ? 'Atur cakupan assignment' : 'Akun nonaktif'}><Plus className="h-4 w-4" /></button>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </section>

      <div className="rounded-[28px] border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-lg font-extrabold text-slate-900">Daftar Assignment</h2><p className="mt-1 text-sm text-slate-500">Kelola akses evaluator untuk Open Mic.</p></div><div className="flex items-center gap-2"><span className="rounded-full bg-blue-700 px-3 py-1.5 text-xs font-bold text-white">{assignments.length} assignment</span><button type="button" onClick={() => void onReload()} className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-blue-300 hover:text-blue-700" aria-label="Muat ulang daftar assignment" title="Muat ulang daftar assignment"><RefreshCw className="h-4 w-4" /></button></div></div>
        <div className="relative mt-4">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={assignmentSearch} onChange={(e) => setAssignmentSearch(e.target.value)} className="input-field !pl-10 sm:max-w-sm" placeholder="Cari Open Mic atau evaluator..." aria-label="Cari assignment" />
        </div>
        <p className="mt-2 text-xs font-semibold text-slate-500">{visibleAssignments.length} dari {assignments.length} assignment</p>
        {assignments.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">Belum ada assignment evaluator. Gunakan tombol tambah untuk membuat assignment.</div>
        ) : visibleAssignments.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">Assignment tidak ditemukan.</div>
        ) : <>
        <div className="mt-4 space-y-3 md:hidden">
          {visibleAssignments.map((assignment) => {
            const mic = openMics.find((row) => row.id === assignment.open_mic_id);
            const evaluator = getEvaluatorDisplay(assignment.evaluator_user_id);
            const isExpanded = expandedAssignmentIds.has(assignment.id);
            return (
              <div key={assignment.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <button type="button" aria-expanded={isExpanded} onClick={() => setExpandedAssignmentIds((current) => { const next = new Set(current); if (next.has(assignment.id)) next.delete(assignment.id); else next.add(assignment.id); return next; })} className="flex w-full items-center justify-between gap-3 p-4 text-left transition hover:bg-slate-50">
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-blue-700 text-sm font-black text-white">{evaluator.photo ? <img src={evaluator.photo} alt="" className="h-full w-full object-cover" /> : evaluator.name.charAt(0).toUpperCase()}</span>
                  <span className="min-w-0"><span className="block truncate text-sm font-extrabold text-slate-950">{evaluator.name}</span><span className="mt-0.5 block truncate text-xs text-slate-500">{evaluator.fullName}{evaluator.fullName ? ' · ' : ''}{mic?.title ?? (assignment.open_mic_id === null ? 'Semua Open Mic' : 'Open Mic Tidak Ditemukan')}</span></span>
                </span>
                <span className="flex shrink-0 items-center gap-2"><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${assignment.status === 'active' ? 'bg-emerald-700 text-white' : 'bg-slate-700 text-white'}`}>{assignment.status === 'active' ? 'Aktif' : 'Nonaktif'}</span><ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`} /></span>
              </button>
                {isExpanded && <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 bg-white px-4 py-3"><span className="text-xs font-bold text-slate-600">{assignment.open_mic_id === null ? 'Semua Open Mic' : 'Open Mic tertentu'}</span><div className="ml-auto flex items-center gap-2"><button type="button" onClick={() => void handleToggle(assignment)} className={`flex h-9 w-9 items-center justify-center rounded-lg border transition ${assignment.status === 'active' ? 'border-amber-200 text-amber-700 hover:bg-amber-50' : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'}`} title={assignment.status === 'active' ? 'Nonaktifkan assignment' : 'Aktifkan assignment'} aria-label={assignment.status === 'active' ? 'Nonaktifkan assignment' : 'Aktifkan assignment'}><Power className="h-4 w-4" /></button><button type="button" onClick={() => setDeleteAssignment(assignment)} className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 text-red-600 transition hover:bg-red-50" title="Hapus assignment" aria-label="Hapus assignment"><Trash2 className="h-4 w-4" /></button></div></div>}
              </div>
            );
          })}
        </div>
        <div className="mt-4 hidden overflow-x-auto rounded-2xl border border-slate-200 md:block">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Open Mic</th><th className="px-4 py-3">Evaluator</th><th className="px-4 py-3">Cakupan</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Aksi</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{visibleAssignments.map((assignment) => {
              const mic = openMics.find((row) => row.id === assignment.open_mic_id);
              const evaluator = getEvaluatorDisplay(assignment.evaluator_user_id);
              return <tr key={assignment.id} className="bg-white">
                <td className="px-4 py-3 font-semibold text-slate-900">{mic?.title ?? (assignment.open_mic_id === null ? 'Semua Open Mic' : 'Open Mic Tidak Ditemukan')}</td>
                <td className="px-4 py-3"><p className="font-semibold text-slate-800">{evaluator.name}</p><p className="mt-0.5 text-xs text-slate-500">{evaluator.fullName}</p></td>
                <td className="px-4 py-3 text-slate-600">{assignment.open_mic_id === null ? 'Semua Open Mic' : 'Open Mic tertentu'}</td>
                <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${assignment.status === 'active' ? 'bg-emerald-700 text-white' : 'bg-slate-700 text-white'}`}>{assignment.status === 'active' ? 'Aktif' : 'Nonaktif'}</span></td>
                <td className="px-4 py-3"><div className="flex justify-end gap-2"><button type="button" onClick={() => void handleToggle(assignment)} className={`flex h-9 w-9 items-center justify-center rounded-lg border transition ${assignment.status === 'active' ? 'border-amber-200 text-amber-700 hover:bg-amber-50' : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'}`} title={assignment.status === 'active' ? 'Nonaktifkan assignment' : 'Aktifkan assignment'} aria-label={assignment.status === 'active' ? 'Nonaktifkan assignment' : 'Aktifkan assignment'}><Power className="h-4 w-4" /></button><button type="button" onClick={() => setDeleteAssignment(assignment)} className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 text-red-600 transition hover:bg-red-50" title="Hapus assignment" aria-label="Hapus assignment"><Trash2 className="h-4 w-4" /></button></div></td>
              </tr>;
            })}</tbody>
          </table>
        </div>
        </>}
      </div>

      <Modal open={Boolean(deleteAssignment)} onClose={() => setDeleteAssignment(null)} title="Hapus Assignment" size="sm" mobilePresentation="bottom-sheet">
        <div className="space-y-4">
          <p className="text-sm leading-6 text-slate-600">Hapus assignment untuk <span className="font-bold text-slate-900">{deleteAssignment?.open_mic_id === null ? 'Semua Open Mic' : openMics.find((mic) => mic.id === deleteAssignment?.open_mic_id)?.title ?? 'Open Mic ini'}</span>?</p>
          <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-medium leading-5 text-slate-600">Evaluator tidak lagi dapat membuka evaluasi dari assignment ini.</p>
          <div className="flex gap-3">
            <button type="button" onClick={() => setDeleteAssignment(null)} className="btn-secondary flex-1">Batal</button>
            <button type="button" onClick={() => deleteAssignment && void handleDelete(deleteAssignment.id)} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white shadow-[0_8px_18px_rgba(220,38,38,0.2)] transition hover:bg-red-700"><Trash2 className="h-4 w-4" /> Hapus</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function AccountManagementLanding({ onNavigate }: { onNavigate: (section: Section) => void }) {
  const accounts = [
    { section: 'member-accounts' as const, label: 'Akun Member', description: 'Kelola akun dan profil Member.', icon: UserPlus },
    { section: 'admin-accounts' as const, label: 'Akun Admin', description: 'Kelola akun admin dan role operasional.', icon: ShieldPlus },
  ];

  return (
    <div className="space-y-5">
      <WorkspacePageHeader title="Manajemen Akun" subtitle="Pilih jenis akun yang ingin dikelola." eyebrow="Admin Penuh" />
      <div className="grid gap-3 sm:grid-cols-2">
        {accounts.map((item) => {
          const Icon = item.icon;
          return (
            <button key={item.section} type="button" onClick={() => onNavigate(item.section)} className="flex min-h-24 items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-blue-200 hover:shadow-md">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><Icon className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-extrabold text-slate-900">{item.label}</span>
                <span className="mt-1 block text-xs leading-5 text-slate-500">{item.description}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

function DashboardSwitcherPage({ activeDashboard, onSelect }: { activeDashboard: DashboardMode; onSelect: (mode: DashboardMode) => void }) {
  return (
    <div className="space-y-3 sm:space-y-5">
      <WorkspacePageHeader
        eyebrow="Admin Penuh"
        title="Ganti Dashboard"
        subtitle="Pilih tampilan dashboard. Role akun dan hak akses Admin Penuh tidak berubah."
      />
      <div className="grid gap-2 sm:grid-cols-2 sm:gap-3 2xl:grid-cols-3">
        {ADMIN_DASHBOARDS.map((dashboard) => {
          const Icon = dashboard.icon;
          const isActive = dashboard.id === activeDashboard;
          return (
            <button
              key={dashboard.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => onSelect(dashboard.id)}
              className={`relative flex min-h-[4.75rem] items-center gap-3 rounded-xl border p-3 text-left shadow-sm transition hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 sm:min-h-40 sm:flex-col sm:items-stretch sm:rounded-2xl sm:p-5 ${isActive ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-200' : 'border-slate-200 bg-white hover:border-blue-200'}`}
            >
              <span className="flex shrink-0 items-center gap-2 sm:w-full sm:justify-between">
                <span className={`flex h-10 w-10 items-center justify-center rounded-lg sm:h-11 sm:w-11 sm:rounded-xl ${isActive ? 'bg-blue-700 text-white' : 'bg-blue-50 text-blue-700'}`}>
                  <Icon className="h-5 w-5" />
                </span>
                {isActive && <span className="absolute right-3 top-3 rounded-full bg-blue-700 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-white sm:static sm:px-2.5 sm:py-1 sm:text-[10px]">Aktif</span>}
              </span>
              <span className="min-w-0 flex-1 sm:flex-none">
                <span className="block text-sm font-extrabold text-slate-900 sm:mt-4 sm:text-base">{dashboard.label}</span>
                <span className="mt-0.5 block truncate text-xs font-medium leading-4 text-slate-600 sm:mt-1 sm:whitespace-normal sm:text-sm sm:leading-5">{dashboard.description}</span>
              </span>
              <span className={`hidden text-xs font-extrabold sm:mt-4 sm:block ${isActive ? 'text-blue-700' : 'text-slate-500'}`}>
                {isActive ? 'Dashboard sedang aktif' : 'Buka dashboard'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function MorePage({ onNavigate, onSignOut, ticketOrderUnreadCount, applicationUnreadCount, isAdmin, isOpenMicAdmin, isEventAdmin, isTicketAdmin, isQrScanner, canSwitchDashboard }: { onNavigate: (s: Section) => void; onSignOut: () => Promise<void>; ticketOrderUnreadCount: number; applicationUnreadCount: number; isAdmin: boolean; isOpenMicAdmin: boolean; isEventAdmin: boolean; isTicketAdmin: boolean; isQrScanner: boolean; canSwitchDashboard: boolean }) {
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await onSignOut();
      setConfirmLogout(false);
    } finally {
      setLoggingOut(false);
    }
  }

  const items: { label: string; icon: typeof BarChart3; onClick: () => void; section?: Section; badge?: number; mobileOnly?: boolean; description?: string }[] = [
    ...(canSwitchDashboard ? [{ label: 'Ganti Dashboard', icon: LayoutDashboard, onClick: () => onNavigate('dashboard-switcher'), section: 'dashboard-switcher' as Section, description: 'Beralih ke dashboard admin lainnya.' }] : []),
    ...((isAdmin || isOpenMicAdmin) ? [{ label: 'Jadwal Cilegon Comedy Sharing (CCS)', icon: CalendarDays, onClick: () => onNavigate('ccs-schedule'), section: 'ccs-schedule' as Section }] : []),
    ...(isAdmin ? [{ label: 'Riwayat Member', icon: History, onClick: () => onNavigate('open-mic-history'), section: 'open-mic-history' as Section }] : []),
    ...(isAdmin ? [{ label: 'Annual Recap', icon: BarChart3, onClick: () => onNavigate('annual-recap'), section: 'annual-recap' as Section, mobileOnly: true }] : []),
    ...(isEventAdmin ? [{ label: 'Maintenance Penonton', icon: Send, onClick: () => onNavigate('maintenance'), section: 'maintenance' as Section }] : []),
    ...(isEventAdmin ? [{ label: 'Akun Admin Tiket / QR', icon: ShieldPlus, onClick: () => onNavigate('admin-accounts'), section: 'admin-accounts' as Section }] : []),
    ...(isEventAdmin ? [{ label: 'Arsip Proposal Event', icon: FileText, onClick: () => onNavigate('proposals'), section: 'proposals' as Section }] : []),
    ...(isTicketAdmin ? [{ label: 'Informasi Pembayaran', icon: TicketIcon, onClick: () => onNavigate('payment-info'), section: 'payment-info' as Section }] : []),
    ...(isTicketAdmin ? [{ label: 'Kelola Voucher & Biaya Lainnya', icon: TicketIcon, onClick: () => onNavigate('ticket-fees'), section: 'ticket-fees' as Section }] : []),
    ...(isTicketAdmin ? [{ label: 'Laporan Tiket', icon: Printer, onClick: () => onNavigate('ticket-report'), section: 'ticket-report' as Section }] : []),
    ...(isQrScanner ? [{ label: 'Laporan Check-in', icon: Printer, onClick: () => onNavigate('check-in-report'), section: 'check-in-report' as Section }] : []),
    ...(isQrScanner ? [{ label: 'Riwayat Scan', icon: TicketIcon, onClick: () => onNavigate('tickets'), section: 'tickets' as Section }] : []),
    { label: 'Gabung Komunitas', icon: UserPlus, onClick: () => onNavigate('applications'), section: 'applications', badge: applicationUnreadCount },
    ...(!isEventAdmin && !isTicketAdmin ? [{ label: 'Data Penonton', icon: TicketIcon, onClick: () => onNavigate('ticket-orders'), section: 'ticket-orders' as Section, badge: ticketOrderUnreadCount }] : []),
    { label: 'Akun Member', icon: UserPlus, onClick: () => onNavigate('member-accounts'), section: 'member-accounts' },
    ...(isAdmin ? [{ label: 'Akun Admin', icon: ShieldPlus, onClick: () => onNavigate('admin-accounts'), section: 'admin-accounts' as Section }] : []),
    { label: 'Pengaturan Profil', icon: Settings, onClick: () => onNavigate('profile-settings'), section: 'profile-settings' as Section },
    { label: 'Evaluator', icon: Users, onClick: () => onNavigate('evaluator'), section: 'evaluator' },
    ...(isAdmin ? [{ label: 'Pengaturan Gate', icon: DoorOpen, onClick: () => onNavigate('ticket-gates'), section: 'ticket-gates' as Section }] : []),
    { label: 'Settings', icon: Settings, onClick: () => onNavigate('settings'), section: 'settings' },
  ];
  const superadminGroups: { label: string; items: { label: string; icon: typeof BarChart3; section: Section; badge?: number; description?: string }[] }[] = [
    ...(canSwitchDashboard ? [{
      label: 'Dashboard',
      items: [
        { label: 'Ganti Dashboard', icon: LayoutDashboard, section: 'dashboard-switcher' as Section, description: 'Beralih ke dashboard admin lainnya.' },
      ],
    }] : []),
    {
      label: 'Operasional Panggung',
      items: [
        { label: 'Time Queue', icon: Clock3, section: 'time-queue' },
        { label: 'Kelola Open Mic', icon: Mic, section: 'open-mic' },
        { label: 'Pendaftar Open Mic', icon: UserPlus, section: 'open-mic-list' },
        { label: 'Performer Open Mic', icon: UserCheck, section: 'open-mic-performers' },
        { label: 'Riwayat Member', icon: History, section: 'open-mic-history' },
        { label: 'Akun Member', icon: UserPlus, section: 'member-accounts' },
        { label: 'Evaluator', icon: Users, section: 'evaluator' },
      ],
    },
    {
      label: 'Event & Ticket',
      items: [
        { label: 'Kelola Event', icon: CalendarDays, section: 'events' },
        { label: 'Partner', icon: Handshake, section: 'partners' },
        { label: 'Data Penonton & Order Tiket', icon: TicketIcon, section: 'ticket-orders' },
        { label: 'Riwayat Tiket', icon: TicketIcon, section: 'tickets' },
        { label: 'Informasi Pembayaran', icon: TicketIcon, section: 'payment-info' },
        { label: 'Laporan Penjualan Tiket', icon: Printer, section: 'ticket-report' },
        { label: 'Biaya & Voucher Tiket', icon: BadgePercent, section: 'ticket-fees' },
        { label: 'Pengaturan Gate', icon: DoorOpen, section: 'ticket-gates' },
      ],
    },
    {
      label: 'QR Scanner',
      items: [
        { label: 'Pindai Tiket', icon: Camera, section: 'scan' },
        { label: 'Laporan Check-in', icon: Printer, section: 'check-in-report' },
        { label: 'Maintenance Tiket', icon: Settings, section: 'maintenance' },
      ],
    },
    {
      label: 'Komunitas',
      items: [
        { label: 'Ranking Komika Terajin Open Mic', icon: Trophy, section: 'home-ranking' },
        { label: 'Jadwal Cilegon Comedy Sharing', icon: CalendarDays, section: 'ccs-schedule' },
        { label: 'Gabung Komunitas', icon: UserPlus, section: 'applications', badge: applicationUnreadCount },
      ],
    },
    {
      label: 'Konten & Arsip',
      items: [
        { label: 'Annual Recap', icon: BarChart3, section: 'annual-recap' },
        { label: 'Arsip Proposal Event', icon: FileText, section: 'proposals' },
        { label: 'Akun Admin', icon: ShieldPlus, section: 'admin-accounts' },
      ],
    },
    {
      label: 'Pengaturan',
      items: [
        { label: 'Pengaturan Profil', icon: Settings, section: 'profile-settings' },
        { label: 'Merch', icon: Store, section: 'merch' },
        { label: 'Settings', icon: Settings, section: 'settings' },
      ],
    },
  ];
  const adminMobileMenuSections = new Set<Section>([
    'dashboard-switcher',
    'ccs-schedule',
    'applications',
    'home-ranking',
    'annual-recap',
    'merch',
    'profile-settings',
    'settings',
  ]);
  const adminMobileGroups = superadminGroups
    .map((group) => ({ ...group, items: group.items.filter((item) => adminMobileMenuSections.has(item.section)) }))
    .filter((group) => group.items.length > 0);
  const visibleRoleItems = items.filter((item) => !item.section || (item.section === 'dashboard-switcher' ? canSwitchDashboard : canAccessSection(item.section, isAdmin, isOpenMicAdmin, isEventAdmin, isTicketAdmin, isQrScanner)));
  const roleMenuCategories: { label: string; sections: Section[] }[] = [
    { label: 'Dashboard', sections: ['dashboard-switcher'] },
    { label: 'Operasional Open Mic', sections: ['ccs-schedule', 'open-mic-history', 'evaluator'] },
    { label: 'Event & Penonton', sections: ['maintenance', 'proposals', 'ticket-orders'] },
    { label: 'Tiket & Laporan', sections: ['payment-info', 'ticket-fees', 'ticket-report', 'check-in-report', 'tickets', 'ticket-gates'] },
    { label: 'Komunitas', sections: ['applications'] },
    { label: 'Manajemen Akun', sections: ['member-accounts', 'admin-accounts'] },
    { label: 'Pengaturan', sections: ['profile-settings', 'settings'] },
  ];
  const roleMenuGroups = roleMenuCategories
    .map((group) => ({
      label: group.label,
      items: visibleRoleItems.flatMap((item) => item.section && group.sections.includes(item.section)
        ? [{ label: item.label, icon: item.icon, section: item.section, badge: item.badge, description: item.description }]
        : []),
    }))
    .filter((group) => group.items.length > 0);
  const visibleMenuGroups = isAdmin ? adminMobileGroups : roleMenuGroups;
  return (
    <div className="space-y-3 sm:space-y-5">
      <WorkspacePageHeader title={isTicketAdmin || isOpenMicAdmin || isAdmin || isEventAdmin ? 'Lainnya' : 'More'} subtitle="Menu lainnya." eyebrow={isAdmin ? 'Admin Penuh' : isTicketAdmin ? 'Admin Tiket' : isQrScanner ? 'Admin QR Scanner' : isOpenMicAdmin ? 'Open Mic Workspace' : isEventAdmin ? 'Event Workspace' : 'Workspace'} />
      <div className="overflow-hidden rounded-2xl bg-white shadow-soft ring-1 ring-slate-200/70">
        <div className="space-y-4 p-3 sm:p-4">
          {visibleMenuGroups.map((group) => (
            <section key={group.label} aria-label={group.label}>
              <h2 className="px-2 text-xs font-extrabold uppercase tracking-wide text-slate-500">{group.label}</h2>
              <div className="mt-2 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-100">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button key={item.section} onClick={() => onNavigate(item.section)} className="flex min-h-12 w-full items-center gap-2.5 px-3 py-2.5 text-left transition hover:bg-slate-50 sm:min-h-14 sm:gap-3 sm:px-4 sm:py-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 sm:h-9 sm:w-9"><Icon className="h-5 w-5" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-slate-800">{item.label}</span>
                        {item.description && <span className="mt-0.5 block text-xs font-medium text-slate-500">{item.description}</span>}
                      </span>
                      {item.badge ? <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-[10px] font-extrabold text-white">{item.badge > 99 ? '99+' : item.badge}</span> : null}
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
        <div className="border-t border-slate-100">
          <button onClick={() => setConfirmLogout(true)} className="flex w-full items-center gap-2.5 px-4 py-3 text-left transition hover:bg-red-50 sm:gap-3 sm:px-5 sm:py-4">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600 sm:h-9 sm:w-9"><LogOut className="h-5 w-5" /></span>
            <span className="flex-1 text-sm font-semibold text-red-600">Keluar</span>
            <ChevronRight className="h-4 w-4 text-red-300" />
          </button>
        </div>
      </div>
      <Modal
        open={confirmLogout}
        onClose={() => setConfirmLogout(false)}
        title="KONFIRMASI KELUAR"
        titleEyebrow="Akun admin"
        ariaLabel="Konfirmasi keluar akun admin"
        size="sm"
        panelClassName="!max-w-[26rem] !rounded-[1.75rem] !border-blue-700 !shadow-[0_28px_80px_rgba(15,23,42,0.28)]"
      >
        <div className="space-y-5 pb-1 pt-1">
          <div className="flex items-center gap-3.5 rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5 sm:p-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600 ring-1 ring-red-100">
              <LogOut className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-slate-900">Yakin ingin keluar?</h3>
              <p className="mt-1 text-xs leading-5 text-slate-600 sm:text-sm">Sesi admin di perangkat ini akan diakhiri. Kamu bisa masuk kembali kapan saja.</p>
            </div>
          </div>
          <div className="flex gap-2.5">
            <button type="button" onClick={() => setConfirmLogout(false)} disabled={loggingOut} className="btn-secondary min-h-11 flex-1 !rounded-xl !font-bold !text-sm">Batal</button>
            <button type="button" onClick={() => void handleLogout()} disabled={loggingOut} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 px-3 py-2.5 text-sm font-extrabold text-white shadow-[0_6px_16px_rgba(220,38,38,0.22)] transition hover:bg-red-700 disabled:cursor-wait disabled:opacity-70">
              <LogOut className="h-4 w-4" /> {loggingOut ? 'Sedang keluar...' : 'Keluar akun'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function EventDocumentationPhotosModal({ event, onClose, onNotice, onSaved }: { event: EventItem | null; onClose: () => void; onNotice: AdminNoticeHandler; onSaved: () => Promise<void> }) {
  const [photos, setPhotos] = useState<string[]>(event?.documentation_photos ?? []);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    setPhotos(event?.documentation_photos ?? []);
    setErrorMessage('');
  }, [event]);

  async function savePhotos() {
    if (!event) return;
    setErrorMessage('');
    setSaving(true);
    try {
      const { error } = await supabase.from('events').update({
        documentation_photos: photos,
        updated_at: new Date().toISOString(),
      }).eq('id', event.id);
      if (error) throw error;
      onNotice('Foto dokumentasi berhasil disimpan.', 'success');
      await onSaved();
    } catch (saveError) {
      const detail = getErrorMessage(saveError);
      console.error('Foto dokumentasi event gagal disimpan.', saveError);
      const message = `Foto dokumentasi gagal disimpan: ${detail}`;
      setErrorMessage(message);
      onNotice(message, 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={Boolean(event)} onClose={onClose} title="Foto Dokumentasi" size="md">
      {event && <div className="space-y-4">
        <p className="text-sm font-semibold text-slate-700">{event.title}</p>
        <MultiImageUpload label="Foto Dokumentasi" folder="events" value={photos} onChange={setPhotos} maxFiles={15} onUploadingChange={setUploading} />
        {errorMessage && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{errorMessage}</p>}
        <div className="flex gap-3 border-t border-slate-100 pt-3">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">Batal</button>
          <button type="button" onClick={() => void savePhotos()} disabled={saving || uploading} className="btn-primary flex-1">{uploading ? 'Mengupload...' : saving ? 'Menyimpan...' : 'Simpan Foto'}</button>
        </div>
      </div>}
    </Modal>
  );
}

const DEFAULT_EVENT_RULES = `1. Ketentuan Umum
Seluruh peserta dan penonton wajib mematuhi peraturan acara serta arahan penyelenggara selama kegiatan berlangsung.

2. Ketepatan Waktu
Peserta wajib hadir sesuai jadwal yang ditentukan. Keterlambatan dapat memengaruhi keikutsertaan atau urutan tampil berdasarkan keputusan penyelenggara.

3. Ketentuan Penampilan
Komika wajib mengikuti durasi tampil, urutan penampilan, dan ketentuan teknis yang telah ditetapkan oleh penyelenggara.

4. Etika dan Kenyamanan
Seluruh pihak wajib saling menghormati. Kekerasan, pelecehan, intimidasi, diskriminasi, atau perilaku yang mengganggu keselamatan dan kenyamanan tidak diperbolehkan.

5. Ketertiban Acara
Penonton diharapkan menjaga ketertiban selama pertunjukan dan menghindari aktivitas yang mengganggu penampilan komika maupun kenyamanan penonton lainnya.

6. Dokumentasi dan Perekaman
Dokumentasi oleh penyelenggara dan perekaman oleh penonton mengikuti kebijakan yang berlaku pada masing-masing acara.

7. Tiket dan Pendaftaran
Peserta dan penonton wajib mengikuti ketentuan pendaftaran, tiket, dan akses masuk. Ketentuan pembatalan serta pengembalian dana mengikuti kebijakan yang diumumkan untuk acara tersebut.

8. Sanksi dan Keputusan Penyelenggara
Pelanggaran terhadap peraturan dapat dikenai teguran atau tindakan lain yang sesuai dengan tingkat pelanggaran. Penyelenggara berwenang mengambil tindakan yang diperlukan demi kelancaran dan keselamatan acara.`;

const KOMIKA_BIO_MAX_LENGTH = 500;

function AdminFormModal({ kind, editing, komika, venueHistory, eventVenueHistory, saving, onClose, onSaving, onNotice, onPhotoSaved, onSaved }: { kind: 'open-mic' | 'event' | 'komika' | 'partner' | null; editing: OpenMic | EventItem | Komika | Partner | null; komika: Komika[]; venueHistory: OpenMic[]; eventVenueHistory: EventItem[]; saving: boolean; onClose: () => void; onSaving: (v: boolean) => void; onNotice: AdminNoticeHandler; onPhotoSaved: () => Promise<void>; onSaved: () => void }) {
  const [form, setForm] = useState<Record<string, string>>({});
  const [newSpecialty, setNewSpecialty] = useState('');
  const [uploading, setUploading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [previewKomikaPhoto, setPreviewKomikaPhoto] = useState(false);
  const [venueSuggestionsOpen, setVenueSuggestionsOpen] = useState(false);
  const [partnerCategoryOpen, setPartnerCategoryOpen] = useState(false);
  const [partnerPicDropdownOpen, setPartnerPicDropdownOpen] = useState(false);
  const [partnerPicSearch, setPartnerPicSearch] = useState('');
  const stagedPosterUrls = useRef(new Set<string>());
  const closingForm = useRef(false);
  const submitInProgress = useRef(false);
  const originalPoster = (kind === 'event' || kind === 'open-mic') && editing ? String((editing as EventItem | OpenMic).poster ?? '') : '';
  const nextOpenMicTitle = `Open Mic Standupindo Cilegon #${venueHistory.length + 1}`;
  useEffect(() => {
    if (!kind) return;
    closingForm.current = false;
    setErrorMessage('');
    setPreviewKomikaPhoto(false);
    setPartnerCategoryOpen(false);
    setPartnerPicDropdownOpen(false);
    setPartnerPicSearch('');
    setNewSpecialty('');
    stagedPosterUrls.current.clear();
    const row = editing as Record<string, unknown> | null;
    if (row) {
      setForm({ ...Object.fromEntries(Object.entries(row).map(([k, v]) => [k, k === 'instagram_url' ? formatInstagramHandle(String(v ?? '')) : k === 'tiktok_url' ? formatTikTokHandle(String(v ?? '')) : k === 'bio' ? String(v ?? '').slice(0, KOMIKA_BIO_MAX_LENGTH) : Array.isArray(v) ? v.join(', ') : String(v ?? '')])) });
      const documentationPhotos = row.documentation_photos;
      if (Array.isArray(documentationPhotos)) {
        setForm((current) => ({ ...current, documentation_photos: documentationPhotos.join('\n') }));
      }
    } else if (kind === 'komika') {
      const today = new Date();
      const joinedAt = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;
      setForm({ full_name: '', whatsapp: '', stage_name: '', photo: '', photo_card: '', bio: '', instagram_url: '', tiktok_url: '', youtube_url: '', specialties: 'Komika', joined_at: joinedAt, status: 'active', published: 'true' });
    } else if (kind === 'open-mic') {
      const nextFriday = new Date();
      nextFriday.setDate(nextFriday.getDate() + ((5 - nextFriday.getDay() + 7) % 7 || 7));
      const defaultDate = `${nextFriday.getFullYear()}-${String(nextFriday.getMonth() + 1).padStart(2, '0')}-${String(nextFriday.getDate()).padStart(2, '0')}`;
      setForm({ title: nextOpenMicTitle, poster: '', date: defaultDate, time: '19.30', venue: '', location: 'Kota Cilegon', maps_url: '', description: 'Open Mic Standupindo Cilegon adalah ruang terbuka bagi siapa saja yang ingin mencoba, belajar, dan mengembangkan kemampuan di dunia stand up comedy.\n\nDi sini, para komika dapat menguji materi baru, mengasah kemampuan menulis dan membawakan jokes, sekaligus mendapatkan pengalaman tampil langsung di depan penonton.\n\nBukan cuma untuk komika, Open Mic juga menjadi ruang bagi masyarakat Cilegon untuk menikmati hiburan, mengenal dunia stand up comedy, dan menjadi bagian dari perkembangan komunitas komedi di Kota Cilegon.', capacity: '20', status: 'upcoming', registration_status: 'open', published: 'true' });
    } else if (kind === 'partner') {
      setForm({ name: '', logo_url: '', website_url: '', contact_name: '', contact_phone: '', internal_pic_komika_id: '', internal_pic_name: '', notes: '', category: 'sponsor', is_published: 'false', is_active: 'true', show_on_home: 'false', show_on_partnership_page: 'false', sort_order: '0' });
    } else {
      setForm({ title: '', poster: '', date: '', time: '19.00', venue: '', location: 'Cilegon', maps_url: '', description: '', documentation_photos: '', status: 'upcoming', registration_status: 'closed', published: 'true', ticket_sales_mode: 'free', event_rules: DEFAULT_EVENT_RULES });
    }
  }, [kind, editing, nextOpenMicTitle]);

  if (!kind) return null;
  const isEdit = Boolean(editing);
  const set = (key: string, value: string) => setForm((f) => ({ ...f, [key]: key === 'bio' ? value.slice(0, KOMIKA_BIO_MAX_LENGTH) : value }));
  const formSpecialties = (form.specialties ?? '').split(',').map((specialty) => specialty.trim()).filter(Boolean);
  function addSpecialty() {
    const specialty = newSpecialty.trim();
    if (!specialty || formSpecialties.some((item) => item.toLowerCase() === specialty.toLowerCase())) return;
    set('specialties', [...formSpecialties, specialty].join(', '));
    setNewSpecialty('');
  }
  function updateSpecialty(index: number, value: string) {
    set('specialties', formSpecialties.map((specialty, specialtyIndex) => specialtyIndex === index ? value : specialty).join(', '));
  }
  function removeSpecialty(index: number) {
    set('specialties', formSpecialties.filter((_, specialtyIndex) => specialtyIndex !== index).join(', '));
  }
  async function cleanupStagedPosters(keepUrl?: string): Promise<string[]> {
    const failures: string[] = [];
    const folder = kind === 'event' ? 'events' : 'open-mic';
    for (const posterUrl of stagedPosterUrls.current) {
      if (posterUrl === keepUrl) {
        stagedPosterUrls.current.delete(posterUrl);
        continue;
      }
      if (!getMediaStoragePath(posterUrl, folder)) {
        console.error('URL poster sementara tidak mengarah ke file pada bucket media.', { folder, posterUrl });
        failures.push('URL poster sementara tidak dapat dibersihkan.');
        continue;
      }
      const failure = await removePosterFromStorage(posterUrl, folder);
      if (failure) failures.push(failure);
      else stagedPosterUrls.current.delete(posterUrl);
    }
    return failures;
  }
  async function closeForm() {
    if (saving || uploading || submitInProgress.current || closingForm.current) return;
    closingForm.current = true;
    const cleanupFailures = kind === 'event' || kind === 'open-mic' ? await cleanupStagedPosters() : [];
    if (cleanupFailures.length > 0) {
      onNotice('Form ditutup, tetapi file poster sementara gagal dibersihkan. Periksa log admin untuk detailnya.', 'warning');
    }
    onClose();
  }
  async function saveKomikaPhoto(photoUrl: string | null, cardPhotoUrl: string | null) {
    if (kind !== 'komika') return;
    if (editing?.id) {
      const { error } = await supabase.from('komika').update({ photo: photoUrl, photo_card: cardPhotoUrl, updated_at: new Date().toISOString() }).eq('id', editing.id);
      if (error) throw error;
      await onPhotoSaved();
      onNotice(photoUrl ? 'Foto Komika berhasil diperbarui.' : 'Foto Komika berhasil dihapus.', 'success');
    }
    setForm((current) => ({ ...current, photo: photoUrl ?? '', photo_card: cardPhotoUrl ?? '' }));
  }
  const venueQuery = (form.venue ?? '').trim().toLocaleLowerCase();
  const venueHistoryEntries = kind === 'open-mic' || kind === 'event'
    ? Array.from((kind === 'open-mic' ? venueHistory : eventVenueHistory).reduce((entries, row) => {
      const venue = row.venue.trim();
      if (!venue) return entries;
      const location = row.location.trim();
      const mapsUrl = row.maps_url?.trim() ?? '';
      const key = venue.toLocaleLowerCase();
      const existing = entries.get(key);
      if (!existing || row.date > existing.date) entries.set(key, { venue, location, mapsUrl, date: row.date });
      return entries;
    }, new Map<string, { venue: string; location: string; mapsUrl: string; date: string }>()).values())
      .sort((first, second) => second.date.localeCompare(first.date))
    : [];
  const matchingVenueSuggestions = venueQuery
    ? venueHistoryEntries.filter((entry) => entry.venue.toLocaleLowerCase().includes(venueQuery)).slice(0, 6)
    : [];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saving || uploading || submitInProgress.current) return;
    submitInProgress.current = true;
    setErrorMessage('');
    onSaving(true);
    const base = { ...form };
    let posterActivationUncertain = false;
    let posterCleanupWarning = false;
    let eventRecordSaved = false;
    try {
      if (kind === 'komika') {
        const payload = { ...base, photo: base.photo?.trim() || null, photo_card: base.photo_card?.trim() || null, instagram_url: instagramProfileUrl(base.instagram_url), tiktok_url: tiktokProfileUrl(base.tiktok_url), slug: isEdit ? base.slug : slugify(base.stage_name), specialties: (base.specialties || '').split(',').map((s) => s.trim()).filter(Boolean), featured_order: base.featured_order ? Number(base.featured_order) : null, published: base.published !== 'false' };
        const result = editing ? await supabase.from('komika').update(payload).eq('id', editing.id) : await supabase.from('komika').insert(payload);
        if (result.error) throw result.error;
      } else if (kind === 'partner') {
        const payload = {
          ...base,
          logo_url: base.logo_url?.trim() || null,
          website_url: base.website_url?.trim() || null,
          contact_name: base.contact_name?.trim() || null,
          contact_phone: base.contact_phone?.trim() || null,
          internal_pic_komika_id: base.internal_pic_komika_id?.trim() || null,
          internal_pic_name: base.internal_pic_name?.trim() || null,
          notes: base.notes?.trim() || null,
          category: base.category || 'sponsor',
          is_published: base.is_published !== 'false',
          is_active: base.is_active !== 'false',
          show_on_home: base.show_on_home === 'true',
          show_on_partnership_page: base.show_on_partnership_page === 'true',
          sort_order: Number(base.sort_order) || 0,
        };
        const result = editing ? await supabase.from('partners').update(payload).eq('id', editing.id) : await supabase.from('partners').insert(payload);
        if (result.error) throw result.error;
      } else if (kind === 'open-mic') {
        const nextPoster = base.poster ?? '';
        const posterChanged = !isEdit || nextPoster !== originalPoster;
        const payload: Record<string, unknown> = { ...base, poster: nextPoster, slug: isEdit ? base.slug : slugify(base.title), capacity: Number(base.capacity), published: base.published !== 'false' };
        if (isEdit && !posterChanged) delete payload.poster;
        const result = editing
          ? await supabase.from('open_mics').update(payload).eq('id', editing.id).select('id, poster').maybeSingle()
          : await supabase.from('open_mics').insert(payload).select('id, poster').maybeSingle();
        let savedOpenMic = result.data;
        let saveFailure: unknown = result.error;
        if (!result.error && !savedOpenMic) saveFailure = new Error('Open Mic tidak ditemukan atau tidak dapat disimpan.');
        if (saveFailure || !savedOpenMic) {
          const verification = editing
            ? await supabase.from('open_mics').select('id, poster').eq('id', editing.id).maybeSingle()
            : await supabase.from('open_mics').select('id, poster').eq('slug', payload.slug).maybeSingle();
          if (verification.error) {
            posterActivationUncertain = posterChanged;
            throw new Error(`Penyimpanan Open Mic belum dapat diverifikasi. ${getErrorMessage(saveFailure ?? verification.error)}`);
          }
          const verifiedOpenMic = verification.data;
          const canConfirmCommittedWrite = posterChanged && (isEdit || Boolean(nextPoster && stagedPosterUrls.current.has(nextPoster)));
          if (!verifiedOpenMic || !canConfirmCommittedWrite || String(verifiedOpenMic.poster ?? '') !== nextPoster) {
            throw saveFailure ?? new Error('Poster Open Mic baru belum aktif.');
          }
          savedOpenMic = verifiedOpenMic;
        }
        if (posterChanged && String(savedOpenMic.poster ?? '') !== nextPoster) {
          throw new Error('Poster baru belum aktif pada Open Mic. Poster lama tetap dipertahankan.');
        }
        eventRecordSaved = true;
        const cleanupFailures = await cleanupStagedPosters(posterChanged && nextPoster ? nextPoster : undefined);
        if (cleanupFailures.length > 0) posterCleanupWarning = true;
        if (editing && posterChanged && originalPoster) {
          const oldPosterCleanupFailure = await removePosterIfUnused(originalPoster, 'open-mic', editing.id);
          if (oldPosterCleanupFailure) posterCleanupWarning = true;
        }
      } else {
        const eventFields = { ...base };
        delete eventFields.documentation_photos;
        delete eventFields.whatsapp_number;
        delete eventFields.whatsapp_message;
        const nextPoster = base.poster ?? '';
        const posterChanged = !isEdit || nextPoster !== originalPoster;
        if (isEdit && !posterChanged) delete eventFields.poster;
        const payload = {
          ...eventFields,
          slug: isEdit ? base.slug : slugify(base.title),
          published: base.published !== 'false',
          ...(!isEdit ? { whatsapp_number: '', whatsapp_message: null } : {}),
          ticket_sales_mode: base.ticket_sales_mode === 'paid' ? 'paid' : 'free',
          event_rules: base.event_rules?.trim() || null,
        };
        const result = editing
          ? await supabase.from('events').update(payload).eq('id', editing.id).select('id, poster').maybeSingle()
          : await supabase.from('events').insert(payload).select('id, poster').maybeSingle();
        let savedEvent = result.data;
        let saveFailure: unknown = result.error;
        if (!result.error && !savedEvent) saveFailure = new Error('Event tidak ditemukan atau tidak dapat disimpan.');

        if (saveFailure || !savedEvent) {
          const verification = editing
            ? await supabase.from('events').select('id, poster').eq('id', editing.id).maybeSingle()
            : await supabase.from('events').select('id, poster').eq('slug', payload.slug).maybeSingle();
          if (verification.error) {
            posterActivationUncertain = posterChanged;
            throw new Error(`Penyimpanan Event belum dapat diverifikasi. ${getErrorMessage(saveFailure ?? verification.error)}`);
          }
          const verifiedEvent = verification.data;
          const canConfirmCommittedWrite = posterChanged && (isEdit || Boolean(nextPoster && stagedPosterUrls.current.has(nextPoster)));
          if (!verifiedEvent || !canConfirmCommittedWrite || String(verifiedEvent.poster ?? '') !== nextPoster) {
            throw saveFailure ?? new Error('Poster Event baru belum aktif.');
          }
          savedEvent = verifiedEvent;
        }

        if (posterChanged && String(savedEvent.poster ?? '') !== nextPoster) {
          throw new Error('Poster baru belum aktif pada Event. Poster lama tetap dipertahankan.');
        }
        eventRecordSaved = true;

        const cleanupFailures = await cleanupStagedPosters(posterChanged && nextPoster ? nextPoster : undefined);
        if (cleanupFailures.length > 0) posterCleanupWarning = true;

        if (editing && posterChanged && originalPoster) {
          const oldPosterCleanupFailure = await removePosterIfUnused(originalPoster, 'events', editing.id);
          if (oldPosterCleanupFailure) posterCleanupWarning = true;
        }
      }
      onSaving(false);
      await onSaved();
      if (posterCleanupWarning) {
        onNotice('Event berhasil disimpan, tetapi ada file poster lama atau sementara yang gagal dibersihkan. Periksa log admin untuk detailnya.', 'warning');
      }
    } catch (saveError) {
      onSaving(false);
      if (kind === 'event' && eventRecordSaved) {
        console.error('Event berhasil disimpan, tetapi tampilan admin gagal diperbarui.', saveError);
        const message = 'Event berhasil disimpan, tetapi daftar Event gagal diperbarui. Muat ulang halaman untuk memeriksa hasilnya.';
        setErrorMessage(message);
        onNotice(message, 'error');
        return;
      }
      let cleanupWarning = false;
      if ((kind === 'event' || kind === 'open-mic') && !posterActivationUncertain) {
        const cleanupFailures = await cleanupStagedPosters();
        cleanupWarning = cleanupFailures.length > 0;
        if (isEdit) setForm((current) => ({ ...current, poster: originalPoster }));
        else setForm((current) => ({ ...current, poster: '' }));
      }
      const detail = getErrorMessage(saveError);
      console.error(`${isEdit ? 'Perubahan' : 'Event'} gagal disimpan.`, saveError);
      const message = `Event gagal disimpan: ${detail}${posterActivationUncertain ? ' File poster sementara dipertahankan karena status penyimpanan belum dapat dipastikan.' : cleanupWarning ? ' File poster sementara gagal dibersihkan; poster lama tetap dipertahankan.' : ''}`;
      setErrorMessage(message);
      onNotice(message, eventRecordSaved ? 'warning' : 'error');
    } finally {
      submitInProgress.current = false;
    }
  }

  const title = kind === 'komika' ? 'Komika' : kind === 'event' ? 'Event' : kind === 'partner' ? 'Partner' : 'Open Mic';

  const requiredFields = ['title', 'full_name', 'stage_name', 'date', 'time', 'venue', 'name'];

  const fields: [string, string, 'text' | 'textarea' | 'select' | 'date' | 'number'][] = kind === 'komika'
    ? [['full_name', 'Nama Lengkap', 'text'], ['stage_name', 'Nama Panggung', 'text'], ['whatsapp', 'Nomor WhatsApp', 'text'], ['joined_at', 'Bergabung', 'text'], ['bio', 'Tentang', 'textarea'], ['instagram_url', 'Instagram', 'text'], ['tiktok_url', 'TikTok', 'text'], ['youtube_url', 'YouTube URL', 'text'], ['specialties', 'Spesialisasi', 'textarea'], ['featured_order', 'Urutan Tampil', 'number'], ['status', 'Status', 'select']]
    : kind === 'open-mic'
    ? [['title', 'Title', 'text'], ['date', 'Date', 'date'], ['time', 'Time', 'text'], ['venue', 'Venue', 'text'], ['location', 'Location', 'text'], ['maps_url', 'Maps URL', 'text'], ['description', 'Description', 'textarea'], ['capacity', 'Capacity', 'number'], ['status', 'Status', 'select'], ['registration_status', 'Registration', 'select']]
    : kind === 'partner'
    ? [['name', 'Nama Partner', 'text'], ['category', 'Kategori', 'select'], ['website_url', 'Website URL', 'text'], ['contact_name', 'Nama Kontak', 'text'], ['contact_phone', 'Nomor Kontak', 'text'], ['internal_pic_komika_id', 'Penghubung Partner (Komika Member)', 'select'], ['internal_pic_name', 'Nama Penghubung Manual', 'text'], ['notes', 'Catatan', 'textarea'], ['sort_order', 'Urutan tampil', 'number']]
    : [['title', 'Event Title', 'text'], ['date', 'Date', 'date'], ['time', 'Time', 'text'], ['venue', 'Venue', 'text'], ['location', 'Location', 'text'], ['maps_url', 'Maps URL', 'text'], ['description', 'Description', 'textarea'], ['event_rules', 'Peraturan Event', 'textarea'], ['ticket_sales_mode', 'Status Penjualan Tiket', 'select'], ['status', 'Status', 'select'], ['registration_status', 'Pendaftaran Peserta', 'select']];

  const selectOptions: Record<string, [string, string][]> = {
    status: kind === 'komika' ? [['active', 'Active'], ['archived', 'Archived']] : [['upcoming', 'Upcoming'], ['completed', 'Completed'], ['cancelled', 'Cancelled']],
    registration_status: [['open', 'Open'], ['closed', 'Closed']],
    ticket_sales_mode: [['free', 'GRATIS'], ['paid', 'TIKET BERBAYAR']],
    category: [['sponsor', 'Sponsor'], ['support', 'Support'], ['media_partner', 'Media Partner']],
  };
  const partnerPicMembers = komika
    .filter((member) => member.status === 'active')
    .sort((first, second) => (first.stage_name || first.full_name).localeCompare(second.stage_name || second.full_name, 'id', { sensitivity: 'base' }));
  const filteredPartnerPicMembers = partnerPicMembers.filter((member) => `${member.stage_name} ${member.full_name}`.toLocaleLowerCase().includes(partnerPicSearch.trim().toLocaleLowerCase()));
  const selectedPartnerPic = partnerPicMembers.find((member) => member.id === form.internal_pic_komika_id);

  return (
    <Modal open={Boolean(kind)} onClose={() => { void closeForm(); }} title={`${isEdit ? 'Edit' : 'Tambah'} ${title}`} size={kind === 'event' || kind === 'open-mic' ? 'xl' : 'lg'}>
      <form onSubmit={submit} className="space-y-4 overflow-y-auto pr-1 sm:max-h-[75vh] sm:min-h-0">
        <div className="lg:grid lg:grid-cols-[minmax(240px,0.85fr)_minmax(0,1.5fr)] lg:items-start lg:gap-6">
          <div className="lg:sticky lg:top-0">
            {kind === 'komika' && (
              <ImageUpload label="Foto Komika" folder="komika" value={form.photo ?? ''} onChange={(url) => set('photo', url)} aspect="portrait" objectFit="contain" processingProfile="avatar" cropToFrame onUploadingChange={setUploading} onSaveImmediately={saveKomikaPhoto} onPreview={() => setPreviewKomikaPhoto(true)} />
            )}
            {kind === 'open-mic' && (
              <ImageUpload
                label="Poster / Foto Open Mic"
                folder="open-mic"
                value={isEdit && originalPoster && stagedPosterUrls.current.has(form.poster ?? '') ? originalPoster : form.poster ?? ''}
                onChange={(url) => {
                  if (url && url !== originalPoster) stagedPosterUrls.current.add(url);
                  set('poster', url);
                }}
                aspect="landscape"
                processingProfile="poster"
                onUploadingChange={setUploading}
                skipCrop
              />
            )}
            {kind === 'event' && (
              <ImageUpload
                label="Poster Event"
                folder="events"
                value={isEdit && originalPoster && stagedPosterUrls.current.has(form.poster ?? '') ? originalPoster : form.poster ?? ''}
                onChange={(url) => {
                  if (url && url !== originalPoster) stagedPosterUrls.current.add(url);
                  set('poster', url);
                }}
                aspect="landscape"
                processingProfile="poster"
                onUploadingChange={setUploading}
                skipCrop
              />
            )}
            {kind === 'partner' && (
              <ImageUpload label="Logo Partner" folder="partners" value={form.logo_url ?? ''} onChange={(url) => set('logo_url', url)} aspect="square" processingProfile="logo" adjustLogo onUploadingChange={setUploading} />
            )}
          </div>
          <div className="mt-4 space-y-4 lg:mt-0 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0">
            {fields.map(([key, label, type]) => (
              <div key={key} className={type === 'textarea' ? 'lg:col-span-2' : ''}>
                <label className="label-field flex items-center justify-between gap-2" htmlFor={`admin-${key}`}>{label}{kind === 'komika' && key === 'featured_order' && <> <span className="font-medium text-slate-400">(opsional)</span></>}{kind === 'komika' && key === 'bio' && <span className="font-medium text-slate-400">{(form.bio ?? '').length}/{KOMIKA_BIO_MAX_LENGTH}</span>}</label>
                {kind === 'partner' && key === 'category' ? (
                  <div className="relative">
                    <button
                      id={`admin-${key}`}
                      type="button"
                      onClick={() => setPartnerCategoryOpen((open) => !open)}
                      className={`input-field flex items-center justify-between gap-3 text-left ${partnerCategoryOpen ? 'border-blue-500 ring-2 ring-blue-100' : ''}`}
                      aria-haspopup="listbox"
                      aria-expanded={partnerCategoryOpen}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700"><FolderOpen className="h-4 w-4" /></span>
                        <span className="truncate text-sm font-semibold text-slate-800">{selectOptions.category.find(([value]) => value === form[key])?.[1] ?? 'Pilih kategori'}</span>
                      </span>
                      <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${partnerCategoryOpen ? 'rotate-180 text-blue-700' : ''}`} />
                    </button>
                    {partnerCategoryOpen && <div className="absolute inset-x-0 top-full z-30 mt-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-[0_14px_30px_rgba(15,23,42,0.16)]" role="listbox" aria-label="Pilih kategori partner">
                      {(selectOptions.category ?? []).map(([value, label]) => {
                        const selected = form[key] === value;
                        return <button
                          key={value}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onClick={() => { set(key, value); setPartnerCategoryOpen(false); }}
                          className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${selected ? 'bg-blue-50 text-blue-800' : 'text-slate-700 hover:bg-slate-50'}`}
                        >
                          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${selected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'}`}><FolderOpen className="h-4 w-4" /></span>
                          <span className="min-w-0 flex-1"><span className="block text-sm font-bold">{label}</span><span className={`mt-0.5 block text-[11px] ${selected ? 'text-blue-700/75' : 'text-slate-500'}`}>{value === 'media_partner' ? 'Kolaborasi publikasi dan media' : value === 'support' ? 'Dukungan barang atau layanan' : 'Dukungan sponsor dan pendanaan'}</span></span>
                          {selected && <Check className="h-4 w-4 shrink-0 text-blue-700" />}
                        </button>;
                      })}
                    </div>}
                  </div>
                ) : kind === 'partner' && key === 'internal_pic_komika_id' ? (
                  <div
                    className="relative"
                    onBlur={(blurEvent) => {
                      if (!(blurEvent.relatedTarget instanceof Node) || !blurEvent.currentTarget.contains(blurEvent.relatedTarget)) {
                        setPartnerPicDropdownOpen(false);
                      }
                    }}
                  >
                    <button
                      id={`admin-${key}`}
                      type="button"
                      onClick={() => setPartnerPicDropdownOpen((open) => !open)}
                      className={`input-field flex min-h-12 items-center justify-between gap-3 text-left ${partnerPicDropdownOpen ? 'border-blue-500 ring-2 ring-blue-100' : ''}`}
                      aria-haspopup="listbox"
                      aria-expanded={partnerPicDropdownOpen}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        {selectedPartnerPic ? (
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-100 text-xs font-bold text-blue-700">
                            {selectedPartnerPic.photo_card || selectedPartnerPic.photo
                              ? <img src={selectedPartnerPic.photo_card || selectedPartnerPic.photo || ''} alt="" className="h-full w-full object-cover" />
                              : (selectedPartnerPic.stage_name || selectedPartnerPic.full_name).charAt(0).toUpperCase()}
                          </span>
                        ) : <UserRound className="h-4 w-4 shrink-0 text-slate-500" />}
                        <span className="truncate font-semibold">{selectedPartnerPic?.stage_name || selectedPartnerPic?.full_name || 'Isi manual / bukan Komika Member'}</span>
                        {selectedPartnerPic && <span className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">Dipilih</span>}
                      </span>
                      <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${partnerPicDropdownOpen ? 'rotate-180 text-blue-700' : ''}`} />
                    </button>
                    {partnerPicDropdownOpen && <div role="listbox" aria-label="Pilih Penghubung Partner" className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
                      <div className="sticky top-0 bg-white p-1.5">
                        <input
                          type="search"
                          value={partnerPicSearch}
                          onChange={(event) => setPartnerPicSearch(event.target.value)}
                          onClick={(event) => event.stopPropagation()}
                          placeholder="Cari nama Komika..."
                          className="input-field !min-h-10 !py-2 text-sm"
                          aria-label="Cari Komika untuk Penghubung Partner"
                        />
                      </div>
                      <button
                        type="button"
                        role="option"
                        aria-selected={!form.internal_pic_komika_id}
                        onClick={() => {
                          set('internal_pic_komika_id', '');
                          setPartnerPicSearch('');
                          setPartnerPicDropdownOpen(false);
                        }}
                        className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition ${!form.internal_pic_komika_id ? 'bg-blue-50 text-blue-800' : 'hover:bg-slate-50'}`}
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500"><UserRound className="h-4 w-4" /></span>
                        <span className="min-w-0 flex-1 text-sm font-semibold">Isi manual / bukan Komika Member</span>
                        {!form.internal_pic_komika_id && <Check className="h-4 w-4 shrink-0 text-blue-600" />}
                      </button>
                      {filteredPartnerPicMembers.map((member) => {
                        const selected = form.internal_pic_komika_id === member.id;
                        const photo = member.photo_card || member.photo;
                        return (
                          <button
                            key={member.id}
                            type="button"
                            role="option"
                            aria-selected={selected}
                            onClick={() => {
                              setForm((current) => ({ ...current, internal_pic_komika_id: member.id, internal_pic_name: member.stage_name || member.full_name }));
                              setPartnerPicSearch('');
                              setPartnerPicDropdownOpen(false);
                            }}
                            className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition ${selected ? 'bg-blue-50 text-blue-800' : 'hover:bg-blue-50'}`}
                          >
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-100 text-xs font-bold text-blue-700">
                              {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : (member.stage_name || member.full_name).charAt(0).toUpperCase()}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold text-slate-800">{member.stage_name || member.full_name}</span>
                              {member.stage_name && member.full_name !== member.stage_name && <span className="block truncate text-[11px] text-slate-500">{member.full_name}</span>}
                            </span>
                            {selected && <Check className="h-4 w-4 shrink-0 text-blue-600" />}
                          </button>
                        );
                      })}
                      {filteredPartnerPicMembers.length === 0 && <p className="px-3 py-4 text-center text-xs text-slate-500">Komika tidak ditemukan.</p>}
                    </div>}
                  </div>
                ) : (kind === 'open-mic' || kind === 'event') && key === 'venue' ? (
                  <div className="relative">
                    <input
                      id={`admin-${key}`}
                      type="text"
                      value={form[key] ?? ''}
                      onFocus={() => setVenueSuggestionsOpen(true)}
                      onChange={(event) => {
                        set(key, event.target.value);
                        setVenueSuggestionsOpen(true);
                      }}
                      onBlur={() => setVenueSuggestionsOpen(false)}
                      placeholder={getAdminFieldPlaceholder(key)}
                      className="input-field"
                      autoComplete="off"
                      role="combobox"
                      aria-autocomplete="list"
                      aria-expanded={venueSuggestionsOpen && matchingVenueSuggestions.length > 0}
                      aria-controls={`admin-${kind}-venue-suggestions`}
                      required={requiredFields.includes(key)}
                    />
                    {venueSuggestionsOpen && matchingVenueSuggestions.length > 0 && (
                      <ul id={`admin-${kind}-venue-suggestions`} role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
                        {matchingVenueSuggestions.map((entry) => (
                          <li key={`${entry.venue}-${entry.location}-${entry.mapsUrl}`} role="presentation">
                            <button
                              type="button"
                              role="option"
                              aria-selected="false"
                              onMouseDown={(event) => event.preventDefault()}
                              onClick={() => {
                                setForm((current) => ({
                                  ...current,
                                  venue: entry.venue,
                                  location: entry.location,
                                  maps_url: entry.mapsUrl,
                                }));
                                setVenueSuggestionsOpen(false);
                              }}
                              className="w-full rounded-lg px-3 py-2 text-left transition hover:bg-blue-50"
                            >
                              <span className="block text-sm font-semibold text-slate-800">{entry.venue}</span>
                              <span className="block text-xs text-slate-500">{[entry.location, `Terakhir ${formatDate(entry.date)}`].filter(Boolean).join(' · ')}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : kind === 'komika' && key === 'specialties' ? (
                  <div>
                    <div className="flex gap-2">
                      <input id={`admin-${key}`} value={newSpecialty} onChange={(event) => setNewSpecialty(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addSpecialty(); } }} className="input-field" placeholder="Keahlian Kamu" />
                      <button type="button" onClick={addSpecialty} className="btn-secondary shrink-0" aria-label="Tambah spesialisasi" title="Tambah spesialisasi"><Plus className="h-4 w-4" /></button>
                    </div>
                    {formSpecialties.length > 0 && <ul className="mt-3 space-y-2">
                      {formSpecialties.map((specialty, index) => <li key={`${specialty}-${index}`} className="flex items-center gap-2">
                        <input aria-label={`Spesialisasi ${index + 1}`} value={specialty} onChange={(event) => updateSpecialty(index, event.target.value)} className="input-field" />
                        <button type="button" onClick={() => removeSpecialty(index)} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-200 text-rose-600 transition hover:bg-rose-50" aria-label={`Hapus ${specialty || `spesialisasi ${index + 1}`}`} title="Hapus spesialisasi"><Trash2 className="h-4 w-4" /></button>
                      </li>)}
                    </ul>}
                  </div>
                ) : type === 'textarea' ? (
                  <textarea id={`admin-${key}`} value={form[key] ?? ''} maxLength={kind === 'komika' && key === 'bio' ? KOMIKA_BIO_MAX_LENGTH : undefined} onChange={(e) => set(key, e.target.value)} placeholder={getAdminFieldPlaceholder(key)} className="input-field min-h-[88px]" />
                ) : (kind === 'event' || kind === 'open-mic') && type === 'select' ? (
                  <AdminFormSelect
                    id={`admin-${key}`}
                    value={form[key] ?? ''}
                    options={selectOptions[key] ?? []}
                    onChange={(value) => set(key, value)}
                    ariaLabel={label}
                  />
                ) : type === 'select' ? (
                  <select id={`admin-${key}`} value={form[key] ?? ''} onChange={(e) => set(key, e.target.value)} className="input-field">
                    {(selectOptions[key] ?? []).map(([val, lbl]) => <option key={val} value={val}>{lbl}</option>)}
                  </select>
                ) : (
                  <input
                    id={`admin-${key}`}
                    type={type === 'date' ? 'date' : type === 'number' ? 'number' : 'text'}
                    inputMode={key === 'contact_phone' ? 'numeric' : undefined}
                    value={form[key] ?? ''}
                    onChange={(e) => set(key, key === 'instagram_url' ? formatInstagramHandle(e.target.value) : key === 'tiktok_url' ? formatTikTokHandle(e.target.value) : key === 'contact_phone' ? e.target.value.replace(/\D/g, '') : e.target.value)}
                    placeholder={kind === 'open-mic' && key === 'title' ? 'Contoh: Open Mic Special' : getAdminFieldPlaceholder(key)}
                    className="input-field"
                    required={requiredFields.includes(key)}
                  />
                )}
              </div>
            ))}
            {kind === 'partner' ? (
              <div className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 lg:col-span-2 sm:grid-cols-3">
                <label className="flex items-start gap-2.5 rounded-xl bg-white p-3 text-sm font-semibold text-slate-700 ring-1 ring-slate-200">
                  <input type="checkbox" checked={form.is_active !== 'false'} onChange={(e) => set('is_active', String(e.target.checked))} className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-600" />
                  <span><span className="block">Partner aktif</span><span className="mt-1 block text-[11px] font-normal leading-4 text-slate-500">Partner nonaktif disembunyikan tanpa menghapus histori.</span></span>
                </label>
                <label className="flex items-start gap-2.5 rounded-xl bg-white p-3 text-sm font-semibold text-slate-700 ring-1 ring-slate-200">
                  <input type="checkbox" checked={form.show_on_home === 'true'} onChange={(e) => set('show_on_home', String(e.target.checked))} className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-600" />
                  <span><span className="block">Tampilkan di Home</span><span className="mt-1 block text-[11px] font-normal leading-4 text-slate-500">Tetap perlu relasi ke Event publik yang tidak dibatalkan.</span></span>
                </label>
                <label className="flex items-start gap-2.5 rounded-xl bg-white p-3 text-sm font-semibold text-slate-700 ring-1 ring-slate-200">
                  <input type="checkbox" checked={form.show_on_partnership_page === 'true'} onChange={(e) => set('show_on_partnership_page', String(e.target.checked))} className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-600" />
                  <span><span className="block">Tampilkan di Kerja Sama</span><span className="mt-1 block text-[11px] font-normal leading-4 text-slate-500">Penempatan ini terpisah dari Home dan Event.</span></span>
                </label>
              </div>
            ) : (
              <div className="flex items-center gap-3 pt-2 lg:col-span-2">
                <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                  <input type="checkbox" checked={form.published !== 'false'} onChange={(e) => set('published', String(e.target.checked))} className="h-4 w-4 rounded border-slate-300 text-blue-600" />
                  Tampilkan di website
                </label>
              </div>
            )}
            {errorMessage && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 lg:col-span-2">{errorMessage}</p>}
            <div className="flex gap-3 pt-2 lg:col-span-2">
              <button type="button" onClick={onClose} className="btn-secondary flex-1">Batal</button>
              <button type="submit" disabled={saving || uploading} className="btn-primary flex-1">{uploading ? 'Mengupload...' : saving ? 'Menyimpan...' : 'Simpan'}</button>
            </div>
          </div>
        </div>
      </form>
      {kind === 'komika' && form.photo && <ImageLightbox src={form.photo} alt={`Foto ${form.stage_name || form.full_name || 'Komika'}`} open={previewKomikaPhoto} onClose={() => setPreviewKomikaPhoto(false)} closeAriaLabel="Tutup foto Komika" />}
    </Modal>
  );
}

function EventPartnershipManagementModal({ event, partners, partnerships, onClose, onNotice, onReload }: { event: EventItem | null; partners: Partner[]; partnerships: EventPartnership[]; onClose: () => void; onNotice: AdminNoticeHandler; onReload: () => Promise<void> }) {
  const [selectedPartnerId, setSelectedPartnerId] = useState('');
  const [role, setRole] = useState<'sponsor' | 'support' | 'media_partner'>('sponsor');
  const [notes, setNotes] = useState('');
  const [picName, setPicName] = useState('');
  const [picPhone, setPicPhone] = useState('');
  const [supportType, setSupportType] = useState('Venue');
  const [customSupportType, setCustomSupportType] = useState('');
  const [supportDetail, setSupportDetail] = useState('');
  const [supportItems, setSupportItems] = useState<Array<{ label: string; detail: string }>>([]);
  const [sortOrder, setSortOrder] = useState('0');
  const [saving, setSaving] = useState(false);
  const [deleteEntry, setDeleteEntry] = useState<EventPartnership | null>(null);

  const currentPartnerships = partnerships.filter((item) => item.event_id === event?.id);

  useEffect(() => {
    if (event) {
      setSelectedPartnerId('');
      setRole('sponsor');
      setNotes('');
      setPicName('');
      setPicPhone('');
      setSupportType('Venue');
      setCustomSupportType('');
      setSupportDetail('');
      setSupportItems([]);
      setSortOrder('0');
    }
  }, [event]);

  async function savePartnership() {
    if (!event || !selectedPartnerId) return;
    setSaving(true);
    const supportText = supportItems
      .map((item) => item.detail ? `${item.label}: ${item.detail}` : item.label)
      .join('\n')
      .trim();

    const basePayload = {
      event_id: event.id,
      partner_id: selectedPartnerId,
      role,
      notes: supportText || notes.trim() || null,
      sort_order: Number(sortOrder) || 0,
    };

    const fullPayload = {
      ...basePayload,
      pic_name: picName.trim() || null,
      pic_phone: picPhone.trim() || null,
    };

    let { error } = await supabase.from('event_partnerships').insert(fullPayload);

    if (error && /pic_name|pic_phone|column/i.test(error.message)) {
      const fallback = await supabase.from('event_partnerships').insert(basePayload);
      error = fallback.error;
    }

    setSaving(false);
    if (error) {
      onNotice('Gagal menambahkan partner ke event.', 'error');
      return;
    }
    setSelectedPartnerId('');
    setRole('sponsor');
    setNotes('');
    setPicName('');
    setPicPhone('');
    setSupportType('Venue');
    setCustomSupportType('');
    setSupportDetail('');
    setSupportItems([]);
    setSortOrder('0');
    await onReload();
    onNotice('Partner event berhasil ditambahkan.', 'success');
  }

  function requestDeletePartnership(id: string) {
    const target = currentPartnerships.find((item) => item.id === id);
    if (!target) return;
    setDeleteEntry(target);
  }

  async function confirmDeletePartnership() {
    if (!deleteEntry) return;
    const { error } = await supabase.from('event_partnerships').delete().eq('id', deleteEntry.id);
    if (error) {
      onNotice('Gagal menghapus hubungan partner.', 'error');
      setDeleteEntry(null);
      return;
    }
    await onReload();
    setDeleteEntry(null);
    onNotice('Hubungan partner dihapus.', 'success');
  }

  const availablePartners = partners.filter((partner) => partner.is_active && !currentPartnerships.some((relationship) => relationship.partner_id === partner.id));
  const supportPresets = [
    'Venue',
    'Cash',
    'Sound System',
    'Lighting',
    'Promosi',
    'Dokumentasi',
    'MC',
    'Dekorasi',
    'Transportasi',
    'Food & Beverage',
    'Merchandise',
    'Speaker / Host',
    'Content / Social Media',
    'Tiket',
    'Lainnya / Other',
  ];

  function formatCurrencyInput(value: string) {
    const digits = value.replace(/\D/g, '');
    if (!digits) return '';

    const amount = Number(digits);
    if (!Number.isFinite(amount)) return '';

    return `Rp ${new Intl.NumberFormat('id-ID').format(amount)}`;
  }

  function addSupportItem() {
    const trimmedType = supportType === 'Lainnya / Other' ? customSupportType.trim() : supportType.trim();
    if (!trimmedType) return;

    const trimmedDetail = supportType === 'Cash' ? formatCurrencyInput(supportDetail) : supportDetail.trim();
    const duplicate = supportItems.some((item) => item.label.toLowerCase() === trimmedType.toLowerCase() && item.detail.toLowerCase() === trimmedDetail.toLowerCase());

    if (duplicate) {
      setSupportDetail('');
      setCustomSupportType('');
      return;
    }

    setSupportItems((current) => [...current, { label: trimmedType, detail: trimmedDetail }]);
    setSupportDetail('');
    setCustomSupportType('');
  }

  return (
    <Modal open={Boolean(event)} onClose={onClose} title={`Partner — ${event?.title ?? ''}`} size="lg">
      <div className="space-y-5">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-blue-100 bg-blue-50 px-3 py-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-blue-600">Ringkasan</p>
              <p className="text-sm font-semibold text-slate-800">{event?.title ?? 'Event'} · {role}</p>
            </div>
            <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-slate-600 ring-1 ring-slate-200">{availablePartners.length} partner tersedia</span>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="label-field" htmlFor="partnership-partner">Partner</label>
              <select id="partnership-partner" value={selectedPartnerId} onChange={(e) => setSelectedPartnerId(e.target.value)} className="input-field">
                <option value="">Pilih partner</option>
                {availablePartners.map((partner) => <option key={partner.id} value={partner.id}>{partner.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label-field" htmlFor="partnership-role">Role</label>
              <select id="partnership-role" value={role} onChange={(e) => setRole(e.target.value as 'sponsor' | 'support' | 'media_partner')} className="input-field">
                <option value="sponsor">Sponsor</option>
                <option value="support">Support</option>
                <option value="media_partner">Media Partner</option>
              </select>
            </div>
            <div>
              <label className="label-field" htmlFor="partnership-order">Urutan tampil</label>
              <input id="partnership-order" type="number" min={0} value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} className="input-field" />
            </div>
            <div className="md:col-span-2">
              <label className="label-field" htmlFor="partnership-notes">Dukungan / Bentuk Kerja Sama</label>
              <p className="mb-2 text-xs text-slate-500">Tambah item satu per satu supaya detailnya rapi dan bisa dibaca di histori partner. Kalau ada tipe yang tidak ada di daftar, pilih “Lainnya / Other” lalu ketik sendiri.</p>
              <div className="mb-3 grid gap-2 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.5fr)_auto]">
                <select
                  id="partnership-support-type"
                  value={supportType}
                  onChange={(e) => setSupportType(e.target.value)}
                  className="input-field"
                >
                  {supportPresets.map((preset) => (
                    <option key={preset} value={preset}>{preset}</option>
                  ))}
                </select>
                {supportType === 'Lainnya / Other' ? (
                  <input
                    id="partnership-support-custom-type"
                    type="text"
                    value={customSupportType}
                    onChange={(e) => setCustomSupportType(e.target.value)}
                    className="input-field"
                    placeholder="Tulis jenis dukungan lain..."
                  />
                ) : (
                  <input
                    id="partnership-support-detail"
                    type="text"
                    value={supportDetail}
                    onChange={(e) => setSupportDetail(supportType === 'Cash' ? formatCurrencyInput(e.target.value) : e.target.value)}
                    className="input-field"
                    placeholder={supportType === 'Cash' ? 'Contoh: 5000000' : 'Contoh: 1 paket, 2 unit, dll'}
                  />
                )}
                <button
                  type="button"
                  onClick={addSupportItem}
                  className="rounded-xl bg-blue-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
                >
                  Tambahkan
                </button>
              </div>

              {supportItems.length > 0 && (
                <div className="mb-3 overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <div className="grid grid-cols-[1fr_1.5fr_auto] border-b border-slate-200 bg-slate-50 px-3 py-2 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
                    <span>Jenis</span>
                    <span>Keterangan</span>
                    <span className="text-right">Aksi</span>
                  </div>
                  {supportItems.map((item, index) => (
                    <div key={`${item.label}-${index}`} className="grid grid-cols-[1fr_1.5fr_auto] items-center gap-2 border-b border-slate-100 px-3 py-2 last:border-b-0">
                      <span className="text-sm font-semibold text-slate-700">{item.label}</span>
                      <span className="text-sm text-slate-600">{item.detail || '—'}</span>
                      <button
                        type="button"
                        onClick={() => setSupportItems((current) => current.filter((_, idx) => idx !== index))}
                        className="rounded-lg bg-red-50 px-2 py-1 text-[10px] font-semibold text-red-700 transition hover:bg-red-100"
                      >
                        Hapus
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <textarea id="partnership-notes" value={notes} onChange={(e) => setNotes(e.target.value)} className="hidden" />
            </div>
          </div>
          <div className="mt-4 flex justify-end">
            <button onClick={() => void savePartnership()} disabled={!selectedPartnerId || saving} className="btn-primary">{saving ? 'Menyimpan...' : 'Tambah Partner ke Event'}</button>
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-base font-bold text-slate-900">Partner terhubung</h3>
          {currentPartnerships.length === 0 ? (
            <AdminEmptyState title="Belum ada partner yang ditambahkan untuk event ini." />
          ) : (
            currentPartnerships.map((entry) => {
              const partner = partners.find((item) => item.id === entry.partner_id);
              if (!partner) return null;
              return (
                <div key={entry.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-lg bg-slate-100 ring-1 ring-slate-200">
                      {partner.logo_url ? <img src={partner.logo_url} alt={partner.name} className="h-full w-full object-contain p-1" /> : <Users className="h-5 w-5 text-slate-400" />}
                    </div>
                    <div>
                      <p className="font-bold text-slate-900">{partner.name}</p>
                      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">{entry.role}</p>
                    </div>
                  </div>
                  <button onClick={() => requestDeletePartnership(entry.id)} className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100">Hapus</button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {deleteEntry && (
        <Modal open onClose={() => setDeleteEntry(null)} title="Hapus hubungan partner?" size="sm" mobilePresentation="bottom-sheet">
          <div className="space-y-5">
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4">
              <p className="text-sm leading-6 text-slate-700">
                Yakin ingin menghapus hubungan <span className="font-extrabold text-slate-900">{partners.find((item) => item.id === deleteEntry.partner_id)?.name ?? 'Partner'}</span> dari event ini?
              </p>
              <p className="mt-2 text-xs leading-5 text-red-700">
                Data dukungan / bentuk kerja sama yang terkait juga akan ikut dihapus.
              </p>
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteEntry(null)} className="btn-secondary">Batal</button>
              <button
                type="button"
                onClick={() => void confirmDeletePartnership()}
                className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-red-700"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </Modal>
      )}
    </Modal>
  );
}

function TicketManagementModal({ event, onClose, onNotice }: { event: EventItem | null; onClose: () => void; onNotice: AdminNoticeHandler }) {
  const [tickets, setTickets] = useState<EventTicket[]>([]);
  const [loading, setLoading] = useState(false);
  const [editingTicket, setEditingTicket] = useState<EventTicket | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [ticketDeleteTarget, setTicketDeleteTarget] = useState<EventTicket | null>(null);
  const [deletingTicket, setDeletingTicket] = useState(false);
  const [ticketDeleteError, setTicketDeleteError] = useState('');
  const [expandedTickets, setExpandedTickets] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    if (!event) return;
    setLoading(true);
    const { data } = await supabase.from('event_tickets').select('*').eq('event_id', event.id).order('sort_order', { ascending: true }).order('created_at', { ascending: true });
    setTickets((data as EventTicket[]) ?? []);
    setLoading(false);
  }, [event]);

  useEffect(() => { void load(); }, [load]);

  async function deleteTicket() {
    if (!ticketDeleteTarget) return;
    setDeletingTicket(true);
    const { error } = await supabase.from('event_tickets').delete().eq('id', ticketDeleteTarget.id);
    setDeletingTicket(false);
    if (error) { setTicketDeleteError('Gagal menghapus tiket. Periksa kembali lalu coba lagi.'); return; }
    setTicketDeleteTarget(null);
    setTicketDeleteError('');
    onNotice('Tiket dihapus.', 'success');
    await load();
  }

  async function toggleTicketStatus(t: EventTicket) {
    const next = t.status === 'active' ? 'inactive' : 'active';
    const { error } = await supabase.from('event_tickets').update({ status: next, updated_at: new Date().toISOString() }).eq('id', t.id);
    if (error) { onNotice('Gagal mengubah status tiket.', 'error'); return; }
    await load();
  }

  return (
    <>
      <Modal open={Boolean(event) && !showForm && !ticketDeleteTarget} onClose={onClose} title={`Tiket — ${event?.title ?? ''}`} size="lg" bodyClassName="!pt-3 sm:!pt-4">
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm leading-5 text-slate-500">Isi link jika pembelian diarahkan ke pihak ketiga.</p>
          <button onClick={() => { setEditingTicket(null); setShowForm(true); }} className="btn-primary w-full !py-2 !text-sm sm:w-auto"><Plus className="h-4 w-4" /> Tambah Tiket</button>
        </div>

        {loading ? (
          <div className="space-y-3">{[1,2].map((n) => <div key={n} className="h-20 skeleton rounded-xl" />)}</div>
        ) : tickets.length === 0 ? (
          <AdminEmptyState title="Belum ada tiket. Klik Tambah Tiket untuk membuat." />
        ) : (
          <div className="space-y-2.5">
            {tickets.map((t) => {
              const scheduledStart = t.public_sale_starts_at ? Date.parse(t.public_sale_starts_at) : Number.NaN;
              const scheduledStartLabel = Number.isFinite(scheduledStart)
                ? new Intl.DateTimeFormat('id-ID', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                  timeZone: 'Asia/Jakarta',
                }).format(scheduledStart)
                : null;
              const daysUntilStart = scheduledStartLabel && scheduledStart > Date.now()
                ? Math.ceil((scheduledStart - Date.now()) / (24 * 60 * 60 * 1000))
                : 0;
              const saleOverride = t.public_sale_override ?? 'auto';
              const saleLabel = !t.available_public
                ? 'Online Tidak Aktif'
                : saleOverride === 'closed'
                  ? 'Ditutup Manual'
                  : saleOverride === 'open'
                    ? 'Dibuka Manual'
                    : daysUntilStart > 0
                      ? `Dibuka dalam ${daysUntilStart} hari`
                      : 'Dijual Otomatis';
              const saleLabelClass = !t.available_public || saleOverride === 'closed'
                ? 'text-slate-800'
                : saleOverride === 'open'
                  ? 'text-emerald-800'
                  : daysUntilStart > 0
                    ? 'text-amber-800'
                    : 'text-blue-800';
              return (
              <div key={t.id} className="rounded-xl border border-slate-200 bg-white p-3 sm:p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <button type="button" onClick={() => setExpandedTickets((current) => ({ ...current, [t.id]: !current[t.id] }))} className="flex items-center gap-2 text-left">
                      <ChevronRight className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${expandedTickets[t.id] ? 'rotate-90' : ''}`} />
                      <h3 className="font-bold text-slate-900">{t.name}</h3>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${t.status === 'active' ? 'bg-green-50 text-green-700 ring-1 ring-green-200' : 'bg-slate-100 text-slate-500 ring-1 ring-slate-200'}`}>{t.status === 'active' ? 'Aktif' : 'Nonaktif'}</span>
                    </button>
                    <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      {t.original_price != null && t.price > 0 && t.original_price > t.price && (
                        <span className="text-sm font-semibold text-slate-500 line-through decoration-red-500 decoration-2">{formatPrice(t.original_price)}</span>
                      )}
                      <span className="text-lg font-extrabold text-blue-700">{formatPrice(t.price)}</span>
                      {t.original_price != null && t.price > 0 && t.original_price > t.price && (
                        <span className="rounded-full bg-emerald-100 px-2 py-1 text-[10px] font-extrabold text-emerald-800">Hemat {formatPrice(t.original_price - t.price)}</span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] leading-4 sm:text-[11px]">
                      <span className={`font-bold ${saleLabelClass}`}>{saleLabel}</span>
                      {t.available_public && scheduledStartLabel && (
                        <span className="inline-flex items-center gap-1 text-slate-600">
                          <Clock3 className="h-3 w-3 shrink-0" />
                          {saleOverride === 'open' && scheduledStart > Date.now() ? 'Jadwal awal' : 'Jadwal buka'}: {scheduledStartLabel} WIB
                        </span>
                      )}
                      {t.quota != null && <span className="font-semibold text-slate-600">Kuota {t.quota}</span>}
                    </div>
                    {expandedTickets[t.id] && <>
                      {t.description && <p className="mt-1 text-sm text-slate-500">{t.description}</p>}
                      <p className="mt-1 text-xs font-semibold text-slate-600">{t.qr_per_purchase} QR per pembelian</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {t.available_public && <span className="rounded-full bg-blue-50 px-2 py-1 text-[10px] font-bold text-blue-800">Online</span>}
                        {t.available_ots && <span className="rounded-full bg-violet-50 px-2 py-1 text-[10px] font-bold text-violet-800">OTS · {formatPrice(t.ots_price ?? 0)}</span>}
                        {t.available_community && <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-800">Komunitas · {formatPrice(t.community_price ?? 0)}</span>}
                        {!t.available_public && !t.available_ots && !t.available_community && <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-600">Tidak tersedia untuk dijual</span>}
                      </div>
                      <p className="mt-1 text-xs font-semibold text-slate-600">{t.ticket_url ? 'Pembelian: Link eksternal' : 'Pembelian: Checkout website'}</p>
                    </>}
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button onClick={() => toggleTicketStatus(t)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" title={t.status === 'active' ? 'Nonaktifkan' : 'Aktifkan'}>{t.status === 'active' ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
                    <button onClick={() => { setEditingTicket(t); setShowForm(true); }} className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700" title="Edit"><Pencil className="h-4 w-4" /></button>
                    <button onClick={() => { setTicketDeleteError(''); setTicketDeleteTarget(t); }} className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-700" title="Hapus"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        )}
      </div>

      </Modal>
      {ticketDeleteTarget && <Modal open onClose={() => { if (!deletingTicket) setTicketDeleteTarget(null); }} title="Hapus Kategori Tiket?" size="sm" mobilePresentation="bottom-sheet">
        <div className="space-y-4">
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-800">
            Yakin ingin menghapus kategori <strong>{ticketDeleteTarget.name}</strong>? Tindakan ini tidak dapat dikembalikan.
          </div>
          {ticketDeleteError && <p role="alert" className="rounded-xl border border-red-200 bg-white px-3 py-2 text-sm font-semibold text-red-700">{ticketDeleteError}</p>}
          <div className="flex gap-3">
            <button type="button" disabled={deletingTicket} onClick={() => setTicketDeleteTarget(null)} className="btn-secondary flex-1">Batal</button>
            <button type="button" disabled={deletingTicket} onClick={() => void deleteTicket()} className="flex-1 rounded-xl bg-red-600 px-4 py-3 text-sm font-extrabold text-white transition hover:bg-red-700 disabled:cursor-wait disabled:opacity-60">
              {deletingTicket ? 'Menghapus...' : 'Ya, Hapus Kategori'}
            </button>
          </div>
        </div>
      </Modal>}
      {showForm && event && (
        <TicketFormModal
          event={event}
          ticket={editingTicket}
          onClose={() => { setShowForm(false); setEditingTicket(null); }}
          onSaved={async () => { setShowForm(false); setEditingTicket(null); await load(); onNotice('Tiket berhasil disimpan.', 'success'); }}
        />
      )}
    </>
  );
}

function formatTicketPriceInput(value: string): string {
  const digits = value.replace(/\D/g, '');
  return digits ? Number(digits).toLocaleString('id-ID') : '';
}

function parseTicketPriceInput(value: string): number {
  return Number(value.replace(/\D/g, ''));
}

function toWibDateTimeInput(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 16);
}

function fromWibDateTimeInput(value: string): string | null {
  if (!value) return null;
  const date = new Date(`${value}:00+07:00`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function TicketFormModal({ event, ticket, onClose, onSaved }: { event: EventItem; ticket: EventTicket | null; onClose: () => void; onSaved: () => void }) {
  const initialPublicSaleStartsAt = toWibDateTimeInput(ticket?.public_sale_starts_at);
  const [name, setName] = useState(ticket?.name ?? '');
  const [price, setPrice] = useState(ticket ? formatTicketPriceInput(String(ticket.price)) : '0');
  const [originalPrice, setOriginalPrice] = useState(ticket?.original_price == null ? '' : formatTicketPriceInput(String(ticket.original_price)));
  const [originalPriceSettingsOpen, setOriginalPriceSettingsOpen] = useState(false);
  const [qrPerPurchase, setQrPerPurchase] = useState(ticket?.qr_per_purchase ?? 1);
  const [availablePublic, setAvailablePublic] = useState(ticket?.available_public ?? true);
  const [availableOts, setAvailableOts] = useState(ticket?.available_ots ?? false);
  const [otsPrice, setOtsPrice] = useState(ticket?.ots_price == null ? '' : formatTicketPriceInput(String(ticket.ots_price)));
  const [availableCommunity, setAvailableCommunity] = useState(ticket?.available_community ?? false);
  const [communityPrice, setCommunityPrice] = useState(ticket?.community_price == null ? '' : formatTicketPriceInput(String(ticket.community_price)));
  const [publicSaleDate, setPublicSaleDate] = useState(initialPublicSaleStartsAt.split('T')[0] ?? '');
  const [publicSaleTime, setPublicSaleTime] = useState(initialPublicSaleStartsAt.split('T')[1] ?? '');
  const [publicSaleOverride, setPublicSaleOverride] = useState<'auto' | 'open' | 'closed'>(ticket?.public_sale_override ?? 'auto');
  const [quota, setQuota] = useState(ticket?.quota == null ? '' : String(ticket.quota));
  const [description, setDescription] = useState(ticket?.description ?? '');
  const [ticketUrl, setTicketUrl] = useState(ticket?.ticket_url ?? '');
  const [status, setStatus] = useState<'active' | 'inactive'>(ticket?.status ?? 'active');
  const [sortOrder, setSortOrder] = useState(ticket ? String(ticket.sort_order) : '0');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const previewPrice = parseTicketPriceInput(price);
  const previewOriginalPrice = originalPrice.trim() ? parseTicketPriceInput(originalPrice) : null;
  const previewSavingsAmount = previewOriginalPrice !== null && previewPrice > 0 && previewOriginalPrice > previewPrice
    ? previewOriginalPrice - previewPrice
    : null;
  const publicSaleStartsAt = publicSaleDate && publicSaleTime ? `${publicSaleDate}T${publicSaleTime}` : '';
  const publicSaleStartsAtDate = publicSaleStartsAt ? new Date(`${publicSaleStartsAt}:00+07:00`) : null;
  const publicSaleStartsAtLabel = publicSaleStartsAtDate && !Number.isNaN(publicSaleStartsAtDate.getTime())
    ? new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jakarta',
    }).format(publicSaleStartsAtDate)
    : '';

  function validateUrl(url: string): boolean {
    if (!url.trim()) return true;
    try {
      const u = new URL(url.trim());
      return u.protocol === 'http:' || u.protocol === 'https:';
    } catch {
      return false;
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!name.trim()) { setError('Nama tiket wajib diisi.'); return; }
    if (!validateUrl(ticketUrl)) { setError('Link Beli Tiket harus diawali dengan http:// atau https://'); return; }
    const numericPrice = price.trim() ? parseTicketPriceInput(price) : 0;
    if (availablePublic && numericPrice === 0 && ticketUrl.trim()) {
      setError('Tiket Akses Gratis diproses di website. Hapus Link Pembelian Eksternal.');
      return;
    }
    const numericOriginalPrice = originalPrice.trim() ? parseTicketPriceInput(originalPrice) : null;
    const numericOtsPrice = parseTicketPriceInput(otsPrice);
    const numericCommunityPrice = parseTicketPriceInput(communityPrice);
    if (!Number.isInteger(qrPerPurchase) || qrPerPurchase < 1 || qrPerPurchase > 10) {
      setError('Jumlah QR per pembelian harus antara 1 dan 10.');
      return;
    }
    if (!Number.isSafeInteger(numericPrice) || numericPrice > 2147483647) {
      setError('Harga Tiket harus berupa angka Rupiah yang valid.');
      return;
    }
    if (Boolean(publicSaleDate) !== Boolean(publicSaleTime)) {
      setError('Isi tanggal dan jam mulai penjualan, atau kosongkan keduanya.');
      return;
    }
    if (publicSaleStartsAt && !fromWibDateTimeInput(publicSaleStartsAt)) {
      setError('Jadwal mulai penjualan tidak valid.');
      return;
    }
    if (availablePublic && numericOriginalPrice !== null) {
      if (!Number.isSafeInteger(numericOriginalPrice) || numericOriginalPrice > 2147483647) {
        setError('Harga normal harus berupa angka Rupiah yang valid.');
        return;
      }
      if (numericPrice <= 0) {
        setError('Harga normal hanya dapat digunakan untuk tiket berbayar.');
        return;
      }
      if (numericOriginalPrice <= numericPrice) {
        setError('Harga normal harus lebih tinggi dari harga tiket.');
        return;
      }
    }
    if (availableOts && (!otsPrice.trim() || !Number.isSafeInteger(numericOtsPrice) || numericOtsPrice > 2147483647)) {
      setError('Harga OTS wajib diisi dengan nominal nol atau lebih.');
      return;
    }
    if (availableCommunity && (!communityPrice.trim() || !Number.isSafeInteger(numericCommunityPrice) || numericCommunityPrice > 2147483647)) {
      setError('Harga Tiket Komunitas wajib diisi dengan nominal nol atau lebih.');
      return;
    }
    setSaving(true);
    const payload = {
      event_id: event.id,
      name: name.trim(),
      price: numericPrice,
      original_price: availablePublic ? numericOriginalPrice : null,
      qr_per_purchase: qrPerPurchase,
      available_public: availablePublic,
      available_ots: availableOts,
      ots_price: availableOts ? numericOtsPrice : null,
      available_community: availableCommunity,
      community_price: availableCommunity ? numericCommunityPrice : null,
      public_sale_starts_at: fromWibDateTimeInput(publicSaleStartsAt),
      public_sale_override: availablePublic ? publicSaleOverride : 'auto',
      quota: quota.trim() ? Number(quota) : null,
      description: description.trim() || null,
      ticket_url: ticketUrl.trim() || null,
      status,
      sort_order: Number(sortOrder) || 0,
      updated_at: new Date().toISOString(),
    };
    const result = ticket
      ? await supabase.from('event_tickets').update(payload).eq('id', ticket.id)
      : await supabase.from('event_tickets').insert(payload);
    setSaving(false);
    if (result.error) { setError('Gagal menyimpan tiket.'); return; }
    onSaved();
  }

  return (
    <Modal open onClose={onClose} title={ticket ? 'Edit Tiket' : 'Tambah Tiket'} size="md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="label-field" htmlFor="ticket-name">Nama Tiket</label>
          <input id="ticket-name" type="text" value={name} onChange={(e) => setName(e.target.value)} className="input-field" placeholder="Presale, Regular, VIP..." required />
        </div>
        <div>
          <label className="label-field" htmlFor="ticket-price">Harga Tiket (Rp)</label>
          <input id="ticket-price" type="text" inputMode="numeric" value={price} onChange={(e) => setPrice(formatTicketPriceInput(e.target.value))} className="input-field" placeholder="50.000" />
          <p className="mt-1 text-xs text-slate-500">Masukkan 0 untuk membuat Tiket Akses Gratis. Event gratis tanpa kategori tiket tetap memakai alur masuk yang sekarang.</p>
        </div>
        {availablePublic && (
          <div className="overflow-hidden rounded-xl border border-blue-200 bg-white">
            <button
              type="button"
              aria-expanded={originalPriceSettingsOpen}
              aria-controls="ticket-original-price-settings"
              onClick={() => setOriginalPriceSettingsOpen((open) => !open)}
              className="flex min-h-14 w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition hover:bg-slate-50"
            >
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-sm font-extrabold text-slate-900">Harga Coret</span>
                  <span className="rounded-full border border-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">Opsional</span>
                  <span className="rounded-full border border-blue-200 px-2 py-0.5 text-[10px] font-extrabold text-blue-700">*BUKAN HARGA JUAL</span>
                </span>
                <span className="mt-1 block text-xs text-slate-500">
                  {originalPrice.trim() ? `Terisi: Rp ${originalPrice}` : 'Harga Tiket di atas tetap nominal pembayaran.'}
                </span>
              </span>
              <ChevronDown className={`h-5 w-5 shrink-0 text-slate-500 transition-transform ${originalPriceSettingsOpen ? 'rotate-180' : ''}`} />
            </button>
            <div id="ticket-original-price-settings" hidden={!originalPriceSettingsOpen} className="space-y-2 border-t border-slate-200 p-3">
              <div>
                <label className="label-field" htmlFor="ticket-original-price">Harga Coret (Rp)</label>
                <input id="ticket-original-price" type="text" inputMode="numeric" value={originalPrice} onChange={(e) => setOriginalPrice(formatTicketPriceInput(e.target.value))} className="input-field" placeholder="75.000" />
                <p className="mt-1 text-xs text-slate-500">Untuk tampilan promo dan hitung hemat. Harga Tiket di atas yang dibayar.</p>
                {previewOriginalPrice !== null && previewSavingsAmount !== null ? (
                  <div className="mt-3 rounded-xl border border-blue-100 bg-blue-50/60 p-3">
                    <p className="mb-2 text-[10px] font-extrabold uppercase tracking-wide text-blue-700">Pratinjau Pembeli</p>
                    <div className="flex flex-wrap items-center gap-3">
                      <div>
                        <p className="text-[10px] font-bold text-slate-500">Harga Normal</p>
                        <p className="text-xs font-semibold text-slate-500 line-through decoration-red-500 decoration-2">{formatPrice(previewOriginalPrice)}</p>
                        <p className="text-xl font-black leading-tight text-slate-950">{formatPrice(previewPrice)}</p>
                      </div>
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-100 px-2.5 py-1.5 text-emerald-800">
                        <BadgePercent aria-hidden="true" className="h-4 w-4 shrink-0" />
                        <span className="flex flex-col text-[10px] font-extrabold leading-tight"><span>Hemat</span><span>{formatPrice(previewSavingsAmount)}</span></span>
                      </span>
                    </div>
                  </div>
                ) : originalPrice.trim() ? (
                  <p className="mt-2 text-xs text-amber-700">Harga Coret harus lebih tinggi dari Harga Tiket untuk menampilkan pratinjau.</p>
                ) : null}
              </div>
            </div>
          </div>
        )}
        <div>
          <label className="label-field" htmlFor="ticket-qr-per-purchase">Jumlah QR Per Pembelian</label>
          <div className="mt-1 inline-flex h-11 items-center overflow-hidden rounded-xl border border-slate-300 bg-white">
            <button
              type="button"
              aria-label="Kurangi jumlah QR per pembelian"
              disabled={qrPerPurchase <= 1}
              onClick={() => setQrPerPurchase((value) => Math.max(1, value - 1))}
              className="flex h-full w-11 items-center justify-center text-slate-600 transition hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <output className="flex h-full w-12 items-center justify-center border-x border-slate-200 text-base font-semibold text-slate-900" aria-live="polite">
              {qrPerPurchase}
            </output>
            <button
              type="button"
              aria-label="Tambah jumlah QR per pembelian"
              disabled={qrPerPurchase >= 10}
              onClick={() => setQrPerPurchase((value) => Math.min(10, value + 1))}
              className="flex h-full w-11 items-center justify-center text-slate-600 transition hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-1 text-xs text-slate-500">Pilih jumlah QR: Single = 1, Couple = 2, Family = 4, Group = 10.</p>
        </div>
        <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <h3 className="text-sm font-extrabold text-slate-900">Ketersediaan Penjualan</h3>
          <p className="text-xs leading-5 text-slate-600">Setiap channel memiliki ketersediaan dan harga sendiri. Gunakan Kontrol Penjualan Publik untuk buka/tutup online; nonaktifkan channel Publik/Online jika kategori memang tidak dijual online. Jangan nonaktifkan kategori jika OTS, Tiket Komunitas, atau Free Pass masih diperlukan.</p>
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
            <input type="checkbox" checked={availablePublic} onChange={(e) => {
              const isAvailable = e.target.checked;
              setAvailablePublic(isAvailable);
              if (!isAvailable) setPublicSaleOverride('auto');
            }} className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600" />
            Tersedia Untuk Publik/Online
          </label>
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
            <input type="checkbox" checked={availableOts} onChange={(e) => setAvailableOts(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600" />
            Tersedia Untuk Penjualan OTS
          </label>
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
            <input type="checkbox" checked={availableCommunity} onChange={(e) => setAvailableCommunity(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600" />
            Tersedia Untuk Tiket Komunitas
          </label>
          {availableOts && <div>
            <label className="label-field" htmlFor="ticket-ots-price">Harga OTS (Rp)</label>
            <input id="ticket-ots-price" type="text" inputMode="numeric" value={otsPrice} onChange={(e) => setOtsPrice(formatTicketPriceInput(e.target.value))} className="input-field" placeholder="60.000" required />
          </div>}
          {availableCommunity && <div>
            <label className="label-field" htmlFor="ticket-community-price">Harga Tiket Komunitas (Rp)</label>
            <input id="ticket-community-price" type="text" inputMode="numeric" value={communityPrice} onChange={(e) => setCommunityPrice(formatTicketPriceInput(e.target.value))} className="input-field" placeholder="Harga khusus komunitas" required />
          </div>}
        </section>
        {availablePublic && (
          <div className="space-y-3">
            <div>
              <label className="label-field" htmlFor="ticket-public-sale-mode">Kontrol Penjualan Publik</label>
              <AdminFormSelect
                id="ticket-public-sale-mode"
                value={publicSaleOverride}
                options={[
                  ['auto', 'Otomatis Sesuai Jadwal'],
                  ['open', 'Buka Sekarang (Manual)'],
                  ['closed', 'Tutup Penjualan (Manual)'],
                ]}
                onChange={(value) => setPublicSaleOverride(value === 'open' ? 'open' : value === 'closed' ? 'closed' : 'auto')}
                ariaLabel="Kontrol Penjualan Publik"
              />
              <p className="mt-1 text-xs leading-5 text-slate-500">Buka sekarang mengabaikan jadwal untuk kategori ini. Tutup penjualan menghentikannya sampai kontrol diubah kembali.</p>
            </div>
            <div>
              <label className="label-field">Mulai Penjualan Publik</label>
              <div className="grid grid-cols-2 gap-3">
                <div className="min-w-0">
                  <label className="label-field mb-1 text-xs" htmlFor="ticket-public-sale-date">Tanggal</label>
                  <input
                    id="ticket-public-sale-date"
                    type="date"
                    value={publicSaleDate}
                    onChange={(input) => setPublicSaleDate(input.target.value)}
                    className="input-field min-w-0 w-full"
                  />
                </div>
                <div className="min-w-0">
                  <label className="label-field mb-1 text-xs" htmlFor="ticket-public-sale-time">Jam (WIB)</label>
                  <input
                    id="ticket-public-sale-time"
                    type="time"
                    value={publicSaleTime}
                    onChange={(input) => setPublicSaleTime(input.target.value)}
                    className="input-field min-w-0 w-full"
                  />
                </div>
              </div>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                Tanggal dan jam menggunakan WIB. {publicSaleStartsAtLabel
                  ? `Jadwal penjualan: ${publicSaleStartsAtLabel}.`
                  : 'Isi tanggal dan jam untuk menjadwalkan penjualan, atau kosongkan keduanya.'}
              </p>
            </div>
          </div>
        )}
        <div>
          <label className="label-field" htmlFor="ticket-quota">Kuota Tiket <span className="font-normal text-slate-400">(Opsional)</span></label>
          <input id="ticket-quota" type="number" min="0" step="1" value={quota} onChange={(e) => setQuota(e.target.value)} className="input-field" placeholder="Kosongkan untuk tanpa batas" />
        </div>
        <div>
          <label className="label-field" htmlFor="ticket-desc">Deskripsi</label>
          <textarea id="ticket-desc" value={description} onChange={(e) => setDescription(e.target.value)} className="input-field min-h-[72px]" placeholder="Keterangan tiket (opsional)" />
        </div>
        <div>
          <label className="label-field" htmlFor="ticket-url">Link Pembelian Eksternal <span className="font-normal text-slate-500">(Opsional)</span></label>
          <input id="ticket-url" type="url" value={ticketUrl} onChange={(e) => setTicketUrl(e.target.value)} className="input-field" placeholder="https://ticketing.example.com/..." />
          <p className="mt-1 text-xs text-slate-600">Jika diisi, pembeli akan diarahkan ke pihak ketiga.</p>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label-field" htmlFor="ticket-status">Status</label>
            <select id="ticket-status" value={status} onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')} className="admin-ticket-select">
              <option value="active">Aktif</option>
              <option value="inactive">Nonaktif</option>
            </select>
          </div>
          <div>
            <label className="label-field" htmlFor="ticket-sort">Urutan Tampil</label>
            <input id="ticket-sort" type="number" min={0} value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} className="input-field" placeholder="0" />
          </div>
        </div>
        {error && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200">{error}</div>}
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">Batal</button>
          <button type="submit" disabled={saving} className="btn-primary flex-1">{saving ? 'Menyimpan...' : 'Simpan'}</button>
        </div>
      </form>
    </Modal>
  );
}

function TikTokSettingsIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.3 0 .59.04.86.13V9.4a6.33 6.33 0 0 0-.86-.06A6.34 6.34 0 0 0 3.14 15.7a6.34 6.34 0 0 0 11.94-3V8.4a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-.26-.83z" />
    </svg>
  );
}

function SettingsPanel({ settings, onSaved, onNotice }: { settings: SiteSettings; onSaved: () => void; onNotice: AdminNoticeHandler }) {
  type SettingsFieldKey = Exclude<
    keyof SiteSettings,
    'id' | 'home_open_mic_ranking_enabled' | 'merch_banner_image_url' | 'merch_banner_title' | 'merch_banner_description' | 'merch_shop_url' | 'merch_banner_enabled'
  >;
  const [form, setForm] = useState<SiteSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [info, setInfo] = useState<{ title: string; description: string; locations: string[] } | null>(null);
  const homeHeroWatermarkUrl = form.home_hero_watermark_url?.trim() || form.logo_url?.trim() || LOGO_URL;

  useEffect(() => { setForm(settings); }, [settings]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const settingsForm: Partial<SiteSettings> = { ...form };
    delete settingsForm.merch_banner_image_url;
    delete settingsForm.merch_banner_title;
    delete settingsForm.merch_banner_description;
    delete settingsForm.merch_shop_url;
    delete settingsForm.merch_banner_enabled;
    const { error } = await supabase.from('site_settings').update(settingsForm).eq('id', 1);
    setSaving(false);
    if (error) { onNotice('Gagal menyimpan pengaturan.', 'error'); return; }
    setEditing(false);
    onNotice('Pengaturan berhasil disimpan.', 'success');
    onSaved();
  }

  const renderField = ([key, label, type]: readonly [SettingsFieldKey, string, 'text' | 'textarea' | 'digits'], icon?: React.ReactNode) => (
    <div key={key}>
      <label className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold leading-5 text-slate-700" htmlFor={`settings-${key}`}>{icon && <span className="text-slate-500">{icon}</span>}{label}</label>
      {editing ? (
        type === 'textarea' ? (
          <textarea id={`settings-${key}`} value={form[key] ?? ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className="input-field min-h-[96px]" />
        ) : (
          <input id={`settings-${key}`} type="text" inputMode={type === 'digits' ? 'numeric' : undefined} value={form[key] ?? ''} onChange={(e) => setForm({ ...form, [key]: type === 'digits' ? e.target.value.replace(/\D/g, '') : e.target.value })} className="input-field" />
        )
      ) : (
        <div className={`min-h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm leading-5 text-slate-800 ${type === 'textarea' ? 'min-h-20 whitespace-pre-wrap' : 'break-all'}`}>
          {String(form[key] ?? '').trim() || <span className="text-slate-400">Belum diisi</span>}
        </div>
      )}
    </div>
  );

  const renderInfoButton = (title: string, description: string, locations: string[], inverse = false) => (
    <button
      type="button"
      onClick={() => setInfo({ title, description, locations })}
      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 ${inverse ? 'text-blue-100 hover:bg-white/15 hover:text-white focus-visible:ring-white' : 'text-blue-700 hover:bg-blue-100 focus-visible:ring-blue-500'}`}
      aria-label={`Informasi: ${title}`}
      title={`Informasi: ${title}`}
    >
      <Info className="h-4 w-4" />
    </button>
  );

  const renderSectionHeading = (title: string, description: string, Icon: ComponentType<{ className?: string }>, locations: string[]) => (
    <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-blue-800 bg-blue-700 p-2.5 text-white shadow-sm sm:gap-3 sm:p-3">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h2 className="flex min-w-0 items-center gap-2 text-sm font-extrabold text-white sm:text-base">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/15 text-white"><Icon className="h-4 w-4" /></span>
            <span>{title}</span>
          </h2>
          {renderInfoButton(title, description, locations, true)}
        </div>
        <p className="mt-1 text-xs leading-5 text-blue-100">{description}</p>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <WorkspacePageHeader
        eyebrow="Menu Lainnya"
        title="Settings"
        subtitle={editing ? 'Mode edit aktif. Perubahan baru diterapkan setelah disimpan.' : 'Informasi identitas, kontak, dan tampilan publik komunitas.'}
        action={editing
          ? <button type="button" onClick={() => { setForm(settings); setEditing(false); }} disabled={saving} className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl bg-white/15 px-3 text-sm font-bold text-white transition hover:bg-white/25 disabled:opacity-60" aria-label="Batalkan perubahan"><X className="h-4 w-4" /><span>Batal</span></button>
          : <button type="button" onClick={() => setEditing(true)} className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl bg-white px-3 text-sm font-bold text-blue-700 shadow-sm transition hover:bg-blue-50" aria-label="Edit pengaturan"><Pencil className="h-4 w-4" /><span>Edit</span></button>}
      />
      <form onSubmit={handleSubmit} className="grid w-full max-w-6xl gap-3 pb-24 xl:grid-cols-2 xl:pb-0">
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.04)] sm:p-4">
          {renderSectionHeading('Identitas Komunitas', 'Nama dan logo yang tampil di website.', Building2, [
            'Logo Utama tampil pada header navigasi, halaman Tentang, Kerja Sama, footer, dan beberapa tampilan dokumentasi atau riwayat.',
            'Nama Komunitas tampil pada halaman Tentang dan Kerja Sama, footer, SEO/judul halaman, serta sebagai teks alternatif logo.',
            'Nama Singkat di Header tampil sebagai nama brand di header website dan dokumentasi event; akhiran “Cilegon” dapat dihilangkan otomatis pada beberapa tampilan.',
          ])}
          {editing ? (
            <ImageUpload label="Logo Utama" folder="branding" value={form.logo_url ?? ''} onChange={(url) => setForm({ ...form, logo_url: url || null })} aspect="square" objectFit="contain" compact processingProfile="logo" adjustLogo />
          ) : (
            <div>
              <p className="mb-1.5 text-[13px] font-semibold leading-5 text-slate-700">Logo Utama</p>
              <div className="flex min-h-20 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                {form.logo_url
                  ? <img src={form.logo_url} alt={form.site_name} className="h-14 w-14 shrink-0 rounded-lg bg-[#000000] object-contain p-1 ring-1 ring-slate-200" />
                  : <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-white text-xs text-slate-400 ring-1 ring-slate-200">Tidak ada logo</span>}
                <span className="text-sm text-slate-600">{form.logo_url ? 'Logo komunitas yang digunakan di website.' : 'Logo belum diatur.'}</span>
              </div>
            </div>
          )}
          <div className="mt-3 grid gap-3 sm:grid-cols-2">{renderField(['site_name', 'Nama Komunitas', 'text'])}{renderField(['site_short_name', 'Nama Singkat di Header', 'text'])}</div>
        </section>

        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.04)] sm:p-4 xl:col-span-2">
          {renderSectionHeading('Kontak WhatsApp', 'Nomor untuk tiap kebutuhan. Gunakan format internasional, contoh: 62812xxxx.', WhatsAppIcon, [
            'Nomor WhatsApp menentukan tujuan tautan chat di fitur terkait. Nomor umum menjadi fallback bila nomor khusus belum diisi.',
            'Kolom nama penanggung jawab saat ini tersimpan di pengaturan, tetapi belum digunakan sebagai nama publik di halaman website.',
          ])}
          <div className="grid gap-3 md:grid-cols-2">
            {([
              ['WhatsApp Umum', ['whatsapp_admin_name', 'Nama Penanggung Jawab', 'text'], ['whatsapp_admin', 'Nomor WhatsApp / Fallback', 'digits']],
              ['Pendaftaran & Open Mic', ['whatsapp_registration_name', 'Nama Penanggung Jawab', 'text'], ['whatsapp_registration', 'Nomor WhatsApp', 'digits']],
              ['Kerja Sama', ['whatsapp_partnership_name', 'Nama Penanggung Jawab', 'text'], ['whatsapp_partnership', 'Nomor WhatsApp', 'digits']],
              ['Tiket Event', ['whatsapp_ticket_name', 'Nama Penanggung Jawab', 'text'], ['whatsapp_ticket', 'Nomor WhatsApp', 'digits']],
            ] as const).map(([group, nameField, numberField]) => (
              <div key={group} className="min-w-0 rounded-xl border border-slate-200 border-l-4 border-l-blue-500 bg-slate-50/60 p-3">
                <div className="mb-2 flex items-center gap-1">
                  <h3 className="text-sm font-extrabold leading-5 text-slate-900">{group}</h3>
                  {renderInfoButton(group, `Mengubah nomor WhatsApp ${group}. Nama penanggung jawab tersimpan, tetapi saat ini belum ditampilkan sebagai nama publik di website.`, [
                    group === 'WhatsApp Umum'
                      ? 'Nomor ini digunakan di ikon WhatsApp pada footer dan tombol bantuan Member Area. Nomor ini juga menjadi fallback jika nomor pendaftaran, kerja sama, atau tiket belum diisi.'
                      : group === 'Pendaftaran & Open Mic'
                        ? 'Nomor ini digunakan pada tombol pendaftaran di halaman Kontak. Jika kosong, website memakai nomor WhatsApp Umum.'
                        : group === 'Kerja Sama'
                          ? 'Nomor ini digunakan pada tombol kontak di halaman Kerja Sama dan profil detail Komika. Jika kosong, website memakai nomor WhatsApp Umum.'
                          : 'Nomor ini digunakan pada tombol hubungi admin dari halaman Syarat & Ketentuan serta Kebijakan Privasi tiket. Jika kosong, website memakai nomor WhatsApp Umum.',
                  ])}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {renderField(nameField)}
                  {renderField(numberField)}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.04)] sm:p-4">
          {renderSectionHeading('Sosial Media & Lokasi', 'Link ini tampil pada halaman Kontak, footer, dan profil komunitas.', Share2, [
            'Instagram, TikTok, dan YouTube menentukan tautan ikon media sosial pada halaman Kontak dan footer. Instagram juga dipakai untuk membuka ajakan Follow Instagram.',
            'Alamat Komunitas tampil di halaman Kontak dan footer.',
            'Deskripsi Singkat tampil pada halaman Tentang dan Kontak & Sosial Media.',
          ])}
          <div className="grid gap-3 sm:grid-cols-2">
            {renderField(['instagram_url', 'Instagram URL', 'text'], <Instagram className="h-4 w-4 text-pink-600" />)}
            {renderField(['tiktok_url', 'TikTok URL', 'text'], <TikTokSettingsIcon className="h-4 w-4 text-slate-800" />)}
            {renderField(['youtube_url', 'YouTube URL', 'text'], <Youtube className="h-4 w-4 text-red-600" />)}
            {renderField(['address', 'Alamat Komunitas', 'text'], <MapPin className="h-4 w-4 text-blue-600" />)}
            <div className="sm:col-span-2">{renderField(['short_description', 'Deskripsi Singkat', 'textarea'])}</div>
          </div>
        </section>

        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.04)] sm:p-4">
           {renderSectionHeading('Teks Publik', 'Atur teks Banner Home dan footer yang tampil di halaman publik.', FileText, [
             'Judul Banner Home memakai gaya judul besar yang sudah digunakan di halaman utama.',
           'Jika salah satu kolom dikosongkan, website menggunakan teks bawaan atau Deskripsi Singkat sebagai fallback.',
           ])}
           <div className="grid gap-3">
             {renderField(['home_hero_title', 'Judul Banner Home', 'text'])}
             {renderField(['home_hero_description', 'Deskripsi Banner Home', 'textarea'])}
             <div>
               <p className="mb-1.5 text-[13px] font-semibold leading-5 text-slate-700">Gambar Dekorasi Banner Home</p>
               {editing ? (
                 <div className="space-y-2">
                   <ImageUpload
                     label="Gambar Dekorasi Banner Home"
                     folder="branding"
                     value={form.home_hero_watermark_url ?? ''}
                     onChange={(url) => setForm((current) => ({ ...current, home_hero_watermark_url: url || null }))}
                     aspect="auto"
                     objectFit="contain"
                     compact
                     processingProfile="watermark"
                     skipCrop
                   />
                   <p className="text-xs leading-5 text-slate-500">Opsional. Jika gambar khusus belum diatur atau dihapus, banner mengikuti Logo Utama. Bisa memakai logo lain atau foto.</p>
                   {!form.home_hero_watermark_url && (
                     <div className="flex items-center gap-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-600">
                       <img src={form.logo_url || LOGO_URL} alt="" className="h-10 w-10 rounded bg-[#000000] object-contain p-1" />
                       <span>Saat ini mengikuti Logo Utama.</span>
                     </div>
                   )}
                 </div>
               ) : (
                 <div className="flex min-h-20 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                   <img src={homeHeroWatermarkUrl} alt="" className="h-14 w-14 shrink-0 rounded-lg bg-[#000000] object-contain p-1 ring-1 ring-slate-200" />
                   <span className="text-sm text-slate-600">{form.home_hero_watermark_url ? 'Menggunakan gambar khusus untuk dekorasi Banner Home.' : 'Mengikuti Logo Utama.'}</span>
                 </div>
               )}
             </div>
             {renderField(['footer_description', 'Deskripsi Footer', 'textarea'])}
           </div>
        </section>

        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.04)] sm:p-4 xl:col-span-2">
          {renderSectionHeading('Branding & Sejarah Komunitas', 'Atur identitas visual cerita dan sejarah yang tampil di halaman Tentang Komunitas.', Building2, [
            'Judul dan tagline mengatur bagian header cerita dengan gaya visual yang sudah tersedia.',
            'Isi Cerita Komunitas menggunakan satu baris kosong untuk memisahkan paragraf.',
            'Perubahan di sini akan mengganti teks sejarah yang dibaca publik.',
          ])}
          <div className="grid gap-3 sm:grid-cols-2">
            {renderField(['about_story_title', 'Judul Cerita Komunitas', 'text'])}
            {renderField(['about_story_tagline', 'Tagline Cerita Komunitas', 'text'])}
            <div className="sm:col-span-2">{renderField(['about_story', 'Isi Cerita Komunitas', 'textarea'])}</div>
          </div>
        </section>

        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.04)] sm:p-4">
          {renderSectionHeading('Afiliasi', 'Opsional. Tampil sebagai “Bagian Dari” di halaman Kontak dan footer.', Handshake, [
            'Nama organisasi, website, dan logo afiliasi mengatur identitas partner afiliasi yang ditampilkan sebagai “Bagian Dari”.',
            'Afiliasi tampil di halaman Kontak dan footer jika nama, website, serta logo tersedia. Nama dan logo juga dipakai pada tampilan riwayat penampilan member.',
          ])}
          <div className="grid gap-3 sm:grid-cols-2">
            {renderField(['affiliation_name', 'Nama Organisasi Afiliasi', 'text'])}
            {renderField(['affiliation_website', 'Website Afiliasi', 'text'])}
            <div className="sm:col-span-2">{renderField(['affiliation_logo_url', 'URL Logo Afiliasi', 'text'])}</div>
          </div>
        </section>

        {editing && <div className="xl:col-span-2">
          <button type="submit" disabled={saving} className="btn-primary w-full sm:w-auto">{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</button>
        </div>}
      </form>
      <Modal
        open={Boolean(info)}
        onClose={() => setInfo(null)}
        title={`Apa yang berubah pada ${info?.title ?? 'pengaturan ini'}?`}
        titleEyebrow="Informasi Pengaturan"
        size="lg"
        panelClassName="!max-w-xl"
      >
        {info && (
          <div className="space-y-4">
            <p className="text-sm leading-6 text-slate-600">{info.description}</p>
            <div className="grid grid-cols-1 gap-2">
              {info.locations.map((location, index) => (
                <div key={location} className="rounded-lg border border-blue-100 bg-blue-50/60 px-3 py-2">
                  <div className="flex items-center gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-700 text-[10px] font-extrabold text-white">{index + 1}</span>
                    <p className="min-w-0 text-xs font-medium leading-snug text-slate-700 sm:text-sm">{location}</p>
                  </div>
                </div>
              ))}
            </div>
            <p className="rounded-lg border border-blue-100 bg-blue-50/60 px-3 py-2 text-[10px] font-medium leading-snug text-slate-600 sm:text-xs">Perubahan diterapkan setelah disimpan. Beberapa halaman yang sudah terbuka mungkin perlu dimuat ulang.</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
