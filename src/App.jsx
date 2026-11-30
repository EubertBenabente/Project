
import { useEffect, useState } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import Register from "./pages/Register";
import Login from "./pages/Login";
import ResetPassword from "./pages/ResetPassword";
import Homepage from "./pages/Homepage";
import LoadingPage from "./pages/LoadingPage";
import Setup from "./pages/Setup";
import Settings from "./pages/settings";
import { testConnection, getUserProfile } from "./services/api";
import "./styles/backend-status.css";

function PrivateRoute({ children }) {
  return hasStoredUser() || hasCompletedSetup()
    ? children
    : <Navigate to="/setup" replace />;
}

function GuestRoute({ children }) {
  return hasStoredUser() ? <Navigate to="/homepage" replace /> : children;
}

function AuthEntryRoute({ children }) {
  const location = useLocation();

  return location.state?.authEntry === true
    ? children
    : <Navigate to="/setup" replace />;
}

function hasStoredUser() {
  try {
    return Boolean(JSON.parse(localStorage.getItem("skwela_user")));
  } catch {
    localStorage.removeItem("skwela_user");
    return false;
  }
}

function hasCompletedSetup() {
  try {
    return JSON.parse(
      localStorage.getItem("skwela_setup") || "{}"
    ).setupComplete === true;
  } catch {
    return false;
  }
}

function getStartupPath() {
  return hasStoredUser() || hasCompletedSetup()
    ? "/homepage"
    : "/setup";
}

export default function App() {
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthChecking, setIsAuthChecking] = useState(true);
  const [backendStatus, setBackendStatus] = useState("checking");

  // Initial loading screen
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setIsLoading(false);
    }, 4000);

    return () => window.clearTimeout(timer);
  }, []);

  // Check backend connection
  useEffect(() => {
    let isMounted = true;

    testConnection()
      .then(() => {
        if (isMounted) {
          setBackendStatus("connected");
        }
      })
      .catch(() => {
        if (isMounted) {
          setBackendStatus("unavailable");
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Verify saved JWT token
  useEffect(() => {
    let isMounted = true;

    async function verifyAuthentication() {
      const token = localStorage.getItem("skwela_token");

      if (!token) {
        setIsAuthChecking(false);
        return;
      }

      try {
        const data = await getUserProfile();

        if (isMounted && data.user) {
          localStorage.setItem(
            "skwela_user",
            JSON.stringify(data.user)
          );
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

  // Apply saved theme
  useEffect(() => {
    let theme = "light";

    try {
      const setup = JSON.parse(
        localStorage.getItem("skwela_setup") || "{}"
      );

      if (setup?.theme === "Dark") {
        theme = "dark";
      }
    } catch {
      localStorage.removeItem("skwela_setup");
    }

    document.documentElement.dataset.theme = theme;
  }, []);

  if (isLoading || isAuthChecking) {
    return <LoadingPage />;
  }

  return (
    <>
      <div
        className={`backend-status backend-status--${backendStatus}`}
        role={backendStatus === "unavailable" ? "alert" : "status"}
        aria-live="polite"
      >
        {backendStatus === "checking" && "Connecting to backend..."}
        {backendStatus === "connected" && "Backend API connected"}
        {backendStatus === "unavailable" && "Backend API unavailable"}
      </div>

      <Routes>
        <Route
          path="/"
          element={<Navigate to={getStartupPath()} replace />}
        />

        <Route path="/setup" element={<Setup />} />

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
          element={
            <GuestRoute>
              <ResetPassword />
            </GuestRoute>
          }
        />

        <Route
          path="/homepage"
          element={
            <PrivateRoute>
              <Homepage />
            </PrivateRoute>
          }
        />

        <Route
          path="/settings"
          element={
            <PrivateRoute>
              <Settings />
            </PrivateRoute>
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
    </>
  );
}
