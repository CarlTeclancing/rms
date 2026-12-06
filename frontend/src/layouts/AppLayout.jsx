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
  Star,
  Users
} from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { ErrorBoundary } from '../components/ErrorBoundary.jsx';
import { useSettings } from '../context/SettingsContext.jsx';

const navItems = [
  { to: '/admin', label: 'Dashboard', icon: Home, permissions: ['dashboard:read'] },
  { to: '/sales', label: 'Sales', icon: ShoppingCart, permissions: ['sales:read', 'sales:write'] },
  { to: '/online-orders', label: 'Orders', icon: ShoppingBag, permissions: ['sales:read'] },
  { to: '/history', label: 'History', icon: History, permissions: ['sales:read', 'reports:read'] },
  { to: '/debtors', label: 'Debtors', icon: CircleDollarSign, permissions: ['debtors:read', 'debtors:write'] },
  { to: '/stock', label: 'Stock', icon: Boxes, permissions: ['stock:write'] },
  { to: '/expenses', label: 'Expenses', icon: ReceiptText, permissions: ['expenses:read', 'expenses:write'] },
  { to: '/menu', label: 'Menu', icon: ChefHat, permissions: ['menu:write'] },
  { to: '/reviews', label: 'Reviews', icon: Star, permissions: ['menu:write'] },
  { to: '/reports', label: 'Reports', icon: BarChart3, permissions: ['reports:read'] },
  { to: '/business-intelligence', label: 'BI', icon: LineChart, permissions: ['reports:read'] },
  { to: '/promotions', label: 'Promotions', icon: Megaphone, permissions: ['promotions:read', 'promotions:write'] },
  { to: '/marketing', label: 'Marketing', icon: LineChart, permissions: ['marketing:read', 'marketing:write'] },
  { to: '/users', label: 'Users', icon: Users, permissions: ['users:write'] },
  { to: '/settings', label: 'Settings', icon: Settings, permissions: ['users:write'] }
];

const chopasapLogo = '/chopasap-logo.png';

function NavItem({ item, mobile = false }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      className={({ isActive }) =>
        clsx(
          'flex items-center gap-3 rounded-xl text-sm font-extrabold transition',
          mobile ? 'h-14 flex-1 flex-col justify-center gap-1 px-1 text-xs' : 'px-3 py-2.5',
          isActive
            ? 'bg-brand-500 text-white shadow-brand'
            : 'text-brand-purple hover:bg-lavender hover:text-brand-purple'
        )
      }
    >
      <Icon size={mobile ? 20 : 19} />
      <span>{item.label}</span>
    </NavLink>
  );
}

export function AppLayout() {
  const { user, logout } = useAuth();
  const { settings } = useSettings();
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const userPermissions = Array.isArray(user?.role?.permissions) ? user.role.permissions : [];
  const visibleNavItems = navItems.filter((item) => item.permissions.some((permission) => userPermissions.includes(permission)));
  const primaryMobileItems = visibleNavItems.slice(0, 4);
  const sidebarWidth = collapsed ? 'lg:ml-24' : 'lg:ml-72';

  const renderDesktopNav = () => (
    <nav className="mt-8 space-y-1">
      {visibleNavItems.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            title={collapsed ? item.label : undefined}
            className={({ isActive }) =>
              clsx(
                'flex items-center rounded-xl text-sm font-extrabold transition',
                collapsed ? 'h-11 justify-center px-0' : 'gap-3 px-3 py-2.5',
                isActive ? 'bg-brand-500 text-white shadow-brand' : 'text-brand-purple hover:bg-lavender hover:text-brand-purple'
              )
            }
          >
            <Icon size={20} />
            {!collapsed ? <span>{item.label}</span> : null}
          </NavLink>
        );
      })}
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
            {renderDesktopNav()}
          </div>

          <div className={clsx('mt-4 shrink-0 rounded-xl border border-line bg-lavender p-3', collapsed ? 'px-2 text-center' : '')}>
            {!collapsed ? (
              <>
                <p className="text-sm font-black">{user?.name}</p>
                <p className="truncate text-xs text-stone-500">{user?.email}</p>
              </>
            ) : null}
            <button className={clsx('mt-3 flex items-center gap-2 text-sm font-black text-brand-500', collapsed ? 'mx-auto mt-0 justify-center' : '')} onClick={logout} title="Logout">
              <LogOut size={16} /> {!collapsed ? 'Logout' : null}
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
      <aside className={clsx('fixed inset-y-0 left-0 z-50 w-80 max-w-[86vw] border-r border-line overflow-y-auto bg-white p-5 pb-24 shadow-2xl transition-transform lg:hidden', drawerOpen ? 'translate-x-0' : '-translate-x-full invisible')}>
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
        <nav className="mt-8 grid gap-2">
          {visibleNavItems.map((item) => (
            <div key={item.to} onClick={() => setDrawerOpen(false)}>
              <NavItem item={item} />
            </div>
          ))}
        </nav>
      </aside>

      <main className={clsx('pb-24 transition-[margin] duration-200 lg:pb-0', sidebarWidth)}>
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-line bg-white/90 px-4 backdrop-blur lg:px-8">
          <div className="flex items-center gap-3">
            <button className="btn-secondary h-11 w-11 p-0 lg:hidden" onClick={() => setDrawerOpen(true)} aria-label="Open navigation">
              <MenuIcon size={18} />
            </button>
            <img className="h-9 w-9 rounded-xl object-cover lg:hidden" src={chopasapLogo} alt="ChopASAP" />
            <div>
              <p className="text-xs font-black uppercase tracking-normal text-brand-700">CHOP ASAP</p>
              <p className="font-semibold text-brand-purple">{settings.restaurantName}</p>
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

      <nav className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-5 border-t border-line bg-white px-2 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(45,0,80,0.06)] lg:hidden">
        {primaryMobileItems.map((item) => (
          <NavItem key={item.to} item={item} mobile />
        ))}
        <button className="flex h-14 flex-1 flex-col items-center justify-center gap-1 px-1 text-[11px] font-extrabold text-brand-purple transition hover:text-brand-500" onClick={() => setDrawerOpen(true)}>
          <MenuIcon size={20} />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}
