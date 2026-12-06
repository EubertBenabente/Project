
import { useEffect, useState } from "react";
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

function PersistentAppPages() {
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
          <Homepage />
        </PageTransition>
      )}

      {(visitedPages.has("settings") || currentPage === "settings") && (
        <PageTransition
          active={currentPage === "settings"}
          className="persistent-app-page"
        >
          <Settings />
        </PageTransition>
      )}
    </>
  );
}

function AppRoutes() {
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
        <Route element={<PersistentAppPages />}>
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

  useEffect(() => {
    let isMounted = true;
    let timeoutId;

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

      // Prevent the application from being stuck indefinitely.
      timeoutId = setTimeout(() => {
        if (isMounted) {
          setIsAuthChecking(false);
        }
      }, 10000);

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
        clearTimeout(timeoutId);

        if (isMounted) {
          setIsAuthChecking(false);
        }
      }
    }

    verifyAuthentication();

    return () => {
      isMounted = false;
      clearTimeout(timeoutId);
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

  if (isAuthChecking) {
    return <LoadingPage />;
  }

  return <AppRoutes />;
}
