import clsx from 'clsx';
import {
  BarChart3,
  Boxes,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  History,
  LineChart,
  Home,
  LogOut,
  Menu as MenuIcon,
  Megaphone,
  ReceiptText,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Ticket,
  Star,
  Users
} from 'lucide-react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { ErrorBoundary } from '../components/ErrorBoundary.jsx';
import { useSettings } from '../context/SettingsContext.jsx';

const navItems = [
  { to: '/admin', label: 'Dashboard', icon: Home, permissions: ['dashboard:read'] },
  { to: '/sales', label: 'Sales', icon: ShoppingCart, permissions: ['sales:read', 'sales:write'] },
  { to: '/online-orders', label: 'Orders', icon: ShoppingBag, permissions: ['sales:read'] },
  { to: '/choppass', label: 'ChopPass', icon: Ticket, permissions: ['sales:read'] },
  { to: '/history', label: 'Sales history', icon: History, permissions: ['sales:read', 'reports:read'] },
  { to: '/debtors', label: 'Unpaid balances', icon: CircleDollarSign, permissions: ['debtors:read', 'debtors:write'] },
  { to: '/stock', label: 'Inventory', icon: Boxes, permissions: ['stock:write'] },
  { to: '/expenses', label: 'Expenses', icon: ReceiptText, permissions: ['expenses:read', 'expenses:write'] },
  { to: '/menu', label: 'Food menu', icon: ChefHat, permissions: ['menu:write'] },
  { to: '/reviews', label: 'Customer reviews', icon: Star, permissions: ['menu:write'] },
  { to: '/reports', label: 'Reports', icon: BarChart3, permissions: ['reports:read'] },
  { to: '/business-intelligence', label: 'Business insights', icon: LineChart, permissions: ['reports:read'] },
  { to: '/promotions', label: 'Promotions', icon: Megaphone, permissions: ['promotions:read', 'promotions:write'] },
  { to: '/marketing', label: 'Marketing', icon: LineChart, permissions: ['marketing:read', 'marketing:write'] },
  { to: '/users', label: 'Accounts & access', icon: Users, permissions: ['users:write'] },
  { to: '/settings', label: 'Settings', icon: Settings, permissions: ['users:write'] }
];

const navGroups = [
  { label: 'Daily operations', paths: ['/admin', '/sales', '/online-orders', '/choppass', '/history'] },
  { label: 'Kitchen', paths: ['/menu', '/stock'] },
  { label: 'Finance', paths: ['/debtors', '/expenses', '/reports', '/business-intelligence'] },
  { label: 'Customers', paths: ['/reviews', '/promotions', '/marketing'] },
  { label: 'Administration', paths: ['/users', '/settings'] }
];
const mobileShortcuts = [
  { to: '/admin', label: 'Home' },
  { to: '/sales', label: 'Sales' },
  { to: '/online-orders', label: 'Orders' },
  { to: '/reports', label: 'Reports' }
];

const chopasapLogo = '/chopasap-logo.png';

function NavItem({ item, mobile = false, collapsed = false, onClick }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.to === '/admin'}
      onClick={onClick}
      aria-label={item.label}
      title={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        clsx(
          'flex min-h-11 items-center gap-3 rounded-xl text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500',
          mobile ? 'h-14 min-w-0 flex-1 flex-col justify-center gap-1 px-1 text-xs' : collapsed ? 'justify-center px-0 py-2.5' : 'px-3 py-2.5',
          isActive
            ? 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100'
            : 'text-brand-purple hover:bg-lavender hover:text-brand-purple'
        )
      }
    >
      <Icon size={mobile ? 20 : 19} className="shrink-0" aria-hidden="true" />
      {!collapsed && <span className="truncate">{item.label}</span>}
    </NavLink>
  );
}

export function AppLayout() {
  const { user, logout } = useAuth();
  const { settings } = useSettings();
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerRef = useRef(null);
  const { pathname } = useLocation();
  const userPermissions = Array.isArray(user?.role?.permissions) ? user.role.permissions : [];
  const visibleNavItems = navItems.filter((item) => item.permissions.some((permission) => userPermissions.includes(permission)));
  const visibleGroups = navGroups.map(group => ({ ...group, items: group.paths.map(path => visibleNavItems.find(item => item.to === path)).filter(Boolean) })).filter(group => group.items.length);
  const primaryMobileItems = mobileShortcuts.flatMap(shortcut => {
    const item = visibleNavItems.find(item => item.to === shortcut.to);
    return item ? [{ ...item, label: shortcut.label }] : [];
  });
  const currentItem = visibleNavItems.find(item => item.to === pathname);
  const currentGroup = visibleGroups.find(group => group.items.includes(currentItem));
  const moreActive = !!currentItem && !primaryMobileItems.some(item => item.to === pathname);
  const sidebarWidth = collapsed ? 'lg:ml-24' : 'lg:ml-72';

  useEffect(() => { setDrawerOpen(false); }, [pathname]);
  useEffect(() => {
    if (!drawerOpen) return undefined;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusable = () => [...drawerRef.current.querySelectorAll('a[href], button')];
    focusable()[0]?.focus();
    const onKeyDown = event => {
      if (event.key === 'Escape') setDrawerOpen(false);
      if (event.key !== 'Tab') return;
      const elements = focusable();
      const first = elements[0], last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    const desktop = window.matchMedia('(min-width: 1024px)');
    const onResize = () => { if (desktop.matches) setDrawerOpen(false); };
    desktop.addEventListener('change', onResize);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
      desktop.removeEventListener('change', onResize);
      previousFocus?.focus();
    };
  }, [drawerOpen]);

  const renderGroupedNav = (compact = false, mobile = false) => (
    <nav aria-label={mobile ? 'Admin navigation' : 'Main navigation'} className="mt-6 space-y-5">
      {visibleGroups.map((group, index) => (
        <section key={group.label} aria-label={group.label} className={clsx(compact && index > 0 && 'border-t border-line pt-4')}>
          <h2 className={compact ? 'sr-only' : 'mb-2 px-3 text-[10px] font-bold uppercase tracking-widest text-muted'}>{group.label}</h2>
          <div className="space-y-1">
            {group.items.map(item => <NavItem key={item.to} item={item} collapsed={compact} onClick={mobile ? () => setDrawerOpen(false) : undefined} />)}
          </div>
        </section>
      ))}
    </nav>
  );

  return (
    <div className="admin-shell min-h-screen bg-app">
      <aside className={clsx('fixed inset-y-0 left-0 z-30 hidden border-r border-line bg-white transition-[width] duration-200 lg:block', collapsed ? 'w-24' : 'w-72')}>
        <div className="flex h-full min-h-0 flex-col p-5">
          <div className={clsx('flex shrink-0 items-center', collapsed ? 'justify-center' : 'gap-3')}>
            <div className="grid h-12 w-12 place-items-center overflow-hidden rounded-xl bg-white shadow-sm">
              <img className="h-full w-full object-cover" src={chopasapLogo} alt="ChopASAP" />
            </div>
            {!collapsed ? <div>
              <p className="font-black uppercase tracking-normal text-brand-purple">CHOP ASAP</p>
              <p className="text-xs font-semibold text-muted">{settings.shortName || 'Restaurant module'}</p>
            </div> : null}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto pr-1">
            {renderGroupedNav(collapsed)}
          </div>

          <div className={clsx('mt-4 shrink-0 rounded-xl border border-line bg-lavender p-3', collapsed ? 'px-2 text-center' : '')}>
            {!collapsed ? (
              <>
                <p className="text-sm font-black">{user?.name}</p>
                <p className="truncate text-xs text-stone-500">{user?.email}</p>
              </>
            ) : null}
            <button className={clsx('mt-3 flex items-center gap-2 text-sm font-black text-brand-500', collapsed ? 'mx-auto mt-0 justify-center' : '')} onClick={logout} title="Log out" aria-label="Log out">
              <LogOut size={16} /> {!collapsed ? 'Log out' : null}
            </button>
          </div>
        </div>

        <button
          className="absolute -right-4 top-20 grid h-8 w-8 place-items-center rounded-full border border-line bg-white text-brand-purple shadow-soft hover:text-brand-500"
          onClick={() => setCollapsed((value) => !value)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
        </button>
      </aside>

      {drawerOpen ? <div className="fixed inset-0 z-40 bg-black/35 lg:hidden" onClick={() => setDrawerOpen(false)} /> : null}
      <aside ref={drawerRef} id="admin-navigation-drawer" role="dialog" aria-modal={drawerOpen ? true : undefined} aria-label="Admin navigation" aria-hidden={!drawerOpen} className={clsx('fixed inset-y-0 left-0 z-50 w-80 max-w-[86vw] border-r border-line overflow-y-auto bg-white p-5 pb-24 shadow-2xl transition-transform lg:hidden', drawerOpen ? 'translate-x-0' : '-translate-x-full invisible')}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img className="h-12 w-12 rounded-xl object-cover" src={chopasapLogo} alt="ChopASAP" />
            <div>
              <p className="font-black uppercase tracking-normal text-brand-500">CHOP ASAP</p>
              <p className="text-xs font-semibold text-muted">Admin console</p>
            </div>
          </div>
          <button className="btn-secondary h-9 w-9 p-0" onClick={() => setDrawerOpen(false)} aria-label="Close navigation">
            <ChevronLeft size={17} />
          </button>
        </div>
        {renderGroupedNav(false, true)}
      </aside>

      <main className={clsx('pb-24 transition-[margin] duration-200 lg:pb-0', sidebarWidth)}>
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-line bg-white/90 px-4 backdrop-blur lg:px-8">
          <div className="flex items-center gap-3">
            <button className="btn-secondary h-11 w-11 p-0 lg:hidden" onClick={() => setDrawerOpen(true)} aria-label="Open navigation" aria-expanded={drawerOpen} aria-controls="admin-navigation-drawer">
              <MenuIcon size={18} />
            </button>
            <img className="h-9 w-9 rounded-xl object-cover lg:hidden" src={chopasapLogo} alt="ChopASAP" />
            <div>
              <p className="text-xs font-semibold text-muted">{currentGroup?.label || settings.restaurantName}</p>
              <p className="font-semibold text-brand-purple">{currentItem?.label || 'Dashboard'}</p>
            </div>
          </div>
          <button className="btn-secondary h-11 px-3 lg:hidden" aria-label="Log out" onClick={logout}>
            <LogOut size={16} />
          </button>
        </header>
        <div className="mx-auto max-w-7xl p-4 lg:p-8">
          <ErrorBoundary>
            <Outlet />
          </ErrorBoundary>
        </div>
      </main>

      <nav aria-label="Quick navigation" style={{ gridTemplateColumns: `repeat(${primaryMobileItems.length + 1}, minmax(0, 1fr))` }} className="fixed bottom-0 left-0 right-0 z-30 grid border-t border-line bg-white px-2 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(45,0,80,0.06)] lg:hidden">
        {primaryMobileItems.map((item) => (
          <NavItem key={item.to} item={item} mobile />
        ))}
        <button aria-label="More navigation options" aria-expanded={drawerOpen} aria-controls="admin-navigation-drawer" className={clsx('flex h-14 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 text-xs font-semibold transition hover:bg-lavender focus-visible:outline-brand-500', moreActive ? 'bg-brand-50 text-brand-700' : 'text-brand-purple')} onClick={() => setDrawerOpen(true)}>
          <MenuIcon size={20} />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}
