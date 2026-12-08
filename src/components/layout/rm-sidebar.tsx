'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ComponentType } from 'react';
import { ShieldCheck,
  LayoutDashboard,
  GitBranch,
  Users,
  UserPlus,
  UserCheck,
  ClipboardCheck,
  Car,
  GraduationCap,
  Video,
  FileText,
  MapPin,
  Clock,
  Calendar,
  AlertTriangle,
  PauseCircle,
  XCircle,
  TrendingUp,
  BarChart3,
  Settings,
  Lock,
  HelpCircle,
  Inbox,
  HeartPulse,
  Navigation,
  Gauge,
  CheckCircle2,
  ClipboardList,
  Wallet,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useSeriesCatalog } from '@/lib/series';
import { CollapseButton, EASE, SectionHeading, foldGap, foldLabel } from './sidebar-collapse';

type NavItem = {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
};

const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: 'Overview',
    items: [
      { href: '/rm/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { href: '/rm/snapshot', label: 'Staff Snapshot', icon: Gauge },
    ],
  },
  {
    section: 'Pipeline',
    items: [
      { href: '/rm/pipeline', label: 'Kanban Board', icon: GitBranch },
      { href: '/rm/intake', label: 'S1 Intake', icon: UserPlus },
      { href: '/rm/leads', label: 'New Leads', icon: UserCheck },
      { href: '/rm/staff', label: 'Staff List', icon: Users },
      { href: '/rm/holds', label: 'Stages on Hold', icon: Lock },
      { href: '/rm/deferred', label: 'Deferred', icon: PauseCircle },
      { href: '/rm/terminal', label: 'Terminal', icon: XCircle },
    ],
  },
  {
    section: 'Workflows',
    items: [
      { href: '/rm/verification', label: 'Verification', icon: ClipboardCheck },
      { href: '/rm/assessment', label: 'Driver Assessment', icon: Car },
      { href: '/rm/video', label: 'Video Queue', icon: Video },
      { href: '/rm/agreements', label: 'Agreements', icon: FileText },
    ],
  },
  {
    section: 'Deployment',
    items: [
      { href: '/rm/requests', label: 'Staff Requests', icon: Inbox },
      { href: '/rm/care', label: 'Daily Care', icon: HeartPulse },
      { href: '/rm/care/review', label: 'Proof Review', icon: ShieldCheck },
      { href: '/rm/checkins', label: 'Check-ins Map', icon: Navigation },
      { href: '/rm/placements', label: 'Placements', icon: MapPin },
      { href: '/rm/trials', label: 'Trial Monitor', icon: Clock },
      { href: '/rm/shifts', label: 'Shift Logs', icon: Calendar },
      { href: '/rm/upgrades', label: 'Upgrade Tracker', icon: TrendingUp },
    ],
  },
  {
    section: 'Operations',
    items: [
      { href: '/rm/attendance', label: 'Attendance', icon: Calendar },
      { href: '/rm/attendance-approvals', label: 'Attendance approvals', icon: CheckCircle2 },
      { href: '/rm/muster-rolls', label: 'Muster roll', icon: ClipboardList },
      { href: '/rm/staff-pay', label: 'Staff Pay', icon: Wallet },
      { href: '/rm/incidents', label: 'Incidents', icon: AlertTriangle },
      { href: '/rm/reports', label: 'Reports', icon: BarChart3 },
    ],
  },
  {
    section: 'System',
    items: [
      { href: '/rm/settings', label: 'Profile Settings', icon: Settings },
      { href: '/rm/help', label: 'Help Center', icon: HelpCircle },
    ],
  },
];


interface RmSidebarProps {
  open?: boolean;
  onClose?: () => void;
  /** Desktop only: icons without labels. */
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function RmSidebar({ open = false, onClose, collapsed = false, onToggleCollapse }: RmSidebarProps) {
  const pathname = usePathname();
  // The Driver practical test is Stage 2.5, which runs only while the Driver series does.
  const { stage25Enabled } = useSeriesCatalog();

  return (
    <aside
      className={cn(
        'z-50 flex h-full w-[min(260px,85vw)] shrink-0 flex-col overflow-x-hidden border-r border-white/10 bg-[#0c1018]',
        'transition-[transform,width] duration-300 will-change-[width] motion-reduce:transition-none',
        EASE,
        'fixed inset-y-0 left-0 lg:relative lg:z-40 lg:translate-x-0',
        collapsed ? 'lg:w-[64px]' : 'lg:w-[260px]',
        open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
      )}
    >
      <MotionHeader onClose={onClose} collapsed={collapsed} onToggleCollapse={onToggleCollapse} />
      <nav className="scrollbar-hide flex-1 space-y-5 overflow-y-auto overflow-x-hidden px-3 pb-4">
        {NAV.map((group) => (
          <div key={group.section}>
            <SectionHeading collapsed={collapsed} className="mb-2 text-slate-600">
              {group.section}
            </SectionHeading>
            <NavGroup
              items={group.items.filter((i) => i.href !== '/rm/assessment' || stage25Enabled)}
              pathname={pathname}
              onNavigate={onClose}
              collapsed={collapsed}
            />
          </div>
        ))}
      </nav>
      {/* Who is signed in, and Logout, live in the top bar's profile menu. */}
    </aside>
  );
}

function MotionHeader({
  onClose,
  collapsed,
  onToggleCollapse,
}: {
  onClose?: () => void;
  collapsed: boolean;
  onToggleCollapse?: () => void;
}) {
  return (
    <div
      className={cn(
        'flex items-start justify-between border-b border-white/5 py-4 transition-[padding] duration-300 motion-reduce:transition-none sm:py-5',
        EASE,
        collapsed ? 'px-4 sm:px-5 lg:px-4' : 'px-4 sm:px-5',
      )}
    >
      <Link href="/rm/dashboard" className={foldLabel(collapsed, 'block')} onClick={onClose}>
        <span className="font-syne text-lg font-bold tracking-tight text-white sm:text-xl">
          Home<span className="text-[#FF5A1F]">Genny</span>
        </span>
      </Link>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close navigation menu"
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white lg:hidden"
      >
        <X className="h-4 w-4" />
      </button>
      {onToggleCollapse && <CollapseButton collapsed={collapsed} onToggle={onToggleCollapse} />}
    </div>
  );
}

function NavGroup({
  items,
  pathname,
  onNavigate,
  collapsed,
}: {
  items: NavItem[];
  pathname: string;
  onNavigate?: () => void;
  collapsed: boolean;
}) {
  return (
    <div className="space-y-0.5">
      {items.map((item) => {
        const under = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
        // A more specific sibling (Proof Review under Daily Care) takes the highlight.
        const active = under(item.href) && !items.some((o) => o.href !== item.href && o.href.startsWith(`${item.href}/`) && under(o.href));
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            title={collapsed ? item.label : undefined}
            aria-label={collapsed ? item.label : undefined}
            className={cn(
              'flex items-center rounded-lg px-3 py-2 text-sm font-medium transition-colors',
              foldGap(collapsed),
              active
                ? 'bg-[#FF5A1F]/15 text-[#FF8A50]'
                : 'text-slate-400 hover:bg-white/5 hover:text-slate-200',
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className={foldLabel(collapsed)}>{item.label}</span>
          </Link>
        );
      })}
    </div>
  );
}
