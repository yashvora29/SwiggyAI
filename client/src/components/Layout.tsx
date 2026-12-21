import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useOutlet } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, CalendarDays, Compass, Gift, House, Menu, ScanSearch, ShoppingBag, Sparkles, UserRound, UsersRound, Wallet } from 'lucide-react';
import type { Diet } from '../../../shared/types.ts';
import { dietLabel } from '../../../shared/labels.ts';
import { useApi } from '../hooks/useApi.ts';
import { useStudent } from '../hooks/useStudent.tsx';
import { cx } from '../lib/format.ts';
import { DetailsProvider } from './food.tsx';
import { Failed, Modal, Skeleton } from './ui.tsx';

const NAV = [
  { to: '/', label: 'Home', short: 'Home', icon: House },
  { to: '/assistant', label: 'AI Food Assistant', short: 'Ask AI', icon: Sparkles },
  { to: '/explore', label: 'Explore Food', short: 'Explore', icon: Compass },
  { to: '/budget', label: 'My Budget', short: 'Budget', icon: Wallet },
  { to: '/events', label: 'Campus Events', short: 'Events', icon: CalendarDays },
  { to: '/transparency', label: 'Food Transparency', short: 'Ingredients', icon: ScanSearch },
  { to: '/profile', label: 'My Profile', short: 'Profile', icon: UserRound },
];
const MORE = [...NAV.slice(4), { to: '/groups', label: 'Group Orders', short: 'Groups', icon: UsersRound }, { to: '/rewards', label: 'Student Rewards', short: 'Rewards', icon: Gift }];

const Logo = () => (
  <span className="flex items-center gap-2.5">
    <img src="/icon.svg" alt="" className="size-9" />
    <span className="leading-none">
      <span className="block text-xs font-semibold text-brand-ink">Swiggy</span>
      <span className="block text-lg font-extrabold tracking-tight whitespace-nowrap">CampusBite AI</span>
    </span>
  </span>
);

const Count = ({ n }: { n: number }) => <span aria-hidden className="absolute top-0.5 right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-ink px-1 text-xs font-bold text-white">{n}</span>;

/** A button with a panel under it. Closes on Escape, outside click or navigation. */
function Popover({ label, button, children, badge }: { label: string; button: ReactNode; children: ReactNode; badge?: number }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div ref={box} className="sm:relative">
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label={badge ? `${label}, ${badge} new` : label} className="relative grid size-11 place-items-center rounded-xl hover:bg-wash">
        {button}{!!badge && <Count n={badge} />}
      </button>
      {open && <div className="absolute top-full right-4 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-line bg-card p-2 shadow-xl sm:right-0">{children}</div>}
    </div>
  );
}

const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');
export const Avatar = ({ name, className }: { name: string; className?: string }) => (
  <span aria-hidden className={cx('grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold text-brand-ink', className ?? 'bg-tint')}>{initials(name)}</span>
);

function StudentPicker() {
  const { studentId, switchTo } = useStudent();
  const { data } = useApi<{ id: string; name: string; diet: Diet }[]>('/students');
  return (
    <div role="group" aria-label="Demo students">
      {(data ?? []).map((s) => (
        <button
          key={s.id} aria-pressed={s.id === studentId} onClick={() => s.id !== studentId && switchTo(s.id)}
          className={cx('flex w-full items-center gap-3 rounded-xl p-2.5 text-left', s.id === studentId ? 'bg-tint' : 'hover:bg-wash')}
        >
          <Avatar name={s.name} className={s.id === studentId ? 'bg-card' : 'bg-tint'} />
          <span className="min-w-0"><span className="block font-semibold">{s.name}</span><span className="block truncate text-sm text-soft">{dietLabel(s.diet)}</span></span>
        </button>
      ))}
    </div>
  );
}

function Header() {
  const { me, save } = useStudent();
  const notes = me?.notifications ?? [];
  const unread = notes.filter((n) => !n.read);
  const read = (ids: string[]) => save('POST', '/me/notifications/read', { ids });
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-card">
      <div className="relative mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
        <Link to="/" aria-label="Swiggy CampusBite AI, home"><Logo /></Link>
        <nav aria-label="Main" className="mx-auto hidden items-center xl:flex">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => cx('rounded-lg px-2.5 py-2 text-[14.5px] font-semibold whitespace-nowrap', isActive ? 'bg-tint text-brand-ink' : 'text-soft hover:text-ink')}>{n.label}</NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center xl:ml-0">
          <Popover label="Notifications" badge={unread.length} button={<Bell className="size-5" />}>
            <div className="flex items-center justify-between px-2.5 py-1.5">
              <h2 className="font-bold">Notifications</h2>
              {unread.length > 0 && <button className="rounded-lg px-2 py-1 text-sm font-semibold text-brand-ink hover:bg-tint" onClick={() => read(unread.map((n) => n.id))}>Mark all read</button>}
            </div>
            {notes.length === 0 && <p className="px-2.5 pb-3 text-sm text-soft">Nothing new. Budget alerts and campus events show up here.</p>}
            {notes.map((n) => (
              <Link key={n.id} to={n.link} onClick={() => { if (!n.read) void read([n.id]); }} className="flex gap-2.5 rounded-xl p-2.5 hover:bg-wash">
                <span className={cx('mt-2 size-2 shrink-0 rounded-full', n.read ? 'bg-line' : 'bg-brand')} />
                <span><span className="block text-[15px] font-semibold">{n.title}{!n.read && <span className="sr-only"> (new)</span>}</span><span className="block text-sm text-soft">{n.body}</span></span>
              </Link>
            ))}
          </Popover>
          <Link to="/cart" aria-label={`Cart, ${me?.cart.itemCount ?? 0} items`} className="relative grid size-11 place-items-center rounded-xl hover:bg-wash">
            <ShoppingBag className="size-5" />{!!me?.cart.itemCount && <Count n={me.cart.itemCount} />}
          </Link>
          <Popover label="Account" button={<Avatar name={me?.student.name ?? ''} />}>
            <p className="px-2.5 pt-1.5 pb-2 text-sm text-soft">Switch demo student. There is no sign-in in this prototype.</p>
            <StudentPicker />
            <div className="mt-2 grid grid-cols-2 gap-1 border-t border-line pt-2">
              <Link to="/profile" className="rounded-xl p-2.5 text-[15px] font-semibold hover:bg-wash">My Profile</Link>
              <Link to="/rewards" className="rounded-xl p-2.5 text-[15px] font-semibold hover:bg-wash">{me ? `${me.rewards.balance} points` : 'Rewards'}</Link>
            </div>
          </Popover>
        </div>
      </div>
    </header>
  );
}

function BottomNav() {
  const [more, setMore] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setMore(false), [pathname]);
  const item = 'flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold';
  return (
    <>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-card pb-[env(safe-area-inset-bottom)] xl:hidden">
        {NAV.slice(0, 4).map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => cx(item, isActive ? 'text-brand-ink' : 'text-soft')}><n.icon className="size-5" />{n.short}</NavLink>
        ))}
        <button onClick={() => setMore(true)} className={cx(item, MORE.some((m) => pathname.startsWith(m.to)) ? 'text-brand-ink' : 'text-soft')}><Menu className="size-5" />More</button>
      </nav>
      <Modal open={more} onClose={() => setMore(false)} title="More">
        <nav aria-label="More" className="grid gap-1">
          {MORE.map((n) => <Link key={n.to} to={n.to} className="flex min-h-12 items-center gap-3 rounded-xl px-3 font-semibold hover:bg-wash"><n.icon className="size-5 text-brand-ink" />{n.label}</Link>)}
        </nav>
      </Modal>
    </>
  );
}

export function Layout() {
  const { me, error, reload } = useStudent();
  const location = useLocation();
  const outlet = useOutlet();
  const main = useRef<HTMLElement>(null);
  const lastPath = useRef(location.pathname);
  useEffect(() => {
    if (lastPath.current === location.pathname) return;
    lastPath.current = location.pathname;
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true }); // start keyboard and screen-reader users at the new page
  }, [location.pathname]);
  return (
    <DetailsProvider>
      <a href="#main" className="sr-only z-50 rounded-lg bg-ink px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to content</a>
      <Header />
      <main id="main" ref={main} tabIndex={-1} className="mx-auto min-h-[70vh] max-w-7xl px-4 pt-6 pb-12 outline-none sm:px-6 sm:pt-8">
        {error ? <Failed message={error} retry={reload} /> : !me ? (
          <div role="status" aria-label="Loading" className="grid gap-4 lg:grid-cols-2"><Skeleton className="h-80" /><Skeleton className="h-80" /><Skeleton className="h-48 lg:col-span-2" /></div>
        ) : (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={`${me.student.id}${location.pathname}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
              <Suspense fallback={<Skeleton className="h-80" />}>{outlet}</Suspense>
            </motion.div>
          </AnimatePresence>
        )}
      </main>
      <footer className="border-t border-line bg-card pb-20 xl:pb-0">
        <div className="mx-auto grid max-w-7xl gap-4 px-4 py-8 text-sm text-soft sm:px-6 md:grid-cols-[auto_1fr] md:gap-12">
          <div><Logo /><p className="mt-3 font-medium text-ink">Eat what you love. Spend what you can.</p></div>
          <p className="max-w-2xl md:justify-self-end">
            A prototype for Swiggy Food for Thought 2.0. Every dish is vegetarian. Restaurants, prices, ingredients, offers and events are simulated. Orders are not sent anywhere and no payment is taken.
            Food photos are from Wikimedia Commons; <Link to="/credits" className="font-semibold text-brand-ink hover:underline">see photo credits</Link>.
          </p>
        </div>
      </footer>
      <BottomNav />
    </DetailsProvider>
  );
}
