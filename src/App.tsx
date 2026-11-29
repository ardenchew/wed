import { lazy, Suspense, useCallback, useState, useLayoutEffect, useRef } from 'react';
import { HashRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router';
import { FreshLoadSplash } from './components/FreshLoadSplash';
import { EventsProvider } from './context/EventsProvider';
import { RsvpProvider } from './context/RsvpProvider';
import { UserProvider } from './context/UserProvider';
import { openEnvelope, wantsEnvelopeOpen } from './hooks/useEnvelopeState';
import { wantsRsvp } from './hooks/useOpenRsvp';
import { useRsvp } from './hooks/useRsvp';
import { useUser } from './hooks/useUser';
import Landing from './pages/Landing';
import Home from './pages/Home';
import HomeV2 from './pages/HomeV2';
import Schedule from './pages/Schedule';
import Admin from './pages/Admin';
import Gifts from './pages/Gifts';
import { ADMIN_PATH, GIFTS_PATH, HOME_PATH, HOME_V2_PATH } from './config/nav';
import SplashPreview from './pages/SplashPreview';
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

function isSplashPreviewHash() {
  if (typeof window === 'undefined') return false;
  const { hash } = window.location;
  return hash === '#/splash' || hash.startsWith('#/splash?') || hash.startsWith('#/splash/');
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
  const [navigationSplashActive, setNavigationSplashActive] = useState(false);
  /** `null` until the first route settles, so the initial render never plays the splash twice. */
  const previousPathnameRef = useRef<string | null>(null);
  const location = useLocation();
  const { pathname } = location;
  const navigate = useNavigate();
  const { openRsvp } = useRsvp();
  const { user } = useUser();

  /**
   * An RSVP click elsewhere navigates here with `{ openRsvp: true }` (see useOpenRsvp). The modal
   * is a top-layer <dialog>, so it would sit above the navigation splash — open it only once the
   * splash has finished, then drop the state so Back/refresh don't reopen it. The menu's Welcome
   * does the same with `{ openEnvelope: true }` (see useEnvelopeState), so the envelope's opening
   * plays once Home is visible rather than behind the splash.
   */
  const pendingRsvpRef = useRef(false);
  const pendingEnvelopeRef = useRef(false);
  const openPending = useCallback(() => {
    if (!pendingRsvpRef.current && !pendingEnvelopeRef.current) return;
    if (pendingRsvpRef.current) openRsvp();
    // Home's envelope is keyed by the guest's slug.
    if (pendingEnvelopeRef.current) openEnvelope(user?.slug ?? '');
    pendingRsvpRef.current = false;
    pendingEnvelopeRef.current = false;
    navigate(pathname, { replace: true, state: null });
  }, [openRsvp, user, navigate, pathname]);

  // A layout effect, so the splash covers the new page before its first paint (no flash of it).
  useLayoutEffect(() => {
    const previousPathname = previousPathnameRef.current;
    previousPathnameRef.current = pathname;
    if (wantsRsvp(location.state)) pendingRsvpRef.current = true;
    if (wantsEnvelopeOpen(location.state)) pendingEnvelopeRef.current = true;

    // Compare pathnames rather than the location object: re-navigating to the route you are
    // already on pushes a new history entry (and a new location key) without changing the page.
    // Sign-in fades this same splash in over Landing first, so going into Home it simply fades out.
    const playSplash = previousPathname !== null && previousPathname !== pathname;

    if (playSplash) {
      // Arriving to RSVP: start Schedule at the top (the browser keeps the previous page's scroll).
      if (pendingRsvpRef.current) window.scrollTo(0, 0);
      setNavigationSplashActive(true);
    } else {
      openPending();
    }
  }, [pathname, location.state, openPending]);

  const handleNavigationSplashComplete = useCallback(() => {
    setNavigationSplashActive(false);
    openPending();
  }, [openPending]);

  return (
    <>
      {navigationSplashActive && (
        <FreshLoadSplash onComplete={handleNavigationSplashComplete} />
      )}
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
        <Route path="/splash" element={<SplashPreview />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}

function App() {
  const [splashDone, setSplashDone] = useState(isSplashPreviewHash);
  const handleSplashComplete = useCallback(() => setSplashDone(true), []);

  return (
    <UserProvider>
      <EventsProvider>
        <RsvpProvider>
          <HashRouter>
            {!splashDone && <FreshLoadSplash onComplete={handleSplashComplete} />}
            <AppRoutes />
            <AdminStyleTuner />
          </HashRouter>
        </RsvpProvider>
      </EventsProvider>
    </UserProvider>
  );
}

export default App;
