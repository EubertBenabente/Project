
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import owlLogo from "../assets/owl-logo.png";
import { getUserProfile } from "../services/api";
import SkeletonBlock from "../components/SkeletonBlock.jsx";
import { beginLogoutTransition } from "../services/auth";
import "../styles/settings.css";
import { useFeedback } from "../components/feedback-context.js";

function getUserStorageKey(userId, key) {
  if (!userId) {
    throw new Error("User account has not been identified.");
  }

  return `skwela_${userId}_${key}`;
}

function readObject(key, userId) {
  if (!userId) return {};

  try {
    const value = JSON.parse(
      localStorage.getItem(getUserStorageKey(userId, key)) || "{}"
    );

    return value && typeof value === "object" && !Array.isArray(value)
      ? value
      : {};
  } catch {
    return {};
  }
}

function readUser() {
  try {
    return JSON.parse(localStorage.getItem("skwela_user") || "null");
  } catch {
    return null;
  }
}

function readGuestSetup() {
  try {
    return JSON.parse(
      localStorage.getItem("skwela_setup_guest") || "{}"
    );
  } catch {
    return {};
  }
}

function getGuestId() {
  let guestId = localStorage.getItem("skwela_guest_id");

  if (!guestId) {
    guestId = `guest-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2)}`;

    localStorage.setItem("skwela_guest_id", guestId);
  }

  return guestId;
}

function SettingsIcon({ type }) {
  if (type === "scheduler") return <span aria-hidden="true">✓</span>;

  if (type === "study") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 5.5c2.8-.9 5.6-.5 8 1.2v13c-2.4-1.7-5.2-2.1-8-1.2v-13Zm16 0c-2.8-.9-5.6-.5-8 1.2v13c2.4-1.7 5.2-2.1 8-1.2v-13Z" />
      </svg>
    );
  }

  if (type === "attendance") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 2.5C9.4 6.3 5.2 11 5.2 15.1a6.8 6.8 0 0 0 13.6 0C18.8 11 14.6 6.3 12 2.5Z" />
      </svg>
    );
  }

  if (type === "appearance") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M19.2 15.2A8.3 8.3 0 0 1 8.8 4.8 8.5 8.5 0 1 0 19.2 15.2Z" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
    </svg>
  );
}

export default function Settings({ onStartupReady, onThemeChange }) {
  const navigate = useNavigate();
  const feedback = useFeedback();

  const [user, setUser] = useState(readUser);
  const [userId, setUserId] = useState(null);
  const [isGuest, setIsGuest] = useState(false);
  const [accountLoading, setAccountLoading] = useState(true);

  const [preferences, setPreferences] = useState({});
  const [attendanceEnabled, setAttendanceEnabled] = useState(true);

  const theme = preferences.theme === "Dark" ? "Dark" : "Light";

  const notificationsEnabled = preferences.notifications !== false;
  const classReminder = preferences.classReminder !== false;
  const beforeClassReminder = preferences.beforeClassReminder !== false;

  const reminderMinutes = Number(preferences.reminderMinutes) || 15;
  const customMinutes = preferences.customMinutes || "";

  const selectedReminderMinutes = customMinutes
    ? Number(customMinutes)
    : reminderMinutes;

  const displayName =
    user?.fullName?.trim() ||
    preferences.name?.trim() ||
    user?.name?.trim() ||
    "Guest User";

  const initials = isGuest
    ? "G"
    : displayName
        .split(/\s+/)
        .map((part) => part[0])
        .join("")
        .slice(0, 2)
        .toUpperCase();

  useEffect(() => {
    let isMounted = true;

    async function loadProfile() {
      const token = localStorage.getItem("skwela_token");

      if (!token) {
        const guestActive =
          localStorage.getItem("skwela_guest_session") === "true";

        if (!guestActive) {
          navigate("/setup", { replace: true });
          return;
        }

        const guestId = getGuestId();
        const guestSetup = readGuestSetup();

        if (!isMounted) return;

        setUser(null);
        setUserId(guestId);
        setIsGuest(true);
        setPreferences(guestSetup);

        const savedAttendance = localStorage.getItem(
          getUserStorageKey(guestId, "attendance_streak_enabled")
        );

        setAttendanceEnabled(savedAttendance !== "false");
        setAccountLoading(false);
        return;
      }

      try {
        const data = await getUserProfile();

        if (!data?.user?.id) {
          throw new Error("Unable to identify your account.");
        }

        if (!isMounted) return;

        const accountId = String(data.user.id);

        setUser(data.user);
        setUserId(accountId);
        setIsGuest(false);

        localStorage.setItem("skwela_user", JSON.stringify(data.user));

        const savedPreferences = readObject("setup", accountId);

        setPreferences(savedPreferences);

        const savedAttendance = localStorage.getItem(
          getUserStorageKey(accountId, "attendance_streak_enabled")
        );

        setAttendanceEnabled(savedAttendance !== "false");
      } catch (error) {
        if (!isMounted) return;

        if (error.status === 401 || error.status === 403) {
          localStorage.removeItem("skwela_user");
          localStorage.removeItem("skwela_token");

          setUser(null);
          setUserId(null);

          if (
            localStorage.getItem("skwela_guest_session") === "true"
          ) {
            setIsGuest(true);
            setUserId(getGuestId());
            setPreferences(readGuestSetup());
            setAccountLoading(false);
            return;
          }

          navigate("/login", {
            replace: true,
            state: { authEntry: true },
          });
        } else {
          feedback.error(
            error.message || "Could not load your account details."
          );
        }
      } finally {
        if (isMounted) {
          setAccountLoading(false);
        }
      }
    }

    loadProfile();

    return () => {
      isMounted = false;
    };
  }, [feedback, navigate]);

  useEffect(() => {
    if (!accountLoading) {
      onStartupReady?.();
    }
  }, [accountLoading, onStartupReady]);

  function savePreferences(next) {
    if (!userId) {
      feedback.error("Your account could not be identified.");
      return;
    }

    try {
      const storageKey = isGuest
        ? "skwela_setup_guest"
        : getUserStorageKey(userId, "setup");

      localStorage.setItem(storageKey, JSON.stringify(next));

      setPreferences(next);

      if (next.theme && next.theme !== preferences.theme) {
        onThemeChange?.(next.theme);
      }
    } catch (error) {
      feedback.error(error.message || "Could not save your preferences.");
    }
  }

  function updatePreference(key, value) {
    const next = {
      ...preferences,
      [key]: value,
    };

    savePreferences(next);
  }

  function updateReminderMinutes(value) {
    const minutes = Number(value);

    if (
      !Number.isInteger(minutes) ||
      minutes < 1 ||
      minutes > 180
    ) {
      feedback.warning("Reminder time must be between 1 and 180 minutes.");
      return;
    }

    const next = {
      ...preferences,
      reminderMinutes: minutes,
      customMinutes: "",
    };

    savePreferences(next);
  }

  function updateCustomReminder(value) {
    const next = {
      ...preferences,
      customMinutes: value,
    };

    savePreferences(next);
  }

  function validateCustomReminder() {
    if (!customMinutes) return;

    const value = Number(customMinutes);

    if (
      !Number.isInteger(value) ||
      value < 1 ||
      value > 180
    ) {
      updateCustomReminder("");
      feedback.warning("Reminder time must be between 1 and 180 minutes.");
    }
  }

  function openHomeTab(activePage) {
    navigate("/homepage", { state: { activePage } });
  }

  function toggleAttendance(event) {
    if (!userId) return;

    const enabled = event.target.checked;

    try {
      localStorage.setItem(
        getUserStorageKey(userId, "attendance_streak_enabled"),
        String(enabled)
      );

      setAttendanceEnabled(enabled);
    } catch (error) {
      feedback.error(error.message || "Could not update attendance tracking.");
    }
  }

  async function signOut() {
    const confirmed = await feedback.confirm({
      title: isGuest ? "Exit guest account?" : "Sign out?",
      message: isGuest
        ? "Your guest data will remain saved on this device. You can return to guest mode later."
        : "You can sign back in any time to access your account.",
      confirmLabel: isGuest ? "Exit guest mode" : "Sign out",
    });

    if (!confirmed) return;

    try {
      beginLogoutTransition();
    } catch (error) {
      feedback.error(error.message || "Could not sign out. Please try again.");
    }
  }

  if (accountLoading) {
    return (
      <main className="settings-page">
        <header className="settings-hero skwela-skeleton" aria-hidden="true">
          <div className="settings-topline">
            <SkeletonBlock className="settings-skeleton-back" />
            <div className="settings-heading">
              <SkeletonBlock className="settings-skeleton-heading" />
              <SkeletonBlock className="settings-skeleton-line short" />
            </div>
            <SkeletonBlock className="settings-skeleton-logo" />
          </div>
        </header>
        <div className="settings-content settings-skeleton skwela-skeleton" role="status" aria-busy="true" aria-label="Loading your account settings">
          {[0, 1, 2].map((card) => (
            <section className="settings-skeleton-card skwela-skeleton-panel" key={card}>
              <SkeletonBlock className="settings-skeleton-heading" />
              <SkeletonBlock className="settings-skeleton-line" />
              <SkeletonBlock className="settings-skeleton-line short" />
            </section>
          ))}
        </div>
      </main>
    );
  }

  return (
    <main className={`settings-page${theme === "Dark" ? " theme-dark" : ""}`}>
      <header className="settings-hero">
        <div className="settings-topline">
          <button
            className="settings-back"
            type="button"
            aria-label="Back to Home"
            onClick={() => navigate("/homepage")}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M19 12H5m0 0 7-7m-7 7 7 7" />
            </svg>
          </button>

          <div className="settings-heading">
            <h1>Settings</h1>
            <p>Manage your account and preferences.</p>
          </div>

          <img className="settings-logo" src={owlLogo} alt="Eskwela Ta owl" />
        </div>
      </header>

      <div className="settings-content">
        <section className="settings-account" aria-label="Account">
          <div className="settings-avatar" aria-hidden="true">
            {initials}
          </div>

          <strong>
            {isGuest
              ? "Guest Account"
              : `Welcome, ${displayName}`}
            <span aria-hidden="true"> ✓</span>
          </strong>

          <p>
            {isGuest
              ? "Your data is saved locally on this device."
              : user?.email || "Your account is signed in."}
          </p>

          {!isGuest && (
            <button type="button" onClick={signOut}>
              Sign out
            </button>
          )}

          {isGuest && (
            <button
              type="button"
              onClick={() =>
                navigate("/login", {
                  state: { authEntry: true },
                })
              }
            >
              Sign in to an account
            </button>
          )}
        </section>

        <section className="settings-section" aria-labelledby="settings-features-title">
          <h2 id="settings-features-title">Features</h2>

          <div className="settings-card">
            <button
              className="settings-row"
              type="button"
              onClick={() => openHomeTab("schedule")}
            >
              <span className="settings-icon scheduler">
                <SettingsIcon type="scheduler" />
              </span>

              <span className="settings-row-copy">
                <strong>Scheduler</strong>
                <small>Read &amp; sync academic calendar</small>
              </span>

              <span className="settings-chevron" aria-hidden="true">›</span>
            </button>

            <button
              className="settings-row"
              type="button"
              onClick={() => openHomeTab("study")}
            >
              <span className="settings-icon study">
                <SettingsIcon type="study" />
              </span>

              <span className="settings-row-copy">
                <strong>Study Tools</strong>
                <small>Smart notes &amp; flashcard maker</small>
              </span>

              <span className="settings-chevron" aria-hidden="true">›</span>
            </button>

            <label className="settings-row settings-streak-row">
              <span className="settings-icon attendance">
                <SettingsIcon type="attendance" />
              </span>

              <span className="settings-row-copy">
                <strong>Attendance Streak</strong>
                <small>Track daily class attendance</small>
              </span>

              <input
                type="checkbox"
                checked={attendanceEnabled}
                onChange={toggleAttendance}
                aria-label="Enable attendance streak"
              />
            </label>
          </div>
        </section>

        <section className="settings-section" aria-labelledby="settings-appearance-title">
          <h2 id="settings-appearance-title">Appearance</h2>

          <div className="settings-card">
            <button
              className="settings-row"
              type="button"
              onClick={() =>
                updatePreference(
                  "theme",
                  theme === "Dark" ? "Light" : "Dark"
                )
              }
              aria-label={`Switch to ${theme === "Dark" ? "light" : "dark"} theme`}
            >
              <span className="settings-icon appearance">
                <SettingsIcon type="appearance" />
              </span>

              <span className="settings-row-copy">
                <strong>Appearance</strong>
                <small>{theme} theme</small>
              </span>

              <span className="settings-chevron" aria-hidden="true">›</span>
            </button>
          </div>
        </section>

        <section
          className="settings-section"
          aria-labelledby="settings-notifications-title"
        >
          <h2 id="settings-notifications-title">Notifications</h2>

          <div className="settings-card">
            <label className="settings-row">
              <span className="settings-icon notifications">
                <SettingsIcon type="notifications" />
              </span>

              <span className="settings-row-copy">
                <strong>Notifications</strong>
                <small>
                  {notificationsEnabled
                    ? "Notifications are enabled"
                    : "All notifications are disabled"}
                </small>
              </span>

              <input
                type="checkbox"
                checked={notificationsEnabled}
                onChange={(event) =>
                  updatePreference("notifications", event.target.checked)
                }
                aria-label="Enable notifications"
              />
            </label>

            {notificationsEnabled && (
              <div className="settings-notification-options">
                <label className="settings-row">
                  <span className="settings-row-copy">
                    <strong>Notify at Class Time</strong>
                    <small>Notify when your class starts</small>
                  </span>

                  <input
                    type="checkbox"
                    checked={classReminder}
                    onChange={(event) =>
                      updatePreference("classReminder", event.target.checked)
                    }
                  />
                </label>

                <label className="settings-row">
                  <span className="settings-row-copy">
                    <strong>Notify Before Class</strong>
                    <small>Receive an advance class reminder</small>
                  </span>

                  <input
                    type="checkbox"
                    checked={beforeClassReminder}
                    onChange={(event) =>
                      updatePreference(
                        "beforeClassReminder",
                        event.target.checked
                      )
                    }
                  />
                </label>

                {beforeClassReminder && (
                  <div className="settings-reminder-timing">
                    <strong>Remind me before class</strong>

                    <div className="settings-reminder-times">
                      {[5, 10, 15, 20, 30].map((minutes) => (
                        <button
                          key={minutes}
                          type="button"
                          className={
                            !customMinutes && reminderMinutes === minutes
                              ? "selected"
                              : ""
                          }
                          onClick={() => updateReminderMinutes(minutes)}
                        >
                          {minutes} min
                        </button>
                      ))}
                    </div>

                    <label className="settings-custom-reminder">
                      <span>Custom minutes (1–180)</span>

                      <input
                        type="number"
                        min="1"
                        max="180"
                        value={customMinutes}
                        placeholder="Enter minutes"
                        onChange={(event) =>
                          updateCustomReminder(event.target.value)
                        }
                        onBlur={validateCustomReminder}
                      />
                    </label>

                    <small>
                      Current reminder: {selectedReminderMinutes} minutes before class.
                    </small>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
