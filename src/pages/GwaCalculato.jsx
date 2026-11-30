
import { useState, useEffect } from "react";
import {
  getGwaRecords,
  saveGwaRecord,
  deleteGwaRecord,
} from "../services/api";
import { parseGwaDocument } from "../utils/parseGwaDocument.js";
import { readStudyText } from "../utils/readStudyText.js";
import "../styles/gwa.css";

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
    units: "3",
    grade: "",
  };
}

export default function GwaCalculato() {
  const [subjects, setSubjects] = useState([]);
  const [records, setRecords] = useState([]);
  const [selectedRecordId, setSelectedRecordId] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [draftSubjects, setDraftSubjects] = useState([]);
  const [semester, setSemester] = useState("");

  const [calculatedGwa, setCalculatedGwa] = useState(null);
  const [previewSubjects, setPreviewSubjects] = useState([]);

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [importingGrades, setImportingGrades] = useState(false);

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

  // Load saved GWA records from SQL Server
  async function loadRecords() {
    try {
      setLoading(true);
      setError("");

      const response = await getGwaRecords();
      const savedRecords = Array.isArray(response) ? response : [];

      setRecords(savedRecords);

      if (savedRecords.length > 0) {
        const selected = savedRecords.find(
          (record) => String(record.id) === String(selectedRecordId)
        ) || savedRecords[0];

        setSelectedRecordId(String(selected.id));
        setSubjects(
          (selected.subjects || []).map((subject, index) => ({
            id: subject.id || index,
            name: subject.subjectName,
            units: Number(subject.units),
            grade: Number(subject.grade),
          }))
        );
      } else {
        setSelectedRecordId("");
        setSubjects([]);
      }
    } catch (err) {
      setError(err.message || "Unable to load GWA records.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRecords();
  }, []);

  // Open the calculator form
  function openForm() {
    const rows = subjects.length
      ? subjects.map((subject) => ({
          id: `${Date.now()}-${Math.random()}`,
          name: subject.name,
          units: String(subject.units),
          grade: String(subject.grade),
        }))
      : [createEmptySubject()];

    setDraftSubjects(rows);
    setSemester("");
    setCalculatedGwa(null);
    setPreviewSubjects([]);
    setError("");
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setError("");
  }

  function calculateSubjects(rows) {
    const populatedRows = rows.filter(
      (subject) =>
        subject.name.trim() ||
        subject.grade !== "" ||
        subject.units !== "3"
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
        !Number.isFinite(numericGrade) ||
        numericGrade < 1 ||
        numericGrade > 5
      ) {
        throw new Error("Enter a grade from 1.00 to 5.00 for each subject.");
      }

      if (!Number.isFinite(numericUnits) || numericUnits <= 0) {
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

  // Validate and calculate GWA
  function calculateGwa(event) {
    event.preventDefault();

    try {
      const { nextSubjects, nextGwa } = calculateSubjects(draftSubjects);
      setPreviewSubjects(nextSubjects);
      setCalculatedGwa(nextGwa);
      setError("");
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleGradeFileChange(event) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;

    setImportingGrades(true);
    setCalculatedGwa(null);
    setPreviewSubjects([]);
    setError("");

    try {
      if (file.size > 25 * 1024 * 1024) {
        throw new Error("Choose a grade file smaller than 25 MB.");
      }

      const extension = file.name.split(".").pop()?.toLowerCase();
      if (!["csv", "pdf", "docx", "txt"].includes(extension)) {
        throw new Error("Choose a CSV, PDF, DOCX, or TXT grade file.");
      }

      const text = extension === "csv"
        ? await file.text()
        : await readStudyText(file, { preserveLayout: true });
      const importedSubjects = parseGwaDocument(text).map((subject) => ({
        ...subject,
        id: `${Date.now()}-${Math.random()}`,
      }));
      const { nextSubjects, nextGwa } = calculateSubjects(importedSubjects);

      setDraftSubjects(importedSubjects);
      setPreviewSubjects(nextSubjects);
      setCalculatedGwa(nextGwa);
    } catch (err) {
      setError(err.message || "Unable to read the grade file.");
    } finally {
      setImportingGrades(false);
    }
  }

  // Save semester and subjects to SQL Server
  async function handleSaveRecord() {
    if (!semester.trim()) {
      setError("Enter the semester before saving.");
      return;
    }

    if (calculatedGwa === null || previewSubjects.length === 0) {
      setError("Calculate your GWA first.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      const newRecord = {
        semester: semester.trim(),
        subjects: previewSubjects.map((subject) => ({
          subjectName: subject.name,
          units: subject.units,
          grade: subject.grade,
        })),
      };

      const response = await saveGwaRecord(newRecord);

      await loadRecords();

      if (response?.id) {
        setSelectedRecordId(String(response.id));
        setSubjects(
          (response.subjects || []).map((subject, index) => ({
            id: subject.id || index,
            name: subject.subjectName,
            units: Number(subject.units),
            grade: Number(subject.grade),
          }))
        );
      }

      setFormOpen(false);
      setCalculatedGwa(null);
      setPreviewSubjects([]);
      setSemester("");
    } catch (err) {
      setError(err.message || "Unable to save your GWA record.");
    } finally {
      setSaving(false);
    }
  }

  // Select a previous semester
  function handleSelectRecord(event) {
    const recordId = event.target.value;
    setSelectedRecordId(recordId);

    const selected = records.find(
      (record) => String(record.id) === recordId
    );

    if (selected) {
      setSubjects(
        (selected.subjects || []).map((subject, index) => ({
          id: subject.id || index,
          name: subject.subjectName,
          units: Number(subject.units),
          grade: Number(subject.grade),
        }))
      );
    } else {
      setSubjects([]);
    }
  }

  // Delete a saved semester
  async function handleDeleteRecord() {
    if (!selectedRecordId) return;

    const confirmed = window.confirm(
      "Are you sure you want to delete this semester record?"
    );

    if (!confirmed) return;

    try {
      setError("");

      await deleteGwaRecord(selectedRecordId);

      const remainingRecords = records.filter(
        (record) => String(record.id) !== selectedRecordId
      );

      setRecords(remainingRecords);

      if (remainingRecords.length > 0) {
        const nextRecord = remainingRecords[0];

        setSelectedRecordId(String(nextRecord.id));
        setSubjects(
          (nextRecord.subjects || []).map((subject, index) => ({
            id: subject.id || index,
            name: subject.subjectName,
            units: Number(subject.units),
            grade: Number(subject.grade),
          }))
        );
      } else {
        setSelectedRecordId("");
        setSubjects([]);
      }
    } catch (err) {
      setError(err.message || "Unable to delete the record.");
    }
  }

  function resetCalculator() {
    setDraftSubjects([createEmptySubject()]);
    setCalculatedGwa(null);
    setPreviewSubjects([]);
    setError("");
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
    setError("");
  }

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
        <section className="gwa-empty">
          <p>Loading your GWA records...</p>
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
                onClick={openForm}
              >
                <span aria-hidden="true">▱</span> Edit Grades
              </button>
            </div>

            <small>
              Total Units: {totalUnits} units
            </small>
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
        title="Add subject"
        onClick={openForm}
      >
        +
      </button>

      {formOpen && (
        <div
          className="gwa-modal-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeForm();
          }}
        >
          <form
            className="gwa-modal gwa-calculator-modal"
            onSubmit={calculateGwa}
            aria-labelledby="gwa-form-title"
          >
            <header className="gwa-calculator-header">
              <div>
                <h2 id="gwa-form-title">
                  GWA Calculator
                </h2>
                <p>
                  Enter your semester, subjects, units, and final grades
                </p>
              </div>

              <button
                type="button"
                aria-label="Close"
                onClick={closeForm}
              >
                ×
              </button>
            </header>

            <div className="gwa-semester-input">
              <label htmlFor="gwa-semester">
                Semester / School Year
              </label>

              <input
                id="gwa-semester"
                type="text"
                value={semester}
                onChange={(event) => setSemester(event.target.value)}
                placeholder="e.g., 1st Semester, SY 2026-2027"
              />
            </div>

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
                  <strong>Upload grades to calculate automatically</strong>
                  <small id="gwa-upload-help">
                    CSV, PDF, DOCX, or TXT · one subject per row with units and grade
                  </small>
                </span>
                <input
                  type="file"
                  accept=".csv,.pdf,.docx,.txt"
                  aria-label="Upload a grade file"
                  aria-describedby="gwa-upload-help"
                  disabled={importingGrades}
                  onChange={handleGradeFileChange}
                />
              </label>

              {importingGrades && (
                <div className="gwa-upload-progress" role="status" aria-live="polite">
                  <span className="gwa-upload-spinner" aria-hidden="true" />
                  Reading grades and calculating your GWA...
                </div>
              )}
            </div>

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

              {draftSubjects.map((subject) => (
                <div
                  className="gwa-calculator-row"
                  key={subject.id}
                >
                  <input
                    type="text"
                    aria-label="Subject name"
                    value={subject.name}
                    disabled={importingGrades}
                    onChange={(event) =>
                      updateDraftSubject(
                        subject.id,
                        "name",
                        event.target.value
                      )
                    }
                    placeholder="e.g., Application Development"
                  />

                  <input
                    type="number"
                    aria-label="Number of units"
                    min="0.5"
                    step="0.5"
                    value={subject.units}
                    disabled={importingGrades}
                    placeholder="Units"
                    onChange={(event) =>
                      updateDraftSubject(
                        subject.id,
                        "units",
                        event.target.value
                      )
                    }
                  />

                  <input
                    type="number"
                    aria-label="Final grade"
                    min="1"
                    max="5"
                    step="0.01"
                    value={subject.grade}
                    disabled={importingGrades}
                    onChange={(event) =>
                      updateDraftSubject(
                        subject.id,
                        "grade",
                        event.target.value
                      )
                    }
                    placeholder="Grade"
                  />

                  <button
                    type="button"
                    aria-label={`Remove ${subject.name || "subject row"}`}
                    disabled={importingGrades}
                    onClick={() =>
                      setDraftSubjects((current) =>
                        current.filter(
                          (row) => row.id !== subject.id
                        )
                      )
                    }
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>

            {error && (
              <p className="gwa-form-error" role="alert">
                {error}
              </p>
            )}

            {calculatedGwa !== null && (
              <div
                className="gwa-calculator-result"
                role="status"
              >
                <span>Grade Weighted Average:</span>
                <strong>{calculatedGwa.toFixed(2)}</strong>
                <small>
                  {calculatedGwa <= 1.75
                    ? "Academic Champion"
                    : ""}
                </small>
              </div>
            )}

            <div className="gwa-calculator-actions">
              <button
                type="button"
                className="gwa-calculator-add"
                disabled={importingGrades}
                onClick={() =>
                  setDraftSubjects((current) => [
                    ...current,
                    createEmptySubject(),
                  ])
                }
              >
                <span aria-hidden="true">+</span> Add Subject
              </button>

              <button
                type="submit"
                className="gwa-calculate"
                disabled={importingGrades}
              >
                Calculate
              </button>

              <button
                type="button"
                className="gwa-reset"
                disabled={importingGrades}
                onClick={resetCalculator}
              >
                Reset
              </button>

              <button
                type="button"
                className="gwa-save-semester"
                onClick={handleSaveRecord}
                disabled={saving || importingGrades || calculatedGwa === null}
              >
                {saving ? "Saving..." : "Save Semester"}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
