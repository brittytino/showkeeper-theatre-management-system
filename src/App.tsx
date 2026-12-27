import { lazy, Suspense, type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import { client, useMe, useVenue } from '@/lib/api';
import { Loading, Oops } from '@/components/app/kit';
import Shell from '@/components/app/Shell';
import Home from '@/pages/Home';
import Film from '@/pages/Film';
import Book from '@/pages/Book';
import Ticket from '@/pages/Ticket';
import { Account, Food, Hire, Login, Tickets } from '@/pages/Customer';
import { Button } from '@/components/ui/button';

const Display = lazy(() => import('@/pages/display/Display'));
const Setup = lazy(() => import('@/pages/Setup'));
const Admin = lazy(() => import('@/pages/admin/Routes'));

function Private({ children }: { children: ReactNode }) {
  const { user, loading } = useMe();
  const loc = useLocation();
  if (loading) return <Loading />;
  return user ? children : <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
}
const NotFound = () => <div className="px-4 py-28 text-center"><h1 className="text-7xl font-black">Wrong screen</h1><p className="mt-3 text-lg text-muted-foreground">This page isn’t showing anything.</p><Button asChild className="mt-6"><Link to="/">See what’s on</Link></Button></div>;

function Site() {
  const v = useVenue();
  if (v.error) return <Oops error={v.error} />;
  if (!v.data) return <Loading />;
  if (!v.data.installed) return <Setup />;
  document.title = v.data.settings.venue.name;
  return (
    <Routes>
      <Route path="/admin/*" element={<Admin />} />
      <Route element={<Shell />}>
        <Route index element={<Home />} />
        <Route path="film/:id" element={<Film />} />
        <Route path="book/:showId" element={<Book />} />
        <Route path="food" element={<Food />} />
        <Route path="hire" element={<Hire />} />
        <Route path="login" element={<Login />} />
        <Route path="tickets" element={<Private><Tickets /></Private>} />
        <Route path="ticket/:code" element={<Private><Ticket /></Private>} />
        <Route path="account" element={<Private><Account /></Private>} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
export default function App() {
  return (
    <QueryClientProvider client={client}>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Suspense fallback={<Loading />}>
          <Routes><Route path="/display" element={<Display />} /><Route path="*" element={<Site />} /></Routes>
        </Suspense>
      </BrowserRouter>
      <Toaster position="top-center" toastOptions={{ classNames: { toast: '!bg-foreground !text-background !border-0 !text-base !font-sans' } }} />
    </QueryClientProvider>
  );
}
