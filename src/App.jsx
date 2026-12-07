import { useCallback, useEffect, useState } from "react";
import {
  Routes,
  Route,
  Navigate,
  useLocation,
  Outlet,
} from "react-router-dom";

import Register from "./pages/Register";
import Login from "./pages/Login";
import ResetPassword from "./pages/ResetPassword";
import Homepage from "./pages/Homepage";
import LoadingPage from "./pages/LoadingPage";
import Setup from "./pages/Setup";
import Settings from "./pages/settings";
import PageTransition from "./components/PageTransition.jsx";

import { getUserProfile } from "./services/api";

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

function hasGuestSession() {
  return localStorage.getItem("skwela_guest_session") === "true";
}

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

function hasValidAppSession() {
  return (
    hasStoredUser() ||
    (hasGuestSession() && hasCompletedGuestSetup())
  );
}

function getStartupPath() {
  return hasValidAppSession() ? "/homepage" : "/setup";
}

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

function AppAccessRoute() {
  return hasValidAppSession()
    ? <Outlet />
    : <Navigate to="/setup" replace />;
}

function AuthEntryRoute({ children }) {
  const location = useLocation();

  return location.state?.authEntry === true
    ? children
    : <Navigate to="/" replace />;
}

function PersistentAppPages({ onStartupReady, onThemeChange }) {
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
      {(visitedPages.has("homepage") || currentPage === "homepage") && (
        <PageTransition
          active={currentPage === "homepage"}
          animate={false}
          className="persistent-app-page"
        >
          <Homepage
            onStartupReady={
              currentPage === "homepage" ? onStartupReady : undefined
            }
          />
        </PageTransition>
      )}

      {(visitedPages.has("settings") || currentPage === "settings") && (
        <PageTransition
          active={currentPage === "settings"}
          className="persistent-app-page"
        >
          <Settings
            onStartupReady={
              currentPage === "settings" ? onStartupReady : undefined
            }
            onThemeChange={onThemeChange}
          />
        </PageTransition>
      )}
    </>
  );
}

function AppRoutes({ onStartupReady, onThemeChange }) {
  const location = useLocation();

  useEffect(() => {
    const pathname = location.pathname;
    const appDataRoute =
      (pathname === "/homepage" || pathname === "/settings") &&
      hasValidAppSession();
    const redirectsToAnotherRoute =
      pathname === "/" ||
      pathname === "/dashboard" ||
      pathname === "/register" ||
      (pathname === "/setup" && hasValidAppSession()) ||
      ((pathname === "/login" || pathname === "/signup") &&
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
  }, [location.pathname, location.state, onStartupReady]);

  return (
    <Routes>
      <Route
        path="/"
        element={<Navigate to={getStartupPath()} replace />}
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
            <PageTransition><Register /></PageTransition>
          </AuthEntryRoute>
        }
      />

      <Route
        path="/register"
        element={<Navigate to="/signup" replace />}
      />

      <Route
        path="/login"
        element={
          <AuthEntryRoute>
            <PageTransition><Login /></PageTransition>
          </AuthEntryRoute>
        }
      />

      <Route
        path="/reset-password"
        element={<PageTransition><ResetPassword /></PageTransition>}
      />

      <Route element={<AppAccessRoute />}>
        <Route element={
          <PersistentAppPages
            onStartupReady={onStartupReady}
            onThemeChange={onThemeChange}
          />
        }>
          <Route path="/homepage" element={null} />
          <Route path="/settings" element={null} />
        </Route>
      </Route>

      <Route
        path="/dashboard"
        element={<Navigate to="/homepage" replace />}
      />

      <Route
        path="*"
        element={<Navigate to="/" replace />}
      />
    </Routes>
  );
}

export default function App() {
  const [isAuthChecking, setIsAuthChecking] = useState(true);
  const [isPageInitializationComplete, setIsPageInitializationComplete] =
    useState(false);
  const [hasMinimumLoadingTimeElapsed, setHasMinimumLoadingTimeElapsed] =
    useState(false);
  const [isLoadingPageVisible, setIsLoadingPageVisible] = useState(true);

  const [appTheme, setAppTheme] = useState(getStoredTheme);

  const markPageInitializationComplete = useCallback(() => {
    setIsPageInitializationComplete(true);
  }, []);

  const handleThemeChange = useCallback((nextTheme) => {
    const normalizedTheme =
      nextTheme === "Dark" || nextTheme === "dark" ? "dark" : "light";

    setAppTheme(normalizedTheme);
    document.documentElement.dataset.theme = normalizedTheme;
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = appTheme;
  }, [appTheme]);

  useEffect(() => {
    const timeoutId = setTimeout(
      () => setHasMinimumLoadingTimeElapsed(true),
      2500
    );

    return () => clearTimeout(timeoutId);
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function verifyAuthentication() {
      sessionStorage.removeItem("skwela_logout_transition");

      const token = localStorage.getItem("skwela_token");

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

          localStorage.removeItem("skwela_guest_session");
        } else {
          localStorage.removeItem("skwela_user");
          localStorage.removeItem("skwela_token");
        }
      } catch (error) {
        if (!isMounted) return;

        if (error?.status === 401 || error?.status === 403) {
          localStorage.removeItem("skwela_user");
          localStorage.removeItem("skwela_token");
        }

        console.error("Authentication verification failed:", error);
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

  useEffect(() => {
    if (isAuthChecking) return;

    setAppTheme(getStoredTheme());
  }, [isAuthChecking]);

  const isStartupInitializationComplete =
    !isAuthChecking &&
    isPageInitializationComplete &&
    hasMinimumLoadingTimeElapsed;

  useEffect(() => {
    if (!isStartupInitializationComplete) {
      return undefined;
    }

    const timeoutId = setTimeout(() => setIsLoadingPageVisible(false), 400);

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
        <LoadingPage exiting={isStartupInitializationComplete} />
      )}
    </>
  );
}
