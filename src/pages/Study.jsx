import { useEffect, useRef, useState } from "react";
import { generateStudyQuiz } from "../utils/generateStudyQuiz.js";
import { readStudyText } from "../utils/readStudyText.js";
import "../styles/std.css";

const STUDY_DATABASE_NAME = "skwela-study";
const STUDY_DATABASE_VERSION = 1;
const STUDY_STORE_NAME = "library";
const STUDY_LIBRARY_KEY = "files";

function openStudyDatabase() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error("IndexedDB is not available in this browser."));
      return;
    }

    const request = window.indexedDB.open(STUDY_DATABASE_NAME, STUDY_DATABASE_VERSION);
    let settled = false;
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STUDY_STORE_NAME)) {
        request.result.createObjectStore(STUDY_STORE_NAME);
      }
    };
    request.onsuccess = () => {
      if (settled) {
        request.result.close();
        return;
      }
      settled = true;
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => {
      if (settled) return;
      settled = true;
      reject(request.error || new Error("Could not open study file storage."));
    };
    request.onblocked = () => {
      if (settled) return;
      settled = true;
      reject(new Error("Study file storage is blocked by another page."));
    };
  });
}

async function readStudyLibrary() {
  const database = await openStudyDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STUDY_STORE_NAME, "readonly");
    const request = transaction.objectStore(STUDY_STORE_NAME).get(STUDY_LIBRARY_KEY);
    let result = { uploadedFiles: [], generatedFiles: [] };

    request.onsuccess = () => {
      result = request.result || { uploadedFiles: [], generatedFiles: [] };
    };
    transaction.oncomplete = () => {
      database.close();
      if (!Array.isArray(result.uploadedFiles) || !Array.isArray(result.generatedFiles)) {
        reject(new Error("Saved study files have an invalid format."));
        return;
      }
      resolve(result);
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error || new Error("Could not read saved study files."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error || new Error("Reading saved study files was interrupted."));
    };
  });
}

async function writeStudyLibrary(library) {
  const database = await openStudyDatabase();

  return new Promise((resolve, reject) => {
    let transaction;
    try {
      transaction = database.transaction(STUDY_STORE_NAME, "readwrite");
      transaction.objectStore(STUDY_STORE_NAME).put(library, STUDY_LIBRARY_KEY);
    } catch (error) {
      database.close();
      reject(error);
      return;
    }
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error || new Error("Could not save study files."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error || new Error("Saving study files was interrupted."));
    };
  });
}

export default function Study() {
  const fileInput = useRef(null);
  const quizFileInput = useRef(null);
  const persistenceWrite = useRef(0);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [quizOpen, setQuizOpen] = useState(false);
  const [reviewerOpen, setReviewerOpen] = useState(false);
  const [generateOpen, setGenerateOpen] = useState(false);
  const [files, setFiles] = useState([]);
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [generatedFiles, setGeneratedFiles] = useState([]);
  const [libraryLoading, setLibraryLoading] = useState(true);
  const [libraryLoaded, setLibraryLoaded] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [activeFile, setActiveFile] = useState(null);
  const [generateProgress, setGenerateProgress] = useState(0);
  const [questionFormat, setQuestionFormat] = useState("MCQ");
  const [questionCount, setQuestionCount] = useState("10");
  const [difficulty, setDifficulty] = useState("Moderate");
  const [quizSourceFile, setQuizSourceFile] = useState(null);
  const [quizUploadProgress, setQuizUploadProgress] = useState(0);
  const [quizGenerating, setQuizGenerating] = useState(false);
  const [quizError, setQuizError] = useState("");
  const [generatedQuiz, setGeneratedQuiz] = useState(null);
  const [quizAnswers, setQuizAnswers] = useState({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  useEffect(() => {
    let isMounted = true;

    readStudyLibrary()
      .then((library) => {
        if (!isMounted) return;
        setUploadedFiles(library.uploadedFiles);
        setGeneratedFiles(library.generatedFiles);
        setLibraryLoaded(true);
      })
      .catch((error) => {
        if (!isMounted) return;
        console.error("Could not load saved study files.", error);
        setStorageError("Saved study files could not be loaded. Changes may not persist.");
      })
      .finally(() => {
        if (isMounted) setLibraryLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!libraryLoaded) return undefined;

    const writeId = persistenceWrite.current + 1;
    persistenceWrite.current = writeId;

    writeStudyLibrary({ uploadedFiles, generatedFiles })
      .then(() => {
        if (persistenceWrite.current === writeId) setStorageError("");
      })
      .catch((error) => {
        if (persistenceWrite.current !== writeId) return;
        console.error("Could not save study files.", error);
        setStorageError("Study files could not be saved. Check your browser storage settings.");
      });

    return undefined;
  }, [libraryLoaded, uploadedFiles, generatedFiles]);

  useEffect(() => {
    if (!files.some((item) => item.progress < 100)) return undefined;

    const timer = window.setInterval(() => {
      setFiles((currentFiles) => currentFiles.map((item) => ({
        ...item,
        progress: Math.min(100, item.progress + 10),
      })));
    }, 100);

    return () => window.clearInterval(timer);
  }, [files]);

  useEffect(() => {
    if (!generateOpen || generateProgress >= 100) return undefined;

    const timer = window.setTimeout(() => {
      setGenerateProgress((progress) => Math.min(100, progress + 5));
    }, 50);

    return () => window.clearTimeout(timer);
  }, [generateOpen, generateProgress]);

  useEffect(() => {
    if (!quizSourceFile || quizUploadProgress >= 100) return undefined;

    const timer = window.setTimeout(() => {
      setQuizUploadProgress((progress) => Math.min(100, progress + 10));
    }, 80);

    return () => window.clearTimeout(timer);
  }, [quizSourceFile, quizUploadProgress]);

  function openFilePicker() {
    fileInput.current?.click();
  }

  function openQuizFilePicker() {
    quizFileInput.current?.click();
  }

  function handleQuizFileChange(event) {
    const [file] = Array.from(event.target.files || []);
    event.target.value = "";
    if (!file) return;

    setQuizSourceFile(null);
    setQuizUploadProgress(0);
    const extension = file.name.split(".").pop()?.toLowerCase();
    if (!["pdf", "docx", "txt"].includes(extension)) {
      setQuizError("Choose a PDF, DOCX, or TXT file. Legacy DOC files are not supported.");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setQuizError("Choose a file smaller than 25 MB.");
      return;
    }

    setQuizSourceFile(file);
    setQuizUploadProgress(0);
    setQuizError("");
  }

  async function handleGenerateQuiz() {
    if (!quizSourceFile) {
      setQuizError("Upload a source file before generating the quiz.");
      return;
    }

    setQuizGenerating(true);
    setQuizError("");
    try {
      const sourceText = await readStudyText(quizSourceFile);
      const questions = generateStudyQuiz(sourceText, {
        format: questionFormat,
        count: Number(questionCount),
        difficulty,
      });
      setGeneratedQuiz({
        sourceName: quizSourceFile.name,
        format: questionFormat,
        difficulty,
        questions,
      });
      setQuizAnswers({});
      setQuizSubmitted(false);
    } catch (error) {
      console.error("Could not generate the practice quiz.", error);
      setQuizError(error instanceof Error ? error.message : "Could not generate the practice quiz.");
    } finally {
      setQuizGenerating(false);
    }
  }

  function submitQuizAnswers() {
    setQuizSubmitted(true);
  }

  function resetQuizConfiguration() {
    setGeneratedQuiz(null);
    setQuizSourceFile(null);
    setQuizUploadProgress(0);
    setQuizAnswers({});
    setQuizSubmitted(false);
    setQuizError("");
  }

  function handleFileChange(event) {
    const newFiles = Array.from(event.target.files || []);
    setFiles((currentFiles) => [
      ...currentFiles,
      ...newFiles
        .filter((file) => !currentFiles.some(
          (currentItem) =>
            currentItem.file.name === file.name &&
            currentItem.file.size === file.size &&
            currentItem.file.lastModified === file.lastModified,
        ))
        .map((file) => ({ file, progress: 0 })),
    ]);
    event.target.value = "";
  }

  function removeFile(fileToRemove) {
    setFiles((currentFiles) => currentFiles.filter((item) => item.file !== fileToRemove));
  }

  function addUploadedFiles() {
    setUploadedFiles((currentFiles) => [
      ...currentFiles,
      ...files
        .filter(({ file }) => !currentFiles.some((item) =>
          item.name === file.name &&
          item.size === file.size &&
          item.lastModified === file.lastModified,
        ))
        .map(({ file }) => file),
    ]);
    setFiles([]);
    setReviewerOpen(false);
  }

  function openGeneration(file) {
    setActiveFile(file);
    setGenerateProgress(0);
    setGenerateOpen(true);
  }

  function finishGeneration() {
    if (!activeFile) return;

    const nameWithoutExtension = activeFile.name.replace(/\.[^.]+$/, "");
    setGeneratedFiles((currentFiles) => [
      ...currentFiles,
      { source: activeFile, name: `${nameWithoutExtension} Reviewer.pdf` },
    ]);
    setGenerateOpen(false);
    setActiveFile(null);
  }

  function removeUploadedFile(fileToRemove) {
    setUploadedFiles((currentFiles) => currentFiles.filter((file) => file !== fileToRemove));
  }

  function removeGeneratedFile(fileToRemove) {
    setGeneratedFiles((currentFiles) => currentFiles.filter((file) => file !== fileToRemove));
  }

  const quizScore = generatedQuiz
    ? generatedQuiz.questions.reduce(
      (score, question, index) => score + (quizAnswers[index] === question.answer ? 1 : 0),
      0,
    )
    : 0;

  return (
    <main className="study-page">
      {storageError && <p className="study-storage-error" role="alert">{storageError}</p>}
      {libraryLoading ? (
        <div className="study-library-loading" role="status">Loading saved study files...</div>
      ) : uploadedFiles.length === 0 && generatedFiles.length === 0 ? (
      <section className="study-uploader" aria-labelledby="study-upload-title">
        <svg className="study-cloud-icon" viewBox="0 0 96 76" role="img" aria-label="Upload">
          <path
            d="M25 62a18 18 0 0 1-2-36 27 27 0 0 1 50-6 21 21 0 0 1 1 42H25Z"
            fill="currentColor"
          />
          <path d="M48 70V34m0 0L37 45m11-11 11 11" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <h2 id="study-upload-title">Upload a document</h2>
        <p>pdf to ready note/mock question</p>
        <p className="study-upload-hint">Tap the + button to upload docs/pdf file.</p>
        <input
          ref={fileInput}
          className="study-file-input"
          type="file"
          accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg"
          multiple
          onChange={handleFileChange}
          aria-label="Choose a study document"
        />
      </section>
      ) : (
        <section className="study-library" aria-label="Study files">
          <div className="study-library-section">
            <h2>Uploaded Files</h2>
            {uploadedFiles.length === 0 ? (
              <p className="study-library-empty">No uploaded files yet.</p>
            ) : (
              <ul className="study-library-list">
                {uploadedFiles.map((file) => (
                  <li className="study-library-row" key={`${file.name}-${file.size}-${file.lastModified}`}>
                    <span className="study-library-file-icon" aria-hidden="true">
                      {file.name.split(".").pop()?.toUpperCase() || "FILE"}
                    </span>
                    <span className="study-library-name" title={file.name}>{file.name}</span>
                    <details className="study-library-menu">
                      <summary aria-label={`More options for ${file.name}`}>⋮</summary>
                      <div className="study-library-menu-items">
                        <button type="button" onClick={() => openGeneration(file)}>Generate</button>
                        <button type="button" className="danger" onClick={() => removeUploadedFile(file)}>Delete</button>
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="study-library-section">
            <h2>Generated Files</h2>
            {generatedFiles.length === 0 ? (
              <p className="study-library-empty">Generated files will appear here.</p>
            ) : (
              <ul className="study-library-list">
                {generatedFiles.map((file, index) => (
                  <li className="study-library-row" key={`${file.name}-${file.source.lastModified}-${index}`}>
                    <span className="study-library-file-icon generated" aria-hidden="true">PDF</span>
                    <span className="study-library-name" title={file.name}>{file.name}</span>
                    <details className="study-library-menu">
                      <summary aria-label={`More options for ${file.name}`}>⋮</summary>
                      <div className="study-library-menu-items">
                        <button
                          type="button"
                          disabled
                          title="Download will be available when generated file content is provided."
                        >
                          Download
                        </button>
                        <button
                          type="button"
                          className="danger"
                          onClick={() => removeGeneratedFile(file)}
                        >
                          Delete
                        </button>
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <input
            ref={fileInput}
            className="study-file-input"
            type="file"
            accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg"
            multiple
            onChange={handleFileChange}
            aria-label="Choose a study document"
          />
        </section>
      )}

      <button
        className="study-floating-add"
        type="button"
        aria-label="Open document upload"
        title="Upload a document"
        disabled={libraryLoading}
        onClick={() => setUploadOpen(true)}
      >
        +
      </button>

      {uploadOpen && (
        <div
          className="study-upload-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) setUploadOpen(false);
          }}
        >
          <section
            className="study-upload-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="study-dialog-title"
          >
            <button
              type="button"
              className="study-create-close"
              aria-label="Close"
              onClick={() => setUploadOpen(false)}
            >
              ×
            </button>
            <h2 id="study-dialog-title">What would you like to create?</h2>
            <p className="study-create-subtitle">Choose an option to get started</p>
            <button
              type="button"
              className="study-create-option"
              onClick={() => {
                setUploadOpen(false);
                setReviewerOpen(true);
              }}
            >
              <span className="study-create-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" />
                  <path d="M4 5.5v15A2.5 2.5 0 0 0 6.5 23H20" />
                </svg>
              </span>
              <span>
                <strong>Generate a reviewer</strong>
                <small>Convert uploaded documents into summarized notes and reviewer</small>
              </span>
            </button>
            <button
              type="button"
              className="study-create-option"
              onClick={() => {
                setUploadOpen(false);
                resetQuizConfiguration();
                setQuizOpen(true);
              }}
            >
              <span className="study-create-icon green" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M5 3h10l4 4v14H5z" />
                  <path d="M15 3v5h5M8 12h8M8 16h8" />
                </svg>
              </span>
              <span>
                <strong>Make a quiz</strong>
                <small>Turn documents or topics into mock quiz and practice questions</small>
              </span>
            </button>
          </section>
        </div>
      )}

      {quizOpen && (
        <div
          className="study-upload-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) setQuizOpen(false);
          }}
        >
          <section
            className="study-quiz-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="study-quiz-title"
            aria-busy={quizGenerating}
          >
            <header className="study-quiz-header">
              <span className="study-quiz-icon" aria-hidden="true">✍</span>
              <div>
                <h2 id="study-quiz-title">{generatedQuiz ? "Practice Quiz" : "Configure Practice Quiz"}</h2>
                <p>
                  {generatedQuiz
                    ? `${generatedQuiz.sourceName} · ${generatedQuiz.format} · ${generatedQuiz.difficulty} · ${generatedQuiz.questions.length} questions`
                    : "Customize your quiz to match your needs"}
                </p>
              </div>
              <button type="button" aria-label="Close" onClick={() => setQuizOpen(false)}>×</button>
            </header>

            {generatedQuiz ? (
              <form
                className="study-quiz-run"
                onSubmit={(event) => {
                  event.preventDefault();
                  submitQuizAnswers();
                }}
              >
                {generatedQuiz.questions.map((question, index) => (
                  <fieldset className="study-quiz-question" key={`${index}-${question.prompt}`}>
                    <legend>
                      <span>{index + 1}. </span>
                      {question.prompt}
                    </legend>
                    <div className="study-quiz-answers">
                      {question.options.map((option) => {
                        const selected = quizAnswers[index] === option;
                        const isCorrect = quizSubmitted && question.answer === option;
                        const isIncorrect = quizSubmitted && selected && !isCorrect;
                        const answerClass = isCorrect ? "correct" : isIncorrect ? "incorrect" : "";

                        return (
                          <label className={`study-quiz-answer ${answerClass} ${quizSubmitted ? "locked" : ""}`} key={option}>
                            <input
                              type="radio"
                              name={`question-${index}`}
                              value={option}
                              checked={selected}
                              disabled={quizSubmitted}
                              onChange={() => setQuizAnswers((answers) => ({ ...answers, [index]: option }))}
                            />
                            <span>{option}</span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                ))}
                {quizSubmitted && (
                  <p className="study-quiz-score" role="status">
                    You scored {quizScore} out of {generatedQuiz.questions.length}.
                  </p>
                )}
                {quizSubmitted ? (
                  <button type="button" className="study-quiz-generate" onClick={() => setQuizOpen(false)}>
                    Finish Quiz
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="study-quiz-generate"
                    disabled={Object.keys(quizAnswers).length < generatedQuiz.questions.length}
                  >
                    Submit Answers
                  </button>
                )}
              </form>
            ) : (
              <>
                <div className="study-quiz-field">
                  <span>Source Material</span>
                  <input
                    ref={quizFileInput}
                    className="study-file-input"
                    type="file"
                    accept=".pdf,.docx,.txt"
                    onChange={handleQuizFileChange}
                    aria-label="Choose a PDF, DOCX, or TXT source"
                    disabled={quizGenerating}
                  />
                  <div className="study-quiz-upload-row">
                    {quizSourceFile ? (
                      <div className="study-quiz-upload study-quiz-upload-selected">
                        <span title={quizSourceFile.name}>{quizSourceFile.name}</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="study-quiz-upload"
                        disabled={quizGenerating}
                        onClick={openQuizFilePicker}
                      >
                        <span>Upload PDF, DOCX, or TXT (max 25 MB)</span>
                        <strong>+</strong>
                      </button>
                    )}
                    {quizSourceFile && (
                      <button
                        type="button"
                        className="study-quiz-remove"
                        aria-label={`Remove ${quizSourceFile.name}`}
                        disabled={quizGenerating}
                        onClick={() => {
                          setQuizSourceFile(null);
                          setQuizUploadProgress(0);
                          setQuizError("");
                        }}
                      >
                        ×
                      </button>
                    )}
                  </div>
                  {quizSourceFile && (
                    <div className="study-quiz-upload-status">
                      <div className="study-quiz-upload-progress-row">
                        <div
                          className="study-quiz-upload-progress"
                          role="progressbar"
                          aria-label="Preparing quiz source"
                          aria-valuemin="0"
                          aria-valuemax="100"
                          aria-valuenow={quizUploadProgress}
                        >
                          <span style={{ width: `${quizUploadProgress}%` }} />
                        </div>
                        <strong>{quizUploadProgress}%</strong>
                      </div>
                      <small role="status">
                        {quizUploadProgress < 100 ? "Uploading file..." : "Upload complete"}
                      </small>
                    </div>
                  )}
                </div>

                <fieldset className="study-quiz-field">
                  <legend>Question Format</legend>
                  <div className="study-quiz-options format">
                    {["MCQ", "True / False", "Mixed"].map((option) => (
                      <button
                        type="button"
                        key={option}
                        className={questionFormat === option ? "active" : ""}
                        disabled={quizGenerating}
                        onClick={() => setQuestionFormat(option)}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <fieldset className="study-quiz-field">
                  <legend>Number of Questions</legend>
                  <div className="study-quiz-options count">
                    {["5", "10", "15", "20"].map((option) => (
                      <button
                        type="button"
                        key={option}
                        className={questionCount === option ? "active" : ""}
                        disabled={quizGenerating}
                        onClick={() => setQuestionCount(option)}
                      >
                        {option} Qs
                      </button>
                    ))}
                  </div>
                </fieldset>

                <fieldset className="study-quiz-field">
                  <legend>Difficulty Level</legend>
                  <div className="study-quiz-options difficulty">
                    {["Easy", "Moderate", "Challenging"].map((option) => (
                      <button
                        type="button"
                        key={option}
                        className={difficulty === option ? "active" : ""}
                        disabled={quizGenerating}
                        onClick={() => setDifficulty(option)}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                </fieldset>

                {quizError && <p className="study-quiz-error" role="alert">{quizError}</p>}
                {quizGenerating && <p className="study-quiz-progress" role="status">Reading your file and building quiz questions...</p>}
                <button
                  type="button"
                  className="study-quiz-generate"
                  disabled={!quizSourceFile || quizUploadProgress < 100 || quizGenerating}
                  onClick={handleGenerateQuiz}
                >
                  {quizGenerating ? "Generating..." : "⚡ Generate Mock Quiz"}
                </button>
              </>
            )}
          </section>
        </div>
      )}

      {reviewerOpen && (
        <div
          className="study-upload-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) setReviewerOpen(false);
          }}
        >
          <section
            className="study-reviewer-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="study-reviewer-title"
          >
            <header className="study-reviewer-header">
              <h2 id="study-reviewer-title">Upload document for Reviewer</h2>
              <button type="button" aria-label="Close" onClick={() => setReviewerOpen(false)}>×</button>
            </header>

            <button type="button" className="study-reviewer-drop" onClick={openFilePicker}>
              <span className="study-reviewer-cloud" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 8.5 4.8 4.8 0 0 1 17 18H7Z" />
                  <path d="m12 15 0-7m0 0-3 3m3-3 3 3" />
                </svg>
              </span>
              <strong>Upload PDF, DOC format</strong>
              <small>Drag &amp; drop or click to choose documents (Max 25 MB)</small>
              <span className="study-reviewer-browse">Browse</span>
            </button>

            <div className="study-reviewer-samples">
              <p>Or try a sample document:</p>
              <button type="button">
                <span>📕</span> Software_Engineering_Module.pdf
              </button>
              <button type="button">
                <span>📘</span> Data_Structures_LectureNotes.docx
              </button>
            </div>

            {files.length > 0 && (
              <div className="study-reviewer-files" aria-live="polite">
                {files.map(({ file, progress }) => (
                  <div className="study-reviewer-file" key={`${file.name}-${file.size}-${file.lastModified}`}>
                    <span className="study-reviewer-pdf">PDF</span>
                    <div>
                      <strong>{file.name}</strong>
                      <div
                        className="study-reviewer-progress"
                        role="progressbar"
                        aria-label={`Uploading ${file.name}`}
                        aria-valuemin="0"
                        aria-valuemax="100"
                        aria-valuenow={progress}
                      >
                        <span style={{ width: `${progress}%` }} />
                      </div>
                      <small>
                        {file.size ? `${Math.max(1, Math.round(file.size / 1024 / 1024 * 10) / 10)} MB` : ""}
                        {" · "}
                        {progress < 100 ? `Uploading ${progress}%` : "Ready"}
                      </small>
                    </div>
                    {progress === 100 ? (
                      <span className="study-reviewer-ready" aria-label="Ready">✓</span>
                    ) : (
                      <span className="study-reviewer-spinner" role="status" aria-label={`Uploading ${progress}%`} />
                    )}
                    <button type="button" aria-label={`Remove ${file.name}`} onClick={() => removeFile(file)}>×</button>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              className="study-reviewer-next"
              disabled={files.length === 0 || files.some((file) => file.progress < 100)}
              onClick={addUploadedFiles}
            >
              Add files <span>→</span>
            </button>
          </section>
        </div>
      )}

      {generateOpen && (
        <div
          className="study-upload-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) setGenerateOpen(false);
          }}
        >
          <section
            className="study-generate-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="study-generate-title"
          >
            <header className="study-generate-header">
              <h2 id="study-generate-title">Generate</h2>
              <button type="button" aria-label="Close" onClick={() => setGenerateOpen(false)}>×</button>
            </header>

            <div className="study-generate-file">
              <span className="study-generate-pdf">PDF</span>
              <strong>{activeFile?.name || "SASWEEK14.pdf"}</strong>
            </div>

            <div className="study-generate-arrow" aria-hidden="true">↓</div>

            <div className="study-generate-reviewer">
              <span>{activeFile?.name.replace(/\.[^.]+$/, "") || "SASWEEK14"}&nbsp; Reviewer.pdf</span>
              <strong className={generateProgress === 100 ? "ready" : "generating"} role="status">
                {generateProgress < 100 && <span className="study-reviewer-spinner" aria-hidden="true" />}
                {generateProgress < 100 ? "Generating..." : "Ready!"}
              </strong>
            </div>

            <div
              className="study-generate-progress"
              role="progressbar"
              aria-label="Generating reviewer"
              aria-valuemin="0"
              aria-valuemax="100"
              aria-valuenow={generateProgress}
            >
              <span className="study-generate-progress-track">
                <span style={{ width: `${generateProgress}%` }} />
              </span>
              <small>{generateProgress}%</small>
            </div>

            <button
              type="button"
              className="study-generate-finish"
              disabled={generateProgress < 100}
              onClick={finishGeneration}
            >
              Finish Now
            </button>
          </section>
        </div>
      )}
    </main>
  );
}
