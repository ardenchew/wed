import { lazy, Suspense, useCallback, useLayoutEffect, useRef } from 'react';
import { HashRouter, Routes, Route, Navigate, useLocation, useNavigate, useNavigationType } from 'react-router';
import { EventsProvider } from './context/EventsProvider';
import { RsvpProvider } from './context/RsvpProvider';
import { UserProvider } from './context/UserProvider';
import { wantsRsvp } from './hooks/useOpenRsvp';
import { useRsvp } from './hooks/useRsvp';
import { useUser } from './hooks/useUser';
import Landing from './pages/Landing';
import Home from './pages/Home';
import HomeV2 from './pages/HomeV2';
import Schedule from './pages/Schedule';
import Admin from './pages/Admin';
import Gifts from './pages/Gifts';
import EnvelopeParts from './pages/EnvelopeParts';
import { ADMIN_PATH, GIFTS_PATH, HOME_PATH, HOME_V2_PATH } from './config/nav';
import './styles/index.css';

/** Palette and font tuner for admins. Its own chunk, so guests never download it. */
const StyleTuner = lazy(() => import('./components/StyleTuner'));

function AdminStyleTuner() {
  const { user } = useUser();
  if (!user?.isAdmin) return null;
  return (
    <Suspense fallback={null}>
      <StyleTuner />
    </Suspense>
  );
}

function ProtectedRoute({ children }: { children: React.ReactElement }) {
  const { user } = useUser();
  
  if (!user) {
    return <Navigate to="/" replace />;
  }
  
  return children;
}

/** Signed-in admins only; everyone else is sent to Home. The API enforces this too. */
function AdminRoute({ children }: { children: React.ReactElement }) {
  const { user } = useUser();
  if (!user) return <Navigate to="/" replace />;
  if (!user.isAdmin) return <Navigate to="/home" replace />;
  return children;
}

function AppRoutes() {
  const previousPathnameRef = useRef<string | null>(null);
  const location = useLocation();
  const { pathname } = location;
  const navigationType = useNavigationType();
  const navigate = useNavigate();
  const { openRsvp } = useRsvp();

  /**
   * An RSVP click elsewhere navigates here with `{ openRsvp: true }` (see useOpenRsvp). Open it on
   * arrival, then drop the state so Back/refresh don't reopen it.
   */
  const pendingRsvpRef = useRef(false);
  const openPending = useCallback(() => {
    if (!pendingRsvpRef.current) return;
    openRsvp();
    pendingRsvpRef.current = false;
    navigate(pathname, { replace: true, state: null });
  }, [openRsvp, navigate, pathname]);

  useLayoutEffect(() => {
    const previousPathname = previousPathnameRef.current;
    previousPathnameRef.current = pathname;
    if (wantsRsvp(location.state)) pendingRsvpRef.current = true;

    // A link to another page starts it at the top: the browser would keep the previous page's
    // scroll. Not Back/Forward, and not a link that scrolls to a section once it's there.
    const toSection = Boolean((location.state as { scrollTargetId?: string } | null)?.scrollTargetId);
    if (previousPathname !== pathname && navigationType !== 'POP' && !toSection) {
      window.scrollTo(0, 0);
    }
    openPending();
  }, [pathname, location.state, navigationType, openPending]);

  return (
    <>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route
          path={HOME_PATH}
          element={
            <ProtectedRoute>
              <Home />
            </ProtectedRoute>
          }
        />
        <Route
          path={HOME_V2_PATH}
          element={
            <ProtectedRoute>
              <HomeV2 />
            </ProtectedRoute>
          }
        />
        <Route
          path="/schedule"
          element={
            <ProtectedRoute>
              <Schedule />
            </ProtectedRoute>
          }
        />
        <Route
          path={GIFTS_PATH}
          element={
            <ProtectedRoute>
              <Gifts />
            </ProtectedRoute>
          }
        />
        <Route
          path={ADMIN_PATH}
          element={
            <AdminRoute>
              <Admin />
            </AdminRoute>
          }
        />
        {/* A mock page of the welcome envelope's pieces, for review; not in the menu. */}
        <Route
          path="/envelope-parts"
          element={
            <ProtectedRoute>
              <EnvelopeParts />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}

function App() {
  return (
    <UserProvider>
      <EventsProvider>
        <RsvpProvider>
          <HashRouter>
            <AppRoutes />
            <AdminStyleTuner />
          </HashRouter>
        </RsvpProvider>
      </EventsProvider>
    </UserProvider>
  );
}

export default App;
