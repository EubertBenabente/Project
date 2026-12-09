
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useState,
} from "react";

import {
  Routes,
  Route,
  Navigate,
  useLocation,
  Outlet,
} from "react-router-dom";

// Lazy-loaded pages
const Register = lazy(() => import("./pages/Register"));
const Login = lazy(() => import("./pages/Login"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const Homepage = lazy(() => import("./pages/Homepage"));
const Setup = lazy(() => import("./pages/Setup"));
const Settings = lazy(() => import("./pages/settings"));

// Regular imports
import LoadingPage from "./pages/LoadingPage";
import PageTransition from "./components/PageTransition.jsx";

import { getUserProfile } from "./services/api";

// Get stored user
function getStoredUser() {
  try {
    return JSON.parse(localStorage.getItem("skwela_user") || "null");
  } catch {
    localStorage.removeItem("skwela_user");
    return null;
  }
}

function hasStoredUser() {
  return Boolean(getStoredUser()?.id);
}

// Check guest session
function hasGuestSession() {
  return localStorage.getItem("skwela_guest_session") === "true";
}

// Check completed guest setup
function hasCompletedGuestSetup() {
  try {
    const setup = JSON.parse(
      localStorage.getItem("skwela_setup_guest") || "{}"
    );

    return setup.setupComplete === true;
  } catch {
    return false;
  }
}

// Check valid application session
function hasValidAppSession() {
  return (
    hasStoredUser() ||
    (hasGuestSession() && hasCompletedGuestSetup())
  );
}

// Get startup route
function getStartupPath() {
  return hasValidAppSession() ? "/homepage" : "/setup";
}

// Get stored theme
function getStoredTheme() {
  const user = getStoredUser();

  try {
    let setup = {};

    if (user?.id) {
      setup = JSON.parse(
        localStorage.getItem(`skwela_${user.id}_setup`) || "{}"
      );
    } else if (hasGuestSession()) {
      setup = JSON.parse(
        localStorage.getItem("skwela_setup_guest") || "{}"
      );
    }

    return setup?.theme === "Dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

// Protect application routes
function AppAccessRoute() {
  return hasValidAppSession()
    ? <Outlet />
    : <Navigate to="/setup" replace />;
}

// Protect authentication entry routes
function AuthEntryRoute({ children }) {
  const location = useLocation();

  return location.state?.authEntry === true
    ? children
    : <Navigate to="/" replace />;
}

// Keep Homepage and Settings mounted after visiting
function PersistentAppPages({
  onStartupReady,
  onThemeChange,
}) {
  const location = useLocation();

  const currentPage =
    location.pathname === "/settings" ? "settings" : "homepage";

  const [visitedPages, setVisitedPages] = useState(
    () => new Set([currentPage])
  );

  useEffect(() => {
    setVisitedPages((current) => {
      if (current.has(currentPage)) return current;

      return new Set([...current, currentPage]);
    });
  }, [currentPage]);

  return (
    <>
      {(visitedPages.has("homepage") ||
        currentPage === "homepage") && (
        <PageTransition
          active={currentPage === "homepage"}
          animate={false}
          className="persistent-app-page"
        >
          <Homepage
            onStartupReady={
              currentPage === "homepage"
                ? onStartupReady
                : undefined
            }
          />
        </PageTransition>
      )}

      {(visitedPages.has("settings") ||
        currentPage === "settings") && (
        <PageTransition
          active={currentPage === "settings"}
          className="persistent-app-page"
        >
          <Settings
            onStartupReady={
              currentPage === "settings"
                ? onStartupReady
                : undefined
            }
            onThemeChange={onThemeChange}
          />
        </PageTransition>
      )}
    </>
  );
}

// Application routes
function AppRoutes({
  onStartupReady,
  onThemeChange,
}) {
  const location = useLocation();

  useEffect(() => {
    const pathname = location.pathname;

    const appDataRoute =
      (pathname === "/homepage" ||
        pathname === "/settings") &&
      hasValidAppSession();

    const redirectsToAnotherRoute =
      pathname === "/" ||
      pathname === "/dashboard" ||
      pathname === "/register" ||
      (pathname === "/setup" && hasValidAppSession()) ||
      ((pathname === "/login" ||
        pathname === "/signup") &&
        location.state?.authEntry !== true) ||
      ![
        "/",
        "/setup",
        "/signup",
        "/register",
        "/login",
        "/reset-password",
        "/homepage",
        "/settings",
        "/dashboard",
      ].includes(pathname);

    if (!appDataRoute && !redirectsToAnotherRoute) {
      onStartupReady();
    }
  }, [
    location.pathname,
    location.state,
    onStartupReady,
  ]);

  return (
    <Suspense fallback={<LoadingPage />}>
      <Routes>
        <Route
          path="/"
          element={
            <Navigate
              to={getStartupPath()}
              replace
            />
          }
        />

        <Route
          path="/setup"
          element={
            hasValidAppSession()
              ? <Navigate to="/homepage" replace />
              : <PageTransition><Setup /></PageTransition>
          }
        />

        <Route
          path="/signup"
          element={
            <AuthEntryRoute>
              <PageTransition>
                <Register />
              </PageTransition>
            </AuthEntryRoute>
          }
        />

        <Route
          path="/register"
          element={
            <Navigate to="/signup" replace />
          }
        />

        <Route
          path="/login"
          element={
            <AuthEntryRoute>
              <PageTransition>
                <Login />
              </PageTransition>
            </AuthEntryRoute>
          }
        />

        <Route
          path="/reset-password"
          element={
            <PageTransition>
              <ResetPassword />
            </PageTransition>
          }
        />

        <Route element={<AppAccessRoute />}>
          <Route
            element={
              <PersistentAppPages
                onStartupReady={onStartupReady}
                onThemeChange={onThemeChange}
              />
            }
          >
            <Route
              path="/homepage"
              element={null}
            />

            <Route
              path="/settings"
              element={null}
            />
          </Route>
        </Route>

        <Route
          path="/dashboard"
          element={
            <Navigate to="/homepage" replace />
          }
        />

        <Route
          path="*"
          element={
            <Navigate to="/" replace />
          }
        />
      </Routes>
    </Suspense>
  );
}

// Main application
export default function App() {
  const [isAuthChecking, setIsAuthChecking] =
    useState(true);

  const [
    isPageInitializationComplete,
    setIsPageInitializationComplete,
  ] = useState(false);

  const [
    hasMinimumLoadingTimeElapsed,
    setHasMinimumLoadingTimeElapsed,
  ] = useState(false);

  const [isLoadingPageVisible, setIsLoadingPageVisible] =
    useState(true);

  const [appTheme, setAppTheme] =
    useState(getStoredTheme);

  // Mark startup initialization as complete
  const markPageInitializationComplete =
    useCallback(() => {
      setIsPageInitializationComplete(true);
    }, []);

  // Handle theme changes
  const handleThemeChange = useCallback((nextTheme) => {
    const normalizedTheme =
      nextTheme === "Dark" || nextTheme === "dark"
        ? "dark"
        : "light";

    setAppTheme(normalizedTheme);
    document.documentElement.dataset.theme =
      normalizedTheme;
  }, []);

  // Apply application theme
  useEffect(() => {
    document.documentElement.dataset.theme =
      appTheme;
  }, [appTheme]);

  // Minimum loading screen duration
  useEffect(() => {
    const timeoutId = setTimeout(
      () => setHasMinimumLoadingTimeElapsed(true),
      2500
    );

    return () => clearTimeout(timeoutId);
  }, []);

  // Verify authentication
  useEffect(() => {
    let isMounted = true;

    async function verifyAuthentication() {
      sessionStorage.removeItem(
        "skwela_logout_transition"
      );

      const token =
        localStorage.getItem("skwela_token");

      if (!token) {
        localStorage.removeItem("skwela_user");

        if (isMounted) {
          setIsAuthChecking(false);
        }

        return;
      }

      try {
        const data = await getUserProfile();

        if (!isMounted) return;

        if (data?.user?.id) {
          localStorage.setItem(
            "skwela_user",
            JSON.stringify(data.user)
          );

          localStorage.removeItem(
            "skwela_guest_session"
          );
        } else {
          localStorage.removeItem("skwela_user");
          localStorage.removeItem("skwela_token");
        }
      } catch (error) {
        if (!isMounted) return;

        if (
          error?.status === 401 ||
          error?.status === 403
        ) {
          localStorage.removeItem("skwela_user");
          localStorage.removeItem("skwela_token");
        }

        console.error(
          "Authentication verification failed:",
          error
        );
      } finally {
        if (isMounted) {
          setIsAuthChecking(false);
        }
      }
    }

    verifyAuthentication();

    return () => {
      isMounted = false;
    };
  }, []);

  // Load the user's saved theme after authentication
  useEffect(() => {
    if (isAuthChecking) return;

    setAppTheme(getStoredTheme());
  }, [isAuthChecking]);

  // Check startup completion
  const isStartupInitializationComplete =
    !isAuthChecking &&
    isPageInitializationComplete &&
    hasMinimumLoadingTimeElapsed;

  // Hide loading page after initialization
  useEffect(() => {
    if (!isStartupInitializationComplete) {
      return undefined;
    }

    const timeoutId = setTimeout(
      () => setIsLoadingPageVisible(false),
      400
    );

    return () => clearTimeout(timeoutId);
  }, [isStartupInitializationComplete]);

  return (
    <>
      {!isAuthChecking && (
        <AppRoutes
          onStartupReady={markPageInitializationComplete}
          onThemeChange={handleThemeChange}
        />
      )}

      {isLoadingPageVisible && (
        <LoadingPage
          exiting={isStartupInitializationComplete}
        />
      )}
    </>
  );
}
