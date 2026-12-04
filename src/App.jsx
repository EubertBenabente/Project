
import { useEffect, useState } from "react";
import {
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigationType,
} from "react-router-dom";

import Register from "./pages/Register";
import Login from "./pages/Login";
import ResetPassword from "./pages/ResetPassword";
import Homepage from "./pages/Homepage";
import LoadingPage from "./pages/LoadingPage";
import Setup from "./pages/Setup";
import Settings from "./pages/settings";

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

function hasCompletedSetup() {
  const user = getStoredUser();

  if (!user?.id) return false;

  try {
    const setup = JSON.parse(
      localStorage.getItem(`skwela_${user.id}_setup`) || "{}"
    );

    return setup.setupComplete === true;
  } catch {
    return false;
  }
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

function AppAccessRoute({ children }) {
  return hasValidAppSession()
    ? children
    : <Navigate to="/setup" replace />;
}

function AuthEntryRoute({ children }) {
  const location = useLocation();

  return location.state?.authEntry === true
    ? children
    : <Navigate to="/" replace />;
}

function AppRoutes() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const [displayLocation, setDisplayLocation] = useState(location);
  const [transitionPhase, setTransitionPhase] = useState("enter");
  const sameRoute =
    location.pathname === displayLocation.pathname &&
    location.search === displayLocation.search &&
    location.hash === displayLocation.hash;
  const routePath = location.pathname.replace(/\/+$/, "") || "/";
  const isRedirectRoute =
    routePath === "/" ||
    routePath === "/register" ||
    routePath === "/dashboard" ||
    ![
      "/setup",
      "/signup",
      "/login",
      "/reset-password",
      "/homepage",
      "/settings",
    ].includes(routePath) ||
    (routePath === "/setup" && hasValidAppSession()) ||
    (["/signup", "/login"].includes(routePath) &&
      location.state?.authEntry !== true);
  const isRejectedProtectedRoute =
    (routePath === "/homepage" || routePath === "/settings") &&
    !hasValidAppSession();
  const shouldSkipTransition =
    navigationType === "REPLACE" ||
    isRedirectRoute ||
    isRejectedProtectedRoute ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    if (sameRoute) return undefined;

    if (shouldSkipTransition) {
      const timer = window.setTimeout(() => {
        setDisplayLocation(location);
        setTransitionPhase("enter");
      }, 0);

      return () => window.clearTimeout(timer);
    }

    const timer = window.setTimeout(() => {
      setDisplayLocation(location);
      setTransitionPhase("enter");
    }, 120);

    return () => window.clearTimeout(timer);
  }, [displayLocation, location, sameRoute, shouldSkipTransition]);

  const renderedPhase = shouldSkipTransition
    ? "enter"
    : sameRoute
      ? transitionPhase
      : "exit";

  return (
    <div className={`app-page-transition app-page-transition--${renderedPhase}`}>
      <Routes location={sameRoute || shouldSkipTransition ? location : displayLocation}>
        <Route
          path="/"
          element={<Navigate to={getStartupPath()} replace />}
        />

        <Route
          path="/setup"
          element={
            hasValidAppSession()
              ? <Navigate to="/homepage" replace />
              : <Setup />
          }
        />

        <Route
          path="/signup"
          element={
            <AuthEntryRoute>
              <Register />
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
              <Login />
            </AuthEntryRoute>
          }
        />

        <Route
          path="/reset-password"
          element={<ResetPassword />}
        />

        <Route
          path="/homepage"
          element={
            <AppAccessRoute>
              <Homepage />
            </AppAccessRoute>
          }
        />

        <Route
          path="/settings"
          element={
            <AppAccessRoute>
              <Settings />
            </AppAccessRoute>
          }
        />

        <Route
          path="/dashboard"
          element={<Navigate to="/homepage" replace />}
        />

        <Route
          path="*"
          element={<Navigate to="/" replace />}
        />
      </Routes>
    </div>
  );
}

export default function App() {
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthChecking, setIsAuthChecking] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      sessionStorage.removeItem("skwela_logout_transition");
      setIsLoading(false);
    }, 2000);

    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function verifyAuthentication() {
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

        if (isMounted && data?.user?.id) {
          localStorage.setItem(
            "skwela_user",
            JSON.stringify(data.user)
          );

          localStorage.removeItem("skwela_guest_session");
        }
      } catch (error) {
        if (
          isMounted &&
          (error.status === 401 || error.status === 403)
        ) {
          localStorage.removeItem("skwela_user");
          localStorage.removeItem("skwela_token");
        }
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
    const user = getStoredUser();
    let theme = "light";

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

      if (setup.theme === "Dark") {
        theme = "dark";
      }
    } catch {
      theme = "light";
    }

    document.documentElement.dataset.theme = theme;
  }, [isAuthChecking]);

  if (isLoading || isAuthChecking) {
    return <LoadingPage />;
  }

  return <AppRoutes />;
}
