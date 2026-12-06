
import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  getGwaRecords,
  saveGwaRecord,
  deleteGwaRecord,
} from "../services/api";
import { parseGwaDocument } from "../utils/parseGwaDocument.js";
import { readStudyText } from "../utils/readStudyText.js";
import "../styles/gwa.css";
import { useFeedback } from "../components/feedback-context.js";
import SkeletonBlock from "../components/SkeletonBlock.jsx";
import { ModalCloseButton } from "../components/ModalControls.jsx";
import "../styles/modal-system.css";

function GraduationCap() {
  return (
    <svg viewBox="0 0 96 76" aria-hidden="true">
      <path d="M5 24 48 7l43 17-43 18L5 24Z" fill="currentColor" />
      <path d="m22 34 26 11 26-11v20L48 65 22 54V34Z" fill="currentColor" />
      <path d="M88 27v25" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
      <circle cx="88" cy="56" r="5" fill="currentColor" />
    </svg>
  );
}

function createEmptySubject() {
  return {
    id: `${Date.now()}-${Math.random()}`,
    name: "",
    units: "",
    grade: "",
  };
}

function mapSavedSubjects(subjects = []) {
  return subjects.map((subject, index) => ({
    id: subject.id || index,
    name: subject.subjectName,
    units: Number(subject.units),
    grade: Number(subject.grade),
  }));
}

function mapImportedSubjects(subjects = []) {
  return subjects.map((subject) => ({
    id: `${Date.now()}-${Math.random()}`,
    name: subject.name,
    units: String(subject.units),
    grade: String(subject.grade),
  }));
}

function getGuestId() {
  let guestId = localStorage.getItem("skwela_guest_id");

  if (!guestId) {
    guestId = `guest-${window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
    localStorage.setItem("skwela_guest_id", guestId);
  }

  return guestId;
}

function getGuestGwaStorageKey(guestId) {
  return `skwela_${guestId}_gwa_records`;
}

function readGuestGwaRecords(guestId) {
  try {
    const saved = localStorage.getItem(getGuestGwaStorageKey(guestId));
    const parsed = saved ? JSON.parse(saved) : [];

    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.error("Could not load guest GWA records.", error);
    return [];
  }
}

function saveGuestGwaRecords(guestId, records) {
  localStorage.setItem(
    getGuestGwaStorageKey(guestId),
    JSON.stringify(records)
  );
}

function SubjectEntryTable({ subjects, onUpdate, onRemove, disabled }) {
  return (
    <div className="gwa-calculator-table">
      <div
        className="gwa-calculator-row gwa-calculator-columns"
        aria-hidden="true"
      >
        <span>Subject</span>
        <span>No. of units</span>
        <span>Final Grade</span>
        <span />
      </div>

      {subjects.map((subject) => (
        <div className="gwa-calculator-row" key={subject.id}>
          <input
            type="text"
            aria-label="Subject name"
            value={subject.name}
            disabled={disabled}
            onChange={(event) =>
              onUpdate(subject.id, "name", event.target.value)
            }
            placeholder="e.g., Application Development"
          />

          <input
            type="number"
            aria-label="Number of units"
            min="0.5"
            step="0.5"
            value={subject.units}
            disabled={disabled}
            placeholder="Units"
            onChange={(event) =>
              onUpdate(subject.id, "units", event.target.value)
            }
          />

          <input
            type="number"
            aria-label="Final grade"
            min="1"
            max="5"
            step="0.01"
            value={subject.grade}
            disabled={disabled}
            onChange={(event) =>
              onUpdate(subject.id, "grade", event.target.value)
            }
            placeholder="Grade"
          />

          <button
            type="button"
            aria-label={`Remove ${subject.name || "subject row"}`}
            disabled={disabled}
            onClick={() => onRemove(subject.id)}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

export default function GwaCalculato() {
  const feedback = useFeedback();
  const navigate = useNavigate();

  const [isGuest] = useState(
    () =>
      localStorage.getItem("skwela_guest_session") === "true" &&
      !localStorage.getItem("skwela_token")
  );

  const [guestId] = useState(() => (isGuest ? getGuestId() : null));

  const [subjects, setSubjects] = useState([]);
  const [records, setRecords] = useState([]);
  const [selectedRecordId, setSelectedRecordId] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [entryScreen, setEntryScreen] = useState("choose");
  const [draftSubjects, setDraftSubjects] = useState([]);
  const [semester, setSemester] = useState("");

  const [calculatedGwa, setCalculatedGwa] = useState(null);
  const [previewSubjects, setPreviewSubjects] = useState([]);

  const [uploadDraftSubjects, setUploadDraftSubjects] = useState([]);
  const [uploadSemester, setUploadSemester] = useState("");
  const [uploadCalculatedGwa, setUploadCalculatedGwa] = useState(null);
  const [importedSemesters, setImportedSemesters] = useState([]);
  const [activeImportedSemester, setActiveImportedSemester] = useState(0);

  const [error, setError] = useState("");
  const [manualError, setManualError] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [importingGrades, setImportingGrades] = useState(false);
  const recordsLoadedRef = useRef(false);
  const recordsLoadStartedRef = useRef(false);

  const totalUnits = subjects.reduce(
    (total, subject) => total + Number(subject.units),
    0
  );

  const gwa = totalUnits
    ? subjects.reduce(
        (total, subject) =>
          total + Number(subject.grade) * Number(subject.units),
        0
      ) / totalUnits
    : null;

  async function loadRecords() {
    try {
      if (!recordsLoadedRef.current) {
        setLoading(true);
      }
      setError("");

      let savedRecords = [];

      if (isGuest) {
        savedRecords = readGuestGwaRecords(guestId);
      } else {
        const response = await getGwaRecords();
        savedRecords = Array.isArray(response) ? response : [];
      }

      setRecords(savedRecords);

      if (savedRecords.length > 0) {
        const selected =
          savedRecords.find(
            (record) => String(record.id) === String(selectedRecordId)
          ) || savedRecords[0];

        setSelectedRecordId(String(selected.id));
        setSubjects(mapSavedSubjects(selected.subjects));
      } else {
        setSelectedRecordId("");
        setSubjects([]);
      }
    } catch (err) {
      setError(err.message || "Unable to load GWA records.");
      feedback.error(err.message || "Unable to load GWA records.");
    } finally {
      recordsLoadedRef.current = true;
      setLoading(false);
    }
  }

  useEffect(() => {
    if (recordsLoadStartedRef.current) return;

    recordsLoadStartedRef.current = true;
    loadRecords();
  }, []);

  useEffect(() => {
    if (!formOpen) return undefined;

    function handleEscape(event) {
      if (
        event.key === "Escape" &&
        !saving &&
        !importingGrades
      ) {
        setFormOpen(false);
      }
    }

    window.addEventListener("keydown", handleEscape);

    return () => window.removeEventListener("keydown", handleEscape);
  }, [formOpen, saving, importingGrades]);

  function openGradeOptions() {
    setEntryScreen("choose");
    setImportedSemesters([]);
    setActiveImportedSemester(0);
    setUploadDraftSubjects([]);
    setUploadSemester("");
    setUploadCalculatedGwa(null);
    setManualError("");
    setUploadError("");
    setFormOpen(true);
  }

  function openManualWorkflow(editing = false) {
    const rows =
      editing && subjects.length
        ? subjects.map((subject) => ({
            id: `${Date.now()}-${Math.random()}`,
            name: subject.name,
            units: String(subject.units),
            grade: String(subject.grade),
          }))
        : [createEmptySubject()];

    const selectedRecord = records.find(
      (record) => String(record.id) === selectedRecordId
    );

    setEntryScreen("manual");
    setDraftSubjects(rows);
    setSemester(editing ? selectedRecord?.semester || "" : "");
    setCalculatedGwa(null);
    setPreviewSubjects([]);
    setManualError("");
    setFormOpen(true);
  }

  function openUploadWorkflow() {
    if (isGuest) {
      feedback.info(
        "Grade sheet uploads require a registered Skwela account. You can continue by entering your grades manually.",
        {
          title: "Registered Account Required",
          confirmLabel: "Continue",
        }
      );
      return;
    }

    setEntryScreen("upload");
    setUploadError("");
  }

  function backToOptions() {
    setEntryScreen("choose");
    setManualError("");
    setUploadError("");
  }

  function closeForm() {
    if (saving || importingGrades) return;

    setFormOpen(false);
    setError("");
    setImportedSemesters([]);
    setActiveImportedSemester(0);
    setUploadDraftSubjects([]);
    setUploadSemester("");
    setUploadCalculatedGwa(null);
    setManualError("");
    setUploadError("");
  }

  function calculateSubjects(rows) {
    const populatedRows = rows.filter(
      (subject) =>
        subject.name.trim() ||
        subject.grade !== "" ||
        subject.units !== ""
    );

    if (populatedRows.length === 0) {
      throw new Error("Add at least one subject with a grade.");
    }

    const nextSubjects = [];

    for (const subject of populatedRows) {
      const numericGrade = Number(subject.grade);
      const numericUnits = Number(subject.units);

      if (!subject.name.trim()) {
        throw new Error("Enter a subject name for each row with values.");
      }

      if (
        subject.grade === "" ||
        !Number.isFinite(numericGrade) ||
        numericGrade < 1 ||
        numericGrade > 5
      ) {
        throw new Error("Enter a grade from 1.00 to 5.00 for each subject.");
      }

      if (
        subject.units === "" ||
        !Number.isFinite(numericUnits) ||
        numericUnits <= 0
      ) {
        throw new Error("Units must be greater than zero.");
      }

      nextSubjects.push({
        name: subject.name.trim(),
        grade: numericGrade,
        units: numericUnits,
      });
    }

    const unitsTotal = nextSubjects.reduce(
      (total, subject) => total + subject.units,
      0
    );

    const nextGwa =
      nextSubjects.reduce(
        (total, subject) => total + subject.grade * subject.units,
        0
      ) / unitsTotal;

    return { nextSubjects, nextGwa };
  }

  function calculateGwa(event) {
    event.preventDefault();

    try {
      const { nextSubjects, nextGwa } = calculateSubjects(draftSubjects);

      setPreviewSubjects(nextSubjects);
      setCalculatedGwa(nextGwa);
      setManualError("");

      feedback.success("Your GWA has been calculated.");
    } catch (err) {
      setManualError(err.message);
      feedback.warning(
        err.message || "Check the subject details and try again."
      );
    }
  }

  function captureCurrentImportedSemester() {
    if (!importedSemesters.length) return [];

    return importedSemesters.map((item, index) =>
      index === activeImportedSemester
        ? {
            ...item,
            semester: uploadSemester,
            subjects: uploadDraftSubjects,
          }
        : item
    );
  }

  function handleImportedSemesterChange(event) {
    const nextIndex = Number(event.target.value);

    const updatedSemesters = captureCurrentImportedSemester();
    setImportedSemesters(updatedSemesters);

    const nextSemester = updatedSemesters[nextIndex];

    if (!nextSemester) return;

    setActiveImportedSemester(nextIndex);
    setUploadSemester(nextSemester.semester);
    setUploadDraftSubjects(nextSemester.subjects);
    setUploadError("");

    try {
      const { nextGwa } = calculateSubjects(nextSemester.subjects);
      setUploadCalculatedGwa(nextGwa);
    } catch (err) {
      setUploadCalculatedGwa(null);
      setUploadError(err.message);
      feedback.warning(err.message || "Review the extracted grades.");
    }
  }

  function calculateUploadedGrades(event) {
    event.preventDefault();

    try {
      const { nextGwa } = calculateSubjects(uploadDraftSubjects);
      setUploadCalculatedGwa(nextGwa);
      setImportedSemesters(captureCurrentImportedSemester());
      setUploadError("");
      feedback.success("The uploaded grades have been calculated.");
    } catch (err) {
      setUploadError(err.message);
      feedback.warning(err.message || "Check the extracted grades and try again.");
    }
  }

  async function handleGradeFileChange(event) {
    if (isGuest) {
      event.currentTarget.value = "";
      feedback.info(
        "Grade sheet uploads require a registered Skwela account. You can continue by entering your grades manually.",
        {
          title: "Registered Account Required",
          confirmLabel: "Continue",
        }
      );
      return;
    }

    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";

    if (!file) return;

    setImportingGrades(true);
    setUploadCalculatedGwa(null);
    setUploadDraftSubjects([]);
    setUploadSemester("");
    setImportedSemesters([]);
    setUploadError("");

    try {
      if (file.size > 25 * 1024 * 1024) {
        throw new Error("Choose a grade file smaller than 25 MB.");
      }

      const extension = file.name.split(".").pop()?.toLowerCase();

      const supportedFormats = [
        "csv",
        "pdf",
        "docx",
        "txt",
        "jpg",
        "jpeg",
        "png",
        "webp",
      ];

      if (!supportedFormats.includes(extension)) {
        throw new Error(
          "Choose a CSV, PDF, DOCX, TXT, JPG, JPEG, PNG, or WEBP file."
        );
      }

      const text =
        extension === "csv"
          ? await file.text()
          : await readStudyText(file, { preserveLayout: true });

      if (!text.trim()) {
        throw new Error("No readable grade information was found.");
      }

      const parsedResult = parseGwaDocument(text);

      const semesterGroups = parsedResult.semesters.map((item) => ({
        semester: item.semester || "",
        subjects: mapImportedSubjects(item.subjects),
      }));

      if (!semesterGroups.length) {
        throw new Error("No semester records were found in the uploaded file.");
      }

      setImportedSemesters(semesterGroups);
      setActiveImportedSemester(0);

      const firstSemester = semesterGroups[0];

      setUploadSemester(firstSemester.semester);
      setUploadDraftSubjects(firstSemester.subjects);

      const { nextGwa } = calculateSubjects(firstSemester.subjects);
      setUploadCalculatedGwa(nextGwa);

      if (!parsedResult.hasSemesterHeading) {
        setUploadSemester("");
      }

      feedback.success(
        parsedResult.hasSemesterHeading
          ? `Detected ${semesterGroups.length} semester(s). Review each semester before saving.`
          : "Grades extracted. Enter the semester name before saving."
      );
    } catch (err) {
      setUploadError(err.message || "Unable to read the grade file.");
      feedback.error(err.message || "Unable to read the grade file.");
    } finally {
      setImportingGrades(false);
    }
  }

  async function handleSaveRecord() {
    try {
      if (entryScreen === "upload") setUploadError("");
      else setManualError("");

      let recordsToSave = [];

      if (entryScreen === "upload") {
        if (isGuest) {
          feedback.info(
            "Grade sheet uploads require a registered Skwela account. You can continue by entering your grades manually.",
            {
              title: "Registered Account Required",
              confirmLabel: "Continue",
            }
          );
          return;
        }

        if (!importedSemesters.length) {
          throw new Error("Upload a grade sheet before saving.");
        }

        if (uploadCalculatedGwa === null) {
          throw new Error("Calculate the current semester before saving.");
        }

        const updatedSemesters = captureCurrentImportedSemester();

        recordsToSave = updatedSemesters.map((item, index) => {
          const semesterName = item.semester.trim();

          if (!semesterName) {
            throw new Error(
              `Enter the semester name for semester ${index + 1}.`
            );
          }

          const { nextSubjects } = calculateSubjects(item.subjects);

          return {
            semester: semesterName,
            subjects: nextSubjects,
          };
        });
      } else {
        if (!semester.trim()) {
          throw new Error("Enter the semester before saving.");
        }

        if (calculatedGwa === null || previewSubjects.length === 0) {
          throw new Error("Calculate your GWA first.");
        }

        recordsToSave = [
          {
            semester: semester.trim(),
            subjects: previewSubjects,
          },
        ];
      }

      if (!recordsToSave.length) {
        throw new Error("There are no semester records to save.");
      }

      setSaving(true);

      if (isGuest) {
        const currentRecords = readGuestGwaRecords(guestId);

        const newRecords = recordsToSave.map((item) => ({
          id: `guest-gwa-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          semester: item.semester,
          subjects: item.subjects.map((subject) => ({
            subjectName: subject.name,
            units: subject.units,
            grade: subject.grade,
          })),
        }));

        const updatedRecords = [...currentRecords, ...newRecords];

        saveGuestGwaRecords(guestId, updatedRecords);

        setRecords(updatedRecords);

        const latestRecord = newRecords[newRecords.length - 1];

        setSelectedRecordId(String(latestRecord.id));
        setSubjects(mapSavedSubjects(latestRecord.subjects));

        setFormOpen(false);
        setCalculatedGwa(null);
        setPreviewSubjects([]);
        setSemester("");
        setManualError("");

        feedback.success("Your GWA record has been saved on this device.");
        return;
      }

      feedback.loading("Saving your semester records...");

      let lastResponse = null;

      for (const item of recordsToSave) {
        const record = {
          semester: item.semester,
          subjects: item.subjects.map((subject) => ({
            subjectName: subject.name,
            units: subject.units,
            grade: subject.grade,
          })),
        };

        lastResponse = await saveGwaRecord(record);
      }

      await loadRecords();

      if (lastResponse?.id) {
        setSelectedRecordId(String(lastResponse.id));
        setSubjects(mapSavedSubjects(lastResponse.subjects));
      }

      setFormOpen(false);
      setCalculatedGwa(null);
      setPreviewSubjects([]);
      setSemester("");
      setUploadSemester("");
      setUploadDraftSubjects([]);
      setUploadCalculatedGwa(null);
      setImportedSemesters([]);
      setActiveImportedSemester(0);
      setManualError("");
      setUploadError("");

      feedback.success(
        recordsToSave.length === 1
          ? "Your semester record has been saved."
          : `Successfully saved ${recordsToSave.length} semester records.`
      );
    } catch (err) {
      const message = err.message || "Unable to save your GWA record.";

      if (entryScreen === "upload") setUploadError(message);
      else setManualError(message);

      feedback.error(message);
    } finally {
      setSaving(false);
    }
  }

  function handleSelectRecord(event) {
    const recordId = event.target.value;
    setSelectedRecordId(recordId);

    const selected = records.find(
      (record) => String(record.id) === recordId
    );

    setSubjects(selected ? mapSavedSubjects(selected.subjects) : []);
  }

  async function handleDeleteRecord() {
    if (!selectedRecordId) return;

    const confirmed = await feedback.confirm({
      title: "Delete semester record?",
      message:
        "This semester and its saved subject grades will be permanently removed.",
      confirmLabel: "Delete record",
      danger: true,
    });

    if (!confirmed) return;

    try {
      setError("");

      if (isGuest) {
        const remainingRecords = records.filter(
          (record) => String(record.id) !== selectedRecordId
        );

        saveGuestGwaRecords(guestId, remainingRecords);
        setRecords(remainingRecords);

        if (remainingRecords.length > 0) {
          const nextRecord = remainingRecords[0];

          setSelectedRecordId(String(nextRecord.id));
          setSubjects(mapSavedSubjects(nextRecord.subjects));
        } else {
          setSelectedRecordId("");
          setSubjects([]);
        }

        feedback.success("Your GWA record has been deleted.");
        return;
      }

      feedback.loading("Deleting your semester record...");

      await deleteGwaRecord(selectedRecordId);

      const remainingRecords = records.filter(
        (record) => String(record.id) !== selectedRecordId
      );

      setRecords(remainingRecords);

      if (remainingRecords.length > 0) {
        const nextRecord = remainingRecords[0];

        setSelectedRecordId(String(nextRecord.id));
        setSubjects(mapSavedSubjects(nextRecord.subjects));
      } else {
        setSelectedRecordId("");
        setSubjects([]);
      }

      feedback.success("The semester record has been deleted.");
    } catch (err) {
      setError(err.message || "Unable to delete the record.");
      feedback.error(err.message || "Unable to delete the record.");
    }
  }

  async function resetCalculator() {
    const confirmed = await feedback.confirm({
      title: "Reset this calculation?",
      message:
        "Your current draft subjects and calculated result will be cleared.",
      confirmLabel: "Reset calculation",
      danger: true,
    });

    if (!confirmed) return;

    if (entryScreen === "upload") {
      setUploadDraftSubjects([]);
      setUploadSemester("");
      setUploadCalculatedGwa(null);
      setImportedSemesters([]);
      setActiveImportedSemester(0);
    } else {
      setDraftSubjects([createEmptySubject()]);
      setCalculatedGwa(null);
      setPreviewSubjects([]);
      setSemester("");
    }

    if (entryScreen === "upload") setUploadError("");
    else setManualError("");
  }

  function updateDraftSubject(id, field, value) {
    setDraftSubjects((current) =>
      current.map((subject) =>
        subject.id === id
          ? { ...subject, [field]: value }
          : subject
      )
    );

    setCalculatedGwa(null);
    setPreviewSubjects([]);
    setManualError("");
  }

  function updateUploadedSubject(id, field, value) {
    setUploadDraftSubjects((current) =>
      current.map((subject) =>
        subject.id === id
          ? { ...subject, [field]: value }
          : subject
      )
    );

    setUploadCalculatedGwa(null);
    setUploadError("");
  }

  const uploadReviewReady =
    entryScreen === "upload" && importedSemesters.length > 0;

  return (
    <main className="gwa-page">
      {records.length > 0 && (
        <div className="gwa-history-bar">
          <label htmlFor="gwa-semester-history">
            Previous Semesters
          </label>

          <select
            id="gwa-semester-history"
            value={selectedRecordId}
            onChange={handleSelectRecord}
          >
            {records.map((record) => (
              <option key={record.id} value={record.id}>
                {record.semester}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleDeleteRecord}
            disabled={!selectedRecordId}
          >
            Delete Record
          </button>
        </div>
      )}

      {loading ? (
        <section className="gwa-skeleton skwela-skeleton skwela-skeleton-panel" role="status" aria-busy="true" aria-label="Loading your GWA records">
          <SkeletonBlock className="gwa-skeleton-title" />
          {[0, 1, 2, 3].map((row) => (
            <div className="gwa-skeleton-row" key={row}>
              <SkeletonBlock className="gwa-skeleton-cell" />
              <SkeletonBlock className="gwa-skeleton-cell" />
              <SkeletonBlock className="gwa-skeleton-cell" />
              <SkeletonBlock className="gwa-skeleton-cell" />
            </div>
          ))}
        </section>
      ) : subjects.length === 0 ? (
        <section className="gwa-empty" aria-label="No subjects added">
          <GraduationCap />
          <h2>No subjects yet</h2>
          <p>Add a subject to start calculating your grade.</p>
        </section>
      ) : (
        <section className="gwa-subjects" aria-label="GWA calculator">
          <div className="gwa-summary">
            <span className="gwa-summary-label">
              SEMESTER AVERAGE
            </span>

            <div className="gwa-summary-main">
              <strong>{gwa.toFixed(2)}</strong>

              {gwa <= 1.75 && (
                <span className="gwa-champion">
                  Academic Champion
                </span>
              )}

              <button
                type="button"
                className="gwa-edit-grades"
                onClick={() => openManualWorkflow(true)}
              >
                <span aria-hidden="true">▱</span> Edit Grades
              </button>
            </div>

            <small>Total Units: {totalUnits} units</small>
          </div>

          <div className="gwa-subjects-panel">
            <header>
              <strong>CALCULATED SUBJECTS</strong>
              <span>{subjects.length} Subjects</span>
            </header>

            <div className="gwa-subject-list">
              {subjects.map((subject) => (
                <article
                  className="gwa-subject-card"
                  key={subject.id}
                >
                  <div>
                    <h2>{subject.name}</h2>
                    <p>
                      {subject.units}{" "}
                      {subject.units === 1 ? "Unit" : "Units"}
                    </p>
                  </div>

                  <strong>{subject.grade.toFixed(2)}</strong>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {error && !formOpen && (
        <p className="gwa-form-error" role="alert">
          {error}
        </p>
      )}

      <button
        className="gwa-floating-add"
        type="button"
        aria-label="Add subject"
        title="Choose how to add grades"
        onClick={openGradeOptions}
      >
        +
      </button>

      {formOpen && entryScreen === "choose" && (
        <div
          className="gwa-modal-overlay skwela-modal-overlay"
          onClick={(event) => {
            if (
              event.target === event.currentTarget &&
              !saving &&
              !importingGrades
            ) {
              closeForm();
            }
          }}
        >
          <section
            className="gwa-modal gwa-workflow-picker skwela-modal-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="gwa-workflow-title"
          >
            <header className="gwa-workflow-header">
              <div>
                <h2 id="gwa-workflow-title">Add your grades</h2>
                <p>
                  Choose how you would like to enter your semester grades.
                </p>
              </div>

              <ModalCloseButton onClick={closeForm} />
            </header>

            <div className="gwa-workflow-options">
              <button
                type="button"
                className="gwa-workflow-option gwa-workflow-option--upload"
                onClick={openUploadWorkflow}
              >
                <span className="gwa-workflow-icon skwela-modal-option-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none">
                    <path d="M12 16V4m0 0L7 9m5-5 5 5M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5" />
                  </svg>
                </span>

                <span className="gwa-workflow-copy">
                  <strong>Upload Grade Sheet</strong>
                  <small>
                    {isGuest
                      ? "Register an account first to upload and automatically extract your grades."
                      : "Upload a grade sheet or picture and automatically extract your subjects, units, and grades."}
                  </small>
                </span>

                <span className="gwa-workflow-arrow" aria-hidden="true">
                  ›
                </span>
              </button>

              <button
                type="button"
                className="gwa-workflow-option gwa-workflow-option--manual"
                onClick={() => openManualWorkflow()}
              >
                <span className="gwa-workflow-icon skwela-modal-option-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none">
                    <path d="m4 16.5-.8 4.3 4.3-.8L19.8 7.7a2.1 2.1 0 0 0-3-3L4 16.5Z" />
                    <path d="m14.8 6.7 3 3" />
                  </svg>
                </span>

                <span className="gwa-workflow-copy">
                  <strong>Enter Grades Manually</strong>
                  <small>
                    Manually enter your subjects, units, and final grades to
                    calculate your GWA.
                  </small>
                </span>

                <span className="gwa-workflow-arrow" aria-hidden="true">
                  ›
                </span>
              </button>
            </div>

          </section>
        </div>
      )}

      {formOpen && entryScreen !== "choose" && (
        <div
          className="gwa-modal-overlay skwela-modal-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeForm();
          }}
        >
          <form
            className="gwa-modal gwa-calculator-modal skwela-modal-panel"
            role="dialog"
            aria-modal="true"
            onSubmit={
              entryScreen === "upload"
                ? calculateUploadedGrades
                : calculateGwa
            }
            aria-labelledby="gwa-form-title"
          >
            <header className="gwa-calculator-header">
              <div>
                <h2 id="gwa-form-title">
                  {entryScreen === "upload"
                    ? "Upload Grade Sheet"
                    : "Enter Grades Manually"}
                </h2>

                <p>
                  {entryScreen === "upload"
                    ? "Upload and review extracted grades before saving."
                    : "Enter your semester, subjects, units, and final grades."}
                </p>
              </div>

              <div className="gwa-workflow-header-actions">
                <button
                  type="button"
                  className="gwa-workflow-back"
                  onClick={backToOptions}
                  disabled={saving || importingGrades}
                  aria-label="Back to grade entry options"
                >
                  <span aria-hidden="true">←</span> Back
                </button>
              </div>
              <ModalCloseButton
                onClick={closeForm}
                disabled={saving || importingGrades}
              />
            </header>

            {entryScreen === "upload" && (
              <div className="gwa-grade-import">
                <label className="gwa-file-upload">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      d="M12 16V4m0 0L7 9m5-5 5 5M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>

                  <span>
                    <strong>
                      Upload grades to calculate automatically
                    </strong>
                    <small id="gwa-upload-help">
                      CSV, PDF, DOCX, TXT, JPG, JPEG, PNG, or WEBP. Upload a
                      clear grade sheet.
                    </small>
                  </span>

                  <input
                    type="file"
                    accept=".csv,.pdf,.docx,.txt,.jpg,.jpeg,.png,.webp"
                    aria-label="Upload a grade file or picture"
                    aria-describedby="gwa-upload-help"
                    disabled={importingGrades || saving || isGuest}
                    onChange={handleGradeFileChange}
                  />
                </label>

                {importingGrades && (
                  <div
                    className="gwa-upload-progress"
                    role="status"
                    aria-live="polite"
                  >
                    <span
                      className="gwa-upload-spinner"
                      aria-hidden="true"
                    />
                    Reading your file or picture and extracting grades...
                  </div>
                )}
              </div>
            )}

            {(entryScreen === "manual" || uploadReviewReady) && (
              <>
                {entryScreen === "upload" && importedSemesters.length > 1 && (
                  <div className="gwa-semester-input">
                    <label htmlFor="gwa-imported-semesters">
                      Detected Semesters
                    </label>

                    <select
                      id="gwa-imported-semesters"
                      value={activeImportedSemester}
                      onChange={handleImportedSemesterChange}
                    >
                      {importedSemesters.map((item, index) => (
                        <option key={index} value={index}>
                          {item.semester || `Semester ${index + 1}`}
                        </option>
                      ))}
                    </select>

                    <small>
                      Review the subjects and grades for each semester before
                      saving. Each semester will be saved separately.
                    </small>
                  </div>
                )}

                <div className="gwa-semester-input">
                  <label
                    htmlFor={
                      entryScreen === "upload"
                        ? "gwa-upload-semester"
                        : "gwa-semester"
                    }
                  >
                    Semester / School Year
                  </label>

                  <input
                    id={
                      entryScreen === "upload"
                        ? "gwa-upload-semester"
                        : "gwa-semester"
                    }
                    type="text"
                    value={entryScreen === "upload" ? uploadSemester : semester}
                    onChange={(event) => {
                      if (entryScreen === "upload") {
                        setUploadSemester(event.target.value);
                        setUploadCalculatedGwa(null);
                      } else {
                        setSemester(event.target.value);
                      }
                    }}
                    placeholder="e.g., 1st Semester, SY 2026-2027"
                    disabled={saving || importingGrades}
                  />
                </div>
              </>
            )}

            {(entryScreen === "manual" || uploadReviewReady) && (
              <SubjectEntryTable
                subjects={
                  entryScreen === "upload"
                    ? uploadDraftSubjects
                    : draftSubjects
                }
                onUpdate={
                  entryScreen === "upload"
                    ? updateUploadedSubject
                    : updateDraftSubject
                }
                onRemove={(id) => {
                  if (entryScreen === "upload") {
                    setUploadDraftSubjects((current) =>
                      current.filter((subject) => subject.id !== id)
                    );
                    setUploadCalculatedGwa(null);
                  } else {
                    setDraftSubjects((current) =>
                      current.filter((subject) => subject.id !== id)
                    );
                    setCalculatedGwa(null);
                    setPreviewSubjects([]);
                  }
                }}
                disabled={importingGrades || saving}
              />
            )}

            {(entryScreen === "upload" ? uploadError : manualError) && (
              <p className="gwa-form-error" role="alert">
                {entryScreen === "upload" ? uploadError : manualError}
              </p>
            )}

            {(entryScreen === "upload"
              ? uploadCalculatedGwa
              : calculatedGwa) !== null && (
              <div className="gwa-calculator-result" role="status">
                <span>Grade Weighted Average:</span>

                <strong>
                  {(entryScreen === "upload"
                    ? uploadCalculatedGwa
                    : calculatedGwa).toFixed(2)}
                </strong>

                <small>
                  {(entryScreen === "upload"
                    ? uploadCalculatedGwa
                    : calculatedGwa) <= 1.75
                    ? "Academic Champion"
                    : ""}
                </small>
              </div>
            )}

            {(entryScreen === "manual" || uploadReviewReady) && (
              <div
                className={`gwa-calculator-actions${
                  entryScreen === "upload"
                    ? " gwa-calculator-actions--upload"
                    : ""
                }`}
              >
                {entryScreen === "manual" && (
                  <button
                    type="button"
                    className="gwa-calculator-add"
                    disabled={importingGrades || saving}
                    onClick={() =>
                      setDraftSubjects((current) => [
                        ...current,
                        createEmptySubject(),
                      ])
                    }
                  >
                    <span aria-hidden="true">+</span> Add Subject
                  </button>
                )}

                <button
                  type="submit"
                  className="gwa-calculate"
                  disabled={importingGrades || saving}
                >
                  Calculate
                </button>

                <button
                  type="button"
                  className="gwa-reset"
                  disabled={importingGrades || saving}
                  onClick={resetCalculator}
                >
                  {entryScreen === "upload" ? "Clear Upload" : "Reset"}
                </button>

                <button
                  type="button"
                  className="gwa-save-semester"
                  onClick={handleSaveRecord}
                  disabled={
                    saving ||
                    importingGrades ||
                    (entryScreen === "upload"
                      ? uploadCalculatedGwa === null
                      : calculatedGwa === null)
                  }
                >
                  {saving
                    ? "Saving..."
                    : entryScreen === "upload" && importedSemesters.length > 1
                      ? `Save ${importedSemesters.length} Semesters`
                      : "Save Semester"}
                </button>
              </div>
            )}

          </form>
        </div>
      )}
    </main>
  );
}
