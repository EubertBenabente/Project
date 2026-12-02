
import { useEffect, useRef, useState } from "react";
import startImage from "../assets/start-transparent.png";
import "../styles/ClassReminderNotification.css";

function getCurrentUserId() {
  try {
    const user = JSON.parse(localStorage.getItem("skwela_user") || "null");
    return user?.id ? String(user.id) : null;
  } catch {
    return null;
  }
}

function getUserStorageKey(userId, key) {
  return `skwela_${userId}_${key}`;
}

function formatScheduleTime(time) {
  if (!time) return "";

  const [hours, minutes] = time.split(":").map(Number);

  return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${
    hours >= 12 ? "PM" : "AM"
  }`;
}

function formatClockTime(date) {
  const hours = date.getHours();

  return `${hours % 12 || 12}:${String(date.getMinutes()).padStart(2, "0")} ${
    hours >= 12 ? "pm" : "am"
  }`;
}

function formatReminderDay(classDate, now) {
  if (classDate.toDateString() === now.toDateString()) {
    return "today";
  }

  const tomorrow = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1
  );

  if (classDate.toDateString() === tomorrow.toDateString()) {
    return "tomorrow";
  }

  return `on ${classDate.toLocaleDateString(undefined, {
    weekday: "long",
  })}`;
}

function getReminderMessage(classItem, now, reminderType) {
  const className = classItem.name || "your class";
  const classTime = formatScheduleTime(classItem.start);
  const day = formatReminderDay(classItem.startsAt, now);

  if (reminderType === "class") {
    return `Your ${className} class is starting now at ${classTime} ${day}.`;
  }

  return `You have ${className} at ${classTime} ${day}. Your class is starting soon. Don't forget to get ready!`;
}

function readPreferences(userId) {
  if (!userId) return {};

  try {
    const preferences = JSON.parse(
      localStorage.getItem(getUserStorageKey(userId, "setup")) || "{}"
    );

    return preferences && typeof preferences === "object"
      ? preferences
      : {};
  } catch (error) {
    console.error("Could not read notification preferences.", error);
    return {};
  }
}

function getReminderMinutes(preferences) {
  const customMinutes = preferences.customMinutes;

  const selectedMinutes =
    customMinutes !== "" && customMinutes != null
      ? Number(customMinutes)
      : Number(preferences.reminderMinutes ?? 15);

  if (
    !Number.isFinite(selectedMinutes) ||
    selectedMinutes < 1 ||
    selectedMinutes > 180
  ) {
    return 15;
  }

  return Math.floor(selectedMinutes);
}

function getReminderKey(userId, classItem, reminderType) {
  const classId =
    classItem.id ||
    `${classItem.name || "class"}-${classItem.start || ""}`;

  return `skwela_${userId}_class_reminder_shown:${classId}:${new Date(
    classItem.startsAt
  ).toISOString()}:${reminderType}`;
}

function hasBeenNotified(key, notifiedReminders) {
  if (notifiedReminders.current.has(key)) {
    return true;
  }

  try {
    if (sessionStorage.getItem(key) === "true") {
      notifiedReminders.current.add(key);
      return true;
    }
  } catch (error) {
    console.error("Could not check reminder history.", error);
  }

  return false;
}

function saveNotified(key, notifiedReminders) {
  notifiedReminders.current.add(key);

  try {
    sessionStorage.setItem(key, "true");
  } catch (error) {
    console.error("Could not save reminder history.", error);
  }
}

export default function ClassReminderNotification({
  classItem,
  displayName,
  scheduleTime,
  userId: providedUserId,
}) {
  const [notification, setNotification] = useState(null);

  const [userId, setUserId] = useState(
    providedUserId ? String(providedUserId) : getCurrentUserId()
  );

  const notifiedReminders = useRef(new Set());
  const mountedAt = useRef(new Date());

  useEffect(() => {
    if (providedUserId) {
      setUserId(String(providedUserId));
      return;
    }

    setUserId(getCurrentUserId());
  }, [providedUserId]);

  useEffect(() => {
    if (!userId || !classItem?.startsAt) return undefined;

    const classDate = new Date(classItem.startsAt);

    if (Number.isNaN(classDate.getTime())) {
      return undefined;
    }

    // Do not create reminders for classes that already started
    // when this component mounted.
    if (classDate <= mountedAt.current) {
      return undefined;
    }

    function checkReminders() {
      const preferences = readPreferences(userId);
      const now = new Date();

      if (preferences.notifications === false) {
        return;
      }

      const reminderMinutes = getReminderMinutes(preferences);
      const reminders = [];

      if (preferences.beforeClassReminder !== false) {
        reminders.push({
          type: "before",
          time: new Date(
            classDate.getTime() - reminderMinutes * 60_000
          ),
        });
      }

      if (preferences.classReminder !== false) {
        reminders.push({
          type: "class",
          time: classDate,
        });
      }

      reminders.forEach((reminder) => {
        const reminderKey = getReminderKey(
          userId,
          classItem,
          reminder.type
        );

        if (hasBeenNotified(reminderKey, notifiedReminders)) {
          return;
        }

        if (now < reminder.time) {
          return;
        }

        // Do not trigger a class-time reminder after the class
        // has already started because the page was opened late.
        if (
          reminder.type === "class" &&
          now.getTime() - classDate.getTime() > 60_000
        ) {
          saveNotified(reminderKey, notifiedReminders);
          return;
        }

        saveNotified(reminderKey, notifiedReminders);

        const message = getReminderMessage(
          classItem,
          now,
          reminder.type
        );

        setNotification({
          classItem,
          triggeredAt: now,
          type: reminder.type,
        });

        // Show a native browser notification when the page
        // is running in the background.
        if (
          document.visibilityState === "hidden" &&
          "Notification" in window &&
          window.Notification.permission === "granted"
        ) {
          try {
            new window.Notification(
              `Hi, ${displayName || "Student"}!`,
              {
                body: message,
                icon: startImage,
                tag: reminderKey,
              }
            );
          } catch (error) {
            console.error(
              "Could not show browser notification.",
              error
            );
          }
        }
      });
    }

    checkReminders();

    const interval = window.setInterval(checkReminders, 1000);

    return () => {
      window.clearInterval(interval);
    };
  }, [classItem, displayName, scheduleTime, userId]);

  useEffect(() => {
    if (!notification) return undefined;

    const timeout = window.setTimeout(() => {
      setNotification(null);
    }, 15000);

    return () => window.clearTimeout(timeout);
  }, [notification]);

  if (!notification) return null;

  return (
    <aside
      className="class-reminder-toast"
      role="alert"
      aria-live="assertive"
      aria-atomic="true"
    >
      <img
        className="class-reminder-owl"
        src={startImage}
        alt=""
      />

      <div className="class-reminder-panel">
        <header className="class-reminder-header">
          <strong>
            Hi, {displayName || "Student"}! 👋
          </strong>

          <time>
            {formatClockTime(notification.triggeredAt)}
          </time>
        </header>

        <p>
          {notification.type === "class" ? "🔔" : "📚"}{" "}
          {getReminderMessage(
            notification.classItem,
            notification.triggeredAt,
            notification.type
          )}
        </p>

        <button
          className="class-reminder-dismiss"
          type="button"
          aria-label="Dismiss class reminder"
          onClick={() => setNotification(null)}
        >
          ×
        </button>
      </div>
    </aside>
  );
}
