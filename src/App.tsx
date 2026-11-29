import { lazy, Suspense, useCallback, useEffect, useState, useLayoutEffect, useRef } from 'react';
import { HashRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router';
import { FreshLoadSplash } from './components/FreshLoadSplash';
import { EventsProvider } from './context/EventsProvider';
import { RsvpProvider } from './context/RsvpProvider';
import { UserProvider } from './context/UserProvider';
import { openEnvelope, wantsEnvelopeOpen } from './hooks/useEnvelopeState';
import { wantsRsvp } from './hooks/useOpenRsvp';
import { useEvents } from './hooks/useEvents';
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
import { endSignInSplash, signInSplashStartedAt } from './utils/signInSplash';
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
  /** When sign-in started the splash that is now covering Home's first load; null otherwise. */
  const [signInSplashStart, setSignInSplashStart] = useState<number | null>(null);
  const previousPathnameRef = useRef<string | null>(null);
  const location = useLocation();
  const { pathname } = location;
  const navigate = useNavigate();
  const { openRsvp } = useRsvp();
  const { user } = useUser();
  const { loading: eventsLoading } = useEvents();
  const [fontsReady, setFontsReady] = useState(false);

  // Landing fades the splash in after a successful sign-in; it stays up on Home until Home's data
  // is ready. Moving between pages otherwise has no splash. Set while rendering the new route
  // (React's pattern for state that follows a changing value), so Home never paints uncovered.
  const [routedPathname, setRoutedPathname] = useState(pathname);
  if (routedPathname !== pathname) {
    setRoutedPathname(pathname);
    const startedAt = signInSplashStartedAt();
    if (pathname === HOME_PATH && startedAt !== null) setSignInSplashStart(startedAt);
  }

  useEffect(() => {
    let cancelled = false;
    document.fonts.ready.then(() => !cancelled && setFontsReady(true));
    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * An RSVP click elsewhere navigates here with `{ openRsvp: true }` (see useOpenRsvp), and the
   * menu's Welcome with `{ openEnvelope: true }` (see useEnvelopeState). Open them on arrival, then
   * drop the state so Back/refresh don't reopen them.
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

  useLayoutEffect(() => {
    const previousPathname = previousPathnameRef.current;
    previousPathnameRef.current = pathname;
    if (wantsRsvp(location.state)) pendingRsvpRef.current = true;
    if (wantsEnvelopeOpen(location.state)) pendingEnvelopeRef.current = true;

    // Behind the sign-in splash, wait for it to lift (see handleSignInSplashComplete).
    if (signInSplashStartedAt() !== null) return;
    // Arriving to RSVP: start Schedule at the top (the browser keeps the previous page's scroll).
    if (pendingRsvpRef.current && previousPathname !== pathname) window.scrollTo(0, 0);
    openPending();
  }, [pathname, location.state, openPending]);

  const handleSignInSplashComplete = useCallback(() => {
    endSignInSplash();
    setSignInSplashStart(null);
    openPending();
  }, [openPending]);

  return (
    <>
      {signInSplashStart !== null && (
        <FreshLoadSplash
          mode="loading"
          startedAt={signInSplashStart}
          // Home's profile came with sign-in; the invited events load now, so Schedule is ready
          // too by the time the splash lifts.
          ready={fontsReady && !eventsLoading}
          onComplete={handleSignInSplashComplete}
        />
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
