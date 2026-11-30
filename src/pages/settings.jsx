
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import owlLogo from "../assets/owl-logo.png";
import { getUserProfile } from "../services/api";
import "../styles/settings.css";

function readObject(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "{}");
    return value && typeof value === "object" && !Array.isArray(value)
      ? value
      : {};
  } catch {
    return {};
  }
}

function readUser() {
  try {
    return JSON.parse(localStorage.getItem("skwela_user"));
  } catch {
    localStorage.removeItem("skwela_user");
    return null;
  }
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

export default function Settings() {
  const navigate = useNavigate();

  const [user, setUser] = useState(readUser);

  const [preferences, setPreferences] = useState(() =>
    readObject("skwela_setup")
  );

  const [attendanceEnabled, setAttendanceEnabled] = useState(
    () => localStorage.getItem("skwela_attendance_streak_enabled") !== "false"
  );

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
    "";

  const initials = displayName
    ? displayName
        .split(/\s+/)
        .map((part) => part[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "?";

  useEffect(() => {
    let isMounted = true;

    async function loadProfile() {
      const token = localStorage.getItem("skwela_token");

      if (!token) return;

      try {
        const data = await getUserProfile();

        if (isMounted && data.user) {
          setUser(data.user);
          localStorage.setItem("skwela_user", JSON.stringify(data.user));
        }
      } catch (error) {
        if (isMounted && (error.status === 401 || error.status === 403)) {
          localStorage.removeItem("skwela_user");
          localStorage.removeItem("skwela_token");
          setUser(null);
        }
      }
    }

    loadProfile();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme.toLowerCase();
  }, [theme]);

  function updatePreference(key, value) {
    const next = {
      ...preferences,
      [key]: value,
    };

    localStorage.setItem("skwela_setup", JSON.stringify(next));
    setPreferences(next);
  }

  function updateReminderMinutes(value) {
    const minutes = Number(value);

    if (
      !Number.isInteger(minutes) ||
      minutes < 1 ||
      minutes > 180
    ) {
      return;
    }

    const next = {
      ...preferences,
      reminderMinutes: minutes,
      customMinutes: "",
    };

    localStorage.setItem("skwela_setup", JSON.stringify(next));
    setPreferences(next);
  }

  function updateCustomReminder(value) {
    const next = {
      ...preferences,
      customMinutes: value,
    };

    localStorage.setItem("skwela_setup", JSON.stringify(next));
    setPreferences(next);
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
    }
  }

  function openHomeTab(activePage) {
    navigate("/homepage", { state: { activePage } });
  }

  function toggleAttendance(event) {
    const enabled = event.target.checked;

    localStorage.setItem(
      "skwela_attendance_streak_enabled",
      String(enabled)
    );

    setAttendanceEnabled(enabled);
  }

  function signOut() {
    localStorage.removeItem("skwela_user");
    localStorage.removeItem("skwela_token");

    navigate("/login", {
      replace: true,
      state: { authEntry: true },
    });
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

        {/* Account */}

        <section className="settings-account" aria-label="Account">

          <div className="settings-avatar" aria-hidden="true">
            {initials}
          </div>

          <strong>
            {user
              ? `Welcome, ${displayName || "Student"}`
              : "You're browsing as a guest"}
            <span aria-hidden="true"> ✓</span>
          </strong>

          <p>
            {user
              ? user.email || "Your account is signed in."
              : "Sign in to sync your data."}
          </p>

          <button
            type="button"
            onClick={
              user
                ? signOut
                : () =>
                    navigate("/login", {
                      state: { authEntry: true },
                    })
            }
          >
            {user ? "Sign out" : "Sign in"}
          </button>

        </section>

        {/* Features */}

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

        {/* Appearance */}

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

        {/* Notifications */}

        <section
          className="settings-section"
          aria-labelledby="settings-notifications-title"
        >

          <h2 id="settings-notifications-title">Notifications</h2>

          <div className="settings-card">

            {/* Master notification toggle */}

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

                {/* Notify at class time */}

                <label className="settings-row">

                  <span className="settings-row-copy">
                    <strong>Notify at Class Time</strong>
                    <small>Notify when your class starts</small>
                  </span>

                  <input
                    type="checkbox"
                    checked={classReminder}
                    onChange={(event) =>
                      updatePreference(
                        "classReminder",
                        event.target.checked
                      )
                    }
                  />

                </label>

                {/* Notify before class */}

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

                {/* Reminder timing */}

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
