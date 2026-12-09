
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import startImage from "../assets/start-transparent.webp";
import nameStepImage from "../assets/start1-transparent.webp";
import owl1Image from "../assets/owl1-transparent.webp";
import owl2Image from "../assets/owl2-transparent.webp";
import "../styles/Set.css";
import { useFeedback } from "../components/feedback-context.js";

const steps = [
  {
    field: "welcome",
    title: "Make Skwela yours",
    text: "A few quick choices will help shape your study space. You can change them later.",
  },
  {
    field: "name",
    title: "What should we call you?",
    text: "Your name helps personalize your dashboard.",
    optional: false,
  },
  {
    field: "theme",
    title: "Choose your appearance",
    text: "Pick the look that feels comfortable. You can switch themes anytime.",
  },
  {
    field: "schedule",
    title: "Set up your schedule",
    text: "You can go straight to Schedule after setup, or add your classes later.",
  },
  {
    field: "notifications",
    title: "Choose your alert preferences",
    text: "Decide how Skwela should remind you about classes and tasks.",
  },
  {
    field: "reminders",
    title: "When should reminders arrive?",
    text: "Choose whether to get class reminders and how early they should arrive.",
  },
  {
    field: "style",
    title: "Set your alert style",
    text: "Choose a vibration preference and notification volume.",
  },
  {
    field: "widgets",
    title: "Pick your dashboard widgets",
    text: "Choose the shortcuts you would like to see on your dashboard.",
  },
  {
    field: "summary",
    title: "Ready to get started?",
    text: "Review your choices. You can go back and change anything before finishing.",
  },
];

const widgetOptions = [
  ["Schedule", "Today's classes"],
  ["Tasks", "Pending items"],
  ["Widget Dark Mode", "Off"],
];

function getDefaultAnswers() {
  return {
    name: "",
    theme: "Light",
    scheduleChoice: "now",
    notifications: true,
    batteryAllowed: true,
    dndDisabled: false,
    classReminder: true,
    beforeClassReminder: true,
    reminderMinutes: 15,
    customMinutes: "",
    notificationStyle: "Normal",
    volume: 100,
    widgets: ["Schedule", "Tasks"],
  };
}

function getStoredUser() {
  try {
    return JSON.parse(localStorage.getItem("skwela_user") || "null");
  } catch (error) {
    console.error("Could not read the saved account.", error);

    try {
      localStorage.removeItem("skwela_user");
    } catch (removeError) {
      console.error(
        "Could not clear the invalid saved account.",
        removeError
      );
    }

    return null;
  }
}

function getSetupStorageKeys() {
  const user = getStoredUser();

  if (user?.id) {
    return {
      setup: `skwela_${user.id}_setup`,
      draft: `skwela_${user.id}_setup_draft`,
      defaultName: user.name || user.fullName || "",
      isRegisteredUser: true,
    };
  }

  return {
    setup: "skwela_setup_guest",
    draft: "skwela_setup_guest_draft",
    defaultName: "",
    isRegisteredUser: false,
  };
}

function normalizeAnswers(source, defaultName) {
  const defaults = getDefaultAnswers();
  const value = source && typeof source === "object" ? source : {};
  const reminderMinutes = Number(value.reminderMinutes);
  const volume = Number(value.volume);
  const validWidgets = widgetOptions.map(([widget]) => widget);

  return {
    ...defaults,

    name:
      typeof value.name === "string"
        ? value.name
        : defaultName,

    theme: value.theme === "Dark" ? "Dark" : "Light",

    scheduleChoice:
      value.scheduleChoice === "later" || value.schedule === "Later"
        ? "later"
        : "now",

    notifications:
      typeof value.notifications === "boolean"
        ? value.notifications
        : defaults.notifications,

    batteryAllowed:
      typeof value.batteryAllowed === "boolean"
        ? value.batteryAllowed
        : defaults.batteryAllowed,

    dndDisabled:
      typeof value.dndDisabled === "boolean"
        ? value.dndDisabled
        : defaults.dndDisabled,

    classReminder:
      typeof value.classReminder === "boolean"
        ? value.classReminder
        : defaults.classReminder,

    beforeClassReminder:
      typeof value.beforeClassReminder === "boolean"
        ? value.beforeClassReminder
        : defaults.beforeClassReminder,

    reminderMinutes:
      Number.isInteger(reminderMinutes) &&
      reminderMinutes >= 1 &&
      reminderMinutes <= 180
        ? reminderMinutes
        : defaults.reminderMinutes,

    customMinutes:
      value.customMinutes === undefined || value.customMinutes === null
        ? ""
        : String(value.customMinutes),

    notificationStyle: ["Silent", "Normal", "Strong"].includes(
      value.notificationStyle
    )
      ? value.notificationStyle
      : defaults.notificationStyle,

    volume: Number.isFinite(volume)
      ? Math.min(100, Math.max(0, volume))
      : defaults.volume,

    widgets: Array.isArray(value.widgets)
      ? value.widgets.filter((widget) =>
          validWidgets.includes(widget)
        )
      : defaults.widgets,
  };
}

function readSetupDraft(storageKeys) {
  try {
    const savedSetup = JSON.parse(
      localStorage.getItem(storageKeys.setup) || "{}"
    );

    const savedDraft = JSON.parse(
      localStorage.getItem(storageKeys.draft) || "null"
    );

    const source = savedDraft?.answers || savedSetup;
    const savedStep = Number(savedDraft?.step);

    return {
      answers: normalizeAnswers(source, storageKeys.defaultName),

      step:
        Number.isInteger(savedStep) && savedStep >= 0
          ? Math.min(savedStep, steps.length - 1)
          : 0,

      error: "",
    };
  } catch (error) {
    console.error("Could not restore the setup draft.", error);

    return {
      answers: normalizeAnswers(null, storageKeys.defaultName),
      step: 0,
      error:
        "We couldn't restore your previous answers. You can continue setup now.",
    };
  }
}

function getOrCreateGuestId() {
  let guestId = localStorage.getItem("skwela_guest_id");

  if (!guestId) {
    guestId = `guest-${
      window.crypto?.randomUUID?.() ||
      `${Date.now()}-${Math.random().toString(36).slice(2)}`
    }`;

    localStorage.setItem("skwela_guest_id", guestId);
  }

  return guestId;
}

export default function Setup() {
  const navigate = useNavigate();
  const feedback = useFeedback();

  const [storageKeys] = useState(getSetupStorageKeys);
  const [initialDraft] = useState(() =>
    readSetupDraft(storageKeys)
  );

  const [step, setStep] = useState(initialDraft.step);
  const [answers, setAnswers] = useState(initialDraft.answers);

  const [nameError, setNameError] = useState("");
  const [reminderError, setReminderError] = useState("");
  const [setupError, setSetupError] = useState("");
  const [draftError, setDraftError] = useState(initialDraft.error);

  const [isSaving, setIsSaving] = useState(false);
  const [isTestingAlert, setIsTestingAlert] = useState(false);

  const submittingRef = useRef(false);
  const draftWriteFailureRef = useRef(false);
  const audioContextRef = useRef(null);
  const previewTimeoutRef = useRef(null);

  const current = steps[step];
  const stepCount = steps.length - 1;
  const isSummary = current.field === "summary";

  const stepImage =
    current.field === "name"
      ? nameStepImage
      : ["theme", "notifications", "style"].includes(current.field)
        ? owl2Image
        : isSummary
          ? owl1Image
          : startImage;

  // Apply selected theme.
  useEffect(() => {
    document.documentElement.dataset.theme =
      answers.theme.toLowerCase();
  }, [answers.theme]);

  // Automatically save setup progress.
  useEffect(() => {
    try {
      localStorage.setItem(
        storageKeys.draft,
        JSON.stringify({
          version: 1,
          step,
          answers,
        })
      );

      draftWriteFailureRef.current = false;
    } catch (error) {
      console.error("Could not save the setup draft.", error);

      if (!draftWriteFailureRef.current) {
        draftWriteFailureRef.current = true;

        feedback.error(
          "Your answers couldn't be saved on this device. Keep this page open until setup is finished."
        );
      }
    }
  }, [answers, feedback, step, storageKeys]);

  // Clean up audio and timers when leaving the setup page.
  // Do not call navigator.vibrate() during cleanup.
  useEffect(() => {
    return () => {
      if (previewTimeoutRef.current !== null) {
        window.clearTimeout(previewTimeoutRef.current);
      }

      if (
        audioContextRef.current &&
        audioContextRef.current.state !== "closed"
      ) {
        audioContextRef.current
          .close()
          .catch((error) =>
            console.error(
              "Could not close the alert preview.",
              error
            )
          );
      }
    };
  }, []);

  function updateAnswer(field, value) {
    setAnswers((currentAnswers) => ({
      ...currentAnswers,

      [field]:
        typeof value === "function"
          ? value(currentAnswers[field])
          : value,
    }));

    setDraftError("");

    if (field === "name") {
      setNameError("");
    }

    if (field === "customMinutes") {
      setReminderError("");
    }

    setSetupError("");
  }

  function toggleWidget(widget) {
    updateAnswer("widgets", (selected) =>
      selected.includes(widget)
        ? selected.filter((item) => item !== widget)
        : [...selected, widget]
    );
  }

  function goBack() {
    if (step > 0) {
      setStep((currentStep) => currentStep - 1);
      setDraftError("");
      setSetupError("");
    }
  }

  function skipStep() {
    if (current.optional !== false && step < steps.length - 1) {
      setStep((currentStep) => currentStep + 1);
      setDraftError("");
      setSetupError("");
    }
  }

  function validateCurrentStep() {
    if (current.field === "name" && !answers.name.trim()) {
      setNameError("Enter your name to continue.");
      return false;
    }

    if (
      current.field === "reminders" &&
      answers.customMinutes.trim()
    ) {
      const minutes = Number(answers.customMinutes);

      if (
        !/^\d+$/.test(answers.customMinutes.trim()) ||
        !Number.isInteger(minutes) ||
        minutes < 1 ||
        minutes > 180
      ) {
        setReminderError("Enter a whole number from 1 to 180.");
        return false;
      }
    }

    return true;
  }

  function finishSetup() {
    if (submittingRef.current) return;

    submittingRef.current = true;
    setIsSaving(true);
    setSetupError("");

    try {
      const setupData = {
        name: answers.name.trim(),
        setupComplete: true,
        theme: answers.theme,

        schedule:
          answers.scheduleChoice === "later"
            ? "Later"
            : "Morning",

        notifications: answers.notifications,
        batteryAllowed: answers.batteryAllowed,
        dndDisabled: answers.dndDisabled,
        classReminder: answers.classReminder,
        beforeClassReminder: answers.beforeClassReminder,
        reminderMinutes: answers.reminderMinutes,
        customMinutes: answers.customMinutes,
        notificationStyle: answers.notificationStyle,
        volume: answers.volume,
        widgets: answers.widgets,
      };

      if (!storageKeys.isRegisteredUser) {
        getOrCreateGuestId();
      }

      localStorage.setItem(
        storageKeys.setup,
        JSON.stringify(setupData)
      );

      if (!storageKeys.isRegisteredUser) {
        localStorage.setItem("skwela_guest_session", "true");
        localStorage.removeItem("skwela_user");
        localStorage.removeItem("skwela_token");
      }

      try {
        localStorage.removeItem(storageKeys.draft);
      } catch (error) {
        console.error(
          "Could not clear the completed setup draft.",
          error
        );
      }

      document.documentElement.dataset.theme =
        answers.theme.toLowerCase();

      feedback.success("Your setup is complete.");

      navigate("/homepage", {
        replace: true,
        state: {
          activePage:
            answers.scheduleChoice === "now"
              ? "schedule"
              : "home",
        },
      });
    } catch (error) {
      submittingRef.current = false;
      setIsSaving(false);

      setSetupError(
        error.message ||
          "Your setup couldn't be saved. Please try again."
      );

      feedback.error(
        error.message || "Your setup couldn't be saved."
      );
    }
  }

  function handleContinue(event) {
    event.preventDefault();

    if (submittingRef.current || !validateCurrentStep()) {
      return;
    }

    if (isSummary) {
      finishSetup();
      return;
    }

    setStep((currentStep) => currentStep + 1);
    setDraftError("");
    setSetupError("");
  }

  // Test the selected notification sound and vibration.
  async function testAlert() {
    if (isTestingAlert) return;

    setIsTestingAlert(true);

    let previewed = false;

    try {
      const AudioContextConstructor =
        window.AudioContext || window.webkitAudioContext;

      if (
        typeof AudioContextConstructor === "function" &&
        answers.volume > 0
      ) {
        const context =
          audioContextRef.current ||
          new AudioContextConstructor();

        audioContextRef.current = context;

        if (context.state === "suspended") {
          await context.resume();
        }

        const oscillator = context.createOscillator();
        const gain = context.createGain();

        const startAt = context.currentTime;
        const peakVolume = (answers.volume / 100) * 0.08;

        oscillator.frequency.value =
          answers.notificationStyle === "Strong"
            ? 660
            : 520;

        gain.gain.setValueAtTime(0.0001, startAt);

        gain.gain.exponentialRampToValueAtTime(
          peakVolume,
          startAt + 0.025
        );

        gain.gain.exponentialRampToValueAtTime(
          0.0001,
          startAt + 0.22
        );

        oscillator.connect(gain);
        gain.connect(context.destination);

        oscillator.start(startAt);
        oscillator.stop(startAt + 0.23);

        previewed = true;
      }
    } catch (error) {
      console.error(
        "Could not play the alert preview.",
        error
      );
    }

    // Only attempt vibration after browser user interaction.
    try {
      if (
        answers.notificationStyle !== "Silent" &&
        typeof navigator !== "undefined" &&
        typeof navigator.vibrate === "function" &&
        navigator.userActivation?.hasBeenActive
      ) {
        const pattern =
          answers.notificationStyle === "Strong"
            ? [180, 90, 180]
            : [120];

        previewed =
          navigator.vibrate(pattern) || previewed;
      }
    } catch (error) {
      console.error(
        "Could not vibrate for the alert preview.",
        error
      );
    }

    if (!previewed) {
      feedback.warning(
        "Alert preview isn't supported on this device."
      );
    }

    if (previewTimeoutRef.current !== null) {
      window.clearTimeout(previewTimeoutRef.current);
    }

    previewTimeoutRef.current = window.setTimeout(() => {
      setIsTestingAlert(false);
      previewTimeoutRef.current = null;
    }, 500);
  }

  return (
    <main className="setup-page">
      <section
        className="setup-card"
        aria-label="Skwela setup"
      >
        <div className="setup-wizard-main">
          <header className="setup-wizard-header">
            <div className="setup-wizard-progress">
              <div className="setup-wizard-progress-copy">
                <span>
                  {step === 0
                    ? "A quick setup"
                    : isSummary
                      ? "Review your choices"
                      : `Step ${step} of ${stepCount}`}
                </span>

                <span>
                  {Math.round(
                    (step / stepCount) * 100
                  )}
                  %
                </span>
              </div>

              <div
                className="setup-wizard-progress-track"
                role="progressbar"
                aria-label="Setup progress"
                aria-valuemin={0}
                aria-valuemax={stepCount}
                aria-valuenow={step}
              >
                <span
                  style={{
                    width: `${(step / stepCount) * 100}%`,
                  }}
                />
              </div>
            </div>
          </header>

          <form
            className="setup-wizard-form"
            onSubmit={handleContinue}
            noValidate
          >
            <div className="setup-wizard-content">
              <img
                className="setup-wizard-illustration"
                src={stepImage}
                alt=""
                aria-hidden="true"
              />

              <h1>{current.title}</h1>

              <p className="setup-wizard-description">
                {current.text}
              </p>

              {step === 0 && (
                <div className="setup-wizard-welcome">
                  <span aria-hidden="true">✓</span>

                  <p>
                    Your answers are saved as you go, so you can
                    come back without starting over.
                  </p>

                  <Link
                    className="setup-wizard-auth-link"
                    to="/login"
                    state={{ authEntry: true }}
                  >
                    Already have an account? Sign in
                  </Link>
                </div>
              )}

              {current.field === "name" && (
                <label className="setup-wizard-field">
                  <span>
                    Your name <span aria-hidden="true">*</span>
                  </span>

                  <input
                    type="text"
                    value={answers.name}
                    onChange={(event) =>
                      updateAnswer("name", event.target.value)
                    }
                    placeholder="e.g. Alex"
                    autoComplete="name"
                    autoFocus
                    aria-required="true"
                    aria-invalid={Boolean(nameError)}
                    aria-describedby={
                      nameError
                        ? "setup-name-error"
                        : undefined
                    }
                  />

                  {nameError && (
                    <small
                      id="setup-name-error"
                      className="setup-wizard-error"
                      role="alert"
                    >
                      {nameError}
                    </small>
                  )}
                </label>
              )}

              {current.field === "theme" && (
                <div
                  className="setup-wizard-choice-list"
                  role="group"
                  aria-label="Appearance"
                >
                  {["Light", "Dark"].map((theme) => (
                    <button
                      key={theme}
                      type="button"
                      className={
                        answers.theme === theme ? "selected" : ""
                      }
                      aria-pressed={answers.theme === theme}
                      onClick={() =>
                        updateAnswer("theme", theme)
                      }
                    >
                      <span>
                        <strong>{theme} mode</strong>

                        <small>
                          {theme === "Light"
                            ? "A bright, clear workspace"
                            : "A softer look for dim spaces"}
                        </small>
                      </span>

                      <span
                        className="setup-wizard-radio"
                        aria-hidden="true"
                      />
                    </button>
                  ))}
                </div>
              )}

              {current.field === "schedule" && (
                <div
                  className="setup-wizard-choice-list"
                  role="group"
                  aria-label="Schedule setup"
                >
                  <button
                    type="button"
                    className={
                      answers.scheduleChoice === "now"
                        ? "selected"
                        : ""
                    }
                    aria-pressed={
                      answers.scheduleChoice === "now"
                    }
                    onClick={() =>
                      updateAnswer("scheduleChoice", "now")
                    }
                  >
                    <span>
                      <strong>Set it up now</strong>

                      <small>
                        Open Schedule after setup so you can add
                        classes.
                      </small>
                    </span>

                    <span
                      className="setup-wizard-radio"
                      aria-hidden="true"
                    />
                  </button>

                  <button
                    type="button"
                    className={
                      answers.scheduleChoice === "later"
                        ? "selected"
                        : ""
                    }
                    aria-pressed={
                      answers.scheduleChoice === "later"
                    }
                    onClick={() =>
                      updateAnswer("scheduleChoice", "later")
                    }
                  >
                    <span>
                      <strong>I'll do it later</strong>

                      <small>
                        You can add your classes from the Schedule
                        page.
                      </small>
                    </span>

                    <span
                      className="setup-wizard-radio"
                      aria-hidden="true"
                    />
                  </button>
                </div>
              )}

              {current.field === "notifications" && (
                <div className="setup-wizard-toggle-list">
                  <button
                    type="button"
                    className="setup-wizard-toggle-card"
                    aria-pressed={answers.notifications}
                    onClick={() =>
                      updateAnswer(
                        "notifications",
                        (value) => !value
                      )
                    }
                  >
                    <span>
                      <strong>Class and task alerts</strong>

                      <small>
                        Get reminders for upcoming classes and tasks.
                      </small>
                    </span>

                    <span
                      className={`setup-wizard-switch${
                        answers.notifications ? " is-on" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  <button
                    type="button"
                    className="setup-wizard-toggle-card"
                    aria-pressed={answers.batteryAllowed}
                    onClick={() =>
                      updateAnswer(
                        "batteryAllowed",
                        (value) => !value
                      )
                    }
                  >
                    <span>
                      <strong>Battery optimization</strong>

                      <small>
                        Battery restrictions on your device may delay
                        reminders.
                      </small>
                    </span>

                    <span
                      className={`setup-wizard-switch${
                        answers.batteryAllowed ? " is-on" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  <button
                    type="button"
                    className="setup-wizard-toggle-card"
                    aria-pressed={answers.dndDisabled}
                    onClick={() =>
                      updateAnswer(
                        "dndDisabled",
                        (value) => !value
                      )
                    }
                  >
                    <span>
                      <strong>
                        Allow alerts during Do Not Disturb
                      </strong>

                      <small>
                        Keep Skwela alerts enabled while your device
                        is in Do Not Disturb mode.
                      </small>
                    </span>

                    <span
                      className={`setup-wizard-switch${
                        answers.dndDisabled ? " is-on" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              )}

              {current.field === "reminders" && (
                <div className="setup-wizard-reminders">
                  <button
                    type="button"
                    className="setup-wizard-toggle-card"
                    aria-pressed={answers.classReminder}
                    onClick={() =>
                      updateAnswer(
                        "classReminder",
                        (value) => !value
                      )
                    }
                  >
                    <span>
                      <strong>At class time</strong>

                      <small>
                        Get an alert when class is about to start.
                      </small>
                    </span>

                    <span
                      className={`setup-wizard-switch${
                        answers.classReminder ? " is-on" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  <button
                    type="button"
                    className="setup-wizard-toggle-card"
                    aria-pressed={answers.beforeClassReminder}
                    onClick={() =>
                      updateAnswer(
                        "beforeClassReminder",
                        (value) => !value
                      )
                    }
                  >
                    <span>
                      <strong>Before class</strong>

                      <small>
                        Get a heads-up before your class begins.
                      </small>
                    </span>

                    <span
                      className={`setup-wizard-switch${
                        answers.beforeClassReminder ? " is-on" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  <fieldset className="setup-wizard-reminder-fieldset">
                    <legend>
                      How early should the reminder arrive?
                    </legend>

                    <div className="setup-wizard-minute-options">
                      {[5, 10, 15, 20, 30].map((minutes) => (
                        <button
                          key={minutes}
                          type="button"
                          className={
                            !answers.customMinutes &&
                            answers.reminderMinutes === minutes
                              ? "selected"
                              : ""
                          }
                          aria-pressed={
                            !answers.customMinutes &&
                            answers.reminderMinutes === minutes
                          }
                          onClick={() => {
                            updateAnswer(
                              "reminderMinutes",
                              minutes
                            );
                            updateAnswer("customMinutes", "");
                          }}
                        >
                          {minutes} min
                        </button>
                      ))}
                    </div>

                    <label className="setup-wizard-field setup-wizard-custom-minutes">
                      <span>Or enter minutes (1–180)</span>

                      <input
                        type="number"
                        min="1"
                        max="180"
                        step="1"
                        value={answers.customMinutes}
                        onChange={(event) =>
                          updateAnswer(
                            "customMinutes",
                            event.target.value
                          )
                        }
                        placeholder="Custom"
                        aria-label="Custom reminder minutes"
                        aria-invalid={Boolean(reminderError)}
                        aria-describedby={
                          reminderError
                            ? "setup-reminder-error"
                            : undefined
                        }
                      />
                    </label>

                    {reminderError && (
                      <small
                        id="setup-reminder-error"
                        className="setup-wizard-error"
                        role="alert"
                      >
                        {reminderError}
                      </small>
                    )}
                  </fieldset>
                </div>
              )}

              {current.field === "style" && (
                <div className="setup-wizard-style">
                  <div
                    className="setup-wizard-choice-list"
                    role="group"
                    aria-label="Vibration preference"
                  >
                    {[
                      ["Silent", "No vibration"],
                      ["Normal", "Gentle vibration"],
                      ["Strong", "Stronger vibration"],
                    ].map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        className={
                          answers.notificationStyle === value
                            ? "selected"
                            : ""
                        }
                        aria-pressed={
                          answers.notificationStyle === value
                        }
                        onClick={() =>
                          updateAnswer(
                            "notificationStyle",
                            value
                          )
                        }
                      >
                        <span>
                          <strong>{label}</strong>

                          <small>
                            {value === "Silent"
                              ? "Keep alerts quiet"
                              : value === "Normal"
                                ? "A short, gentle vibration"
                                : "A more noticeable pattern"}
                          </small>
                        </span>

                        <span
                          className="setup-wizard-radio"
                          aria-hidden="true"
                        />
                      </button>
                    ))}
                  </div>

                  <label className="setup-wizard-volume">
                    <span>Preview volume</span>

                    <strong>{answers.volume}%</strong>

                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={answers.volume}
                      onChange={(event) =>
                        updateAnswer(
                          "volume",
                          Number(event.target.value)
                        )
                      }
                      aria-label="Alert preview volume"
                    />
                  </label>

                  <button
                    type="button"
                    className="setup-wizard-preview"
                    onClick={testAlert}
                    disabled={isTestingAlert}
                  >
                    {isTestingAlert
                      ? "Playing preview…"
                      : "Test alert"}
                  </button>
                </div>
              )}

              {current.field === "widgets" && (
                <div
                  className="setup-wizard-choice-list"
                  role="group"
                  aria-label="Dashboard widgets"
                >
                  {widgetOptions.map(
                    ([widget, description]) => (
                      <button
                        key={widget}
                        type="button"
                        className={
                          answers.widgets.includes(widget)
                            ? "selected"
                            : ""
                        }
                        aria-pressed={answers.widgets.includes(
                          widget
                        )}
                        onClick={() => toggleWidget(widget)}
                      >
                        <span>
                          <strong>{widget}</strong>
                          <small>{description}</small>
                        </span>

                        <span
                          className="setup-wizard-checkbox"
                          aria-hidden="true"
                        >
                          {answers.widgets.includes(widget)
                            ? "✓"
                            : ""}
                        </span>
                      </button>
                    )
                  )}
                </div>
              )}

              {isSummary && (
                <dl className="setup-wizard-summary">
                  <div>
                    <dt>Name</dt>
                    <dd>{answers.name.trim()}</dd>
                  </div>

                  <div>
                    <dt>Appearance</dt>
                    <dd>{answers.theme} mode</dd>
                  </div>

                  <div>
                    <dt>Schedule</dt>
                    <dd>
                      {answers.scheduleChoice === "now"
                        ? "Set up after finishing"
                        : "Add later"}
                    </dd>
                  </div>

                  <div>
                    <dt>Class and task alerts</dt>
                    <dd>
                      {answers.notifications ? "On" : "Off"}
                    </dd>
                  </div>

                  <div>
                    <dt>Class reminders</dt>
                    <dd>
                      {answers.classReminder ||
                      answers.beforeClassReminder
                        ? `${
                            answers.customMinutes ||
                            answers.reminderMinutes
                          } min before`
                        : "Off"}
                    </dd>
                  </div>

                  <div>
                    <dt>Vibration</dt>
                    <dd>{answers.notificationStyle}</dd>
                  </div>

                  <div>
                    <dt>Widgets</dt>
                    <dd>
                      {answers.widgets.length
                        ? answers.widgets.join(", ")
                        : "None"}
                    </dd>
                  </div>
                </dl>
              )}

              {draftError && (
                <p
                  className="setup-wizard-notice"
                  role="status"
                >
                  {draftError}
                </p>
              )}

              {setupError && (
                <p
                  className="setup-wizard-error setup-wizard-submit-error"
                  role="alert"
                >
                  {setupError}
                </p>
              )}
            </div>

            <footer className="setup-wizard-footer">
              <span className="setup-wizard-footer-start">
                {step > 0 && (
                  <button
                    type="button"
                    className="setup-wizard-secondary"
                    onClick={goBack}
                  >
                    Back
                  </button>
                )}
              </span>

              <span className="setup-wizard-footer-end">
                {step > 0 &&
                  current.optional !== false &&
                  !isSummary && (
                    <button
                      type="button"
                      className="setup-wizard-skip"
                      onClick={skipStep}
                    >
                      Skip for now
                    </button>
                  )}

                <button
                  type="submit"
                  className="setup-wizard-primary"
                  disabled={isSaving}
                >
                  {isSaving
                    ? "Saving…"
                    : isSummary
                      ? "Finish setup"
                      : step === 0
                        ? "Get started"
                        : "Continue"}
                </button>
              </span>
            </footer>
          </form>
        </div>
      </section>
    </main>
  );
}
