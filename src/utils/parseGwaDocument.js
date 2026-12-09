
function normalizeLine(value) {
  return String(value || "")
    .replace(/\u00a0/g, " ")
    .replace(/[|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseNumber(value) {
  const cleaned = String(value || "")
    .trim()
    .replace(/,/g, "");

  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) {
    return NaN;
  }

  return Number(cleaned);
}

// OCR sometimes reads 1.9 as 19 or 2.1 as 21.
function parseGrade(value) {
  const cleaned = String(value || "").trim();

  if (/^[1-5]\.\d{1,2}$/.test(cleaned)) {
    return Number(cleaned);
  }

  if (/^[1-5][0-9]$/.test(cleaned)) {
    return Number(
      `${cleaned[0]}.${cleaned[1]}`
    );
  }

  return NaN;
}

function isValidSubject(subject) {
  return (
    typeof subject.name === "string" &&
    subject.name.trim().length > 1 &&
    Number.isFinite(subject.units) &&
    subject.units > 0 &&
    subject.units <= 10 &&
    Number.isFinite(subject.grade) &&
    subject.grade >= 1 &&
    subject.grade <= 5
  );
}

function isSemesterHeading(line) {
  return /\b(?:1st|first|2nd|second|3rd|third|4th|fourth)\s+semester\b/i.test(
    line
  );
}

function cleanSemester(line) {
  return normalizeLine(line)
    .replace(/^[^a-z0-9]+/i, "")
    .trim();
}

function isIgnoredLine(line) {
  return (
    /^(code|subject|description|unit|units|time|day|room|grade|comp)$/i.test(
      normalizeLine(line)
    ) ||
    /\btotal\s+units?\b/i.test(line) ||
    /\btotal\s+gwa\b/i.test(line) ||
    /^semester$/i.test(line) ||
    /^republic of the philippines$/i.test(line) ||
    /^cebu technological university$/i.test(line) ||
    /^main campus$/i.test(line) ||
    /^note:/i.test(line) ||
    /^website:/i.test(line) ||
    /^phone:/i.test(line) ||
    /^management system$/i.test(line)
  );
}

function createSemester(name = "") {
  return {
    semester: name,
    subjects: [],
  };
}

function createSubjectKey(subject) {
  return [
    subject.name.toLowerCase().replace(/\s+/g, " "),
    subject.units,
    subject.grade,
  ].join("|");
}

function cleanSubjectName(value) {
  return normalizeLine(value)
    .replace(/^[^a-z0-9]+/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Parse tab-separated CTU table rows.
function parseColumnRow(cells) {
  if (!cells || cells.length < 8) {
    return null;
  }

  const subject = {
    name: cleanSubjectName(cells[2]),
    units: parseNumber(cells[3]),
    grade: parseGrade(cells[7]),
  };

  return isValidSubject(subject) ? subject : null;
}

// Supports simple rows such as:
// Mathematics in the Modern World 3 1.9
function parseSimpleRow(line) {
  const normalized = normalizeLine(line);

  const match = normalized.match(
    /^(.+?)\s+(\d+(?:\.\d{1,2})?)\s+([1-5](?:\.\d{1,2})?)$/
  );

  if (!match) {
    return null;
  }

  const subject = {
    name: cleanSubjectName(match[1]),
    units: parseNumber(match[2]),
    grade: parseGrade(match[3]),
  };

  return isValidSubject(subject) ? subject : null;
}

// Find CTU course-code positions in flattened OCR text.
function findCourseCodeMatches(text) {
  const courseCodePattern =
    /\b(?:GEC\s*[-–]\s*[A-Z0-9-]+|GEE\s*[-–]\s*[A-Z0-9-]+|CEC\s*[-–]\s*[A-Z0-9-]+|CC\s*[A-Z0-9]{1,4}|NSTP\s*\d+|PATHFIT\s*\d*|AP\s*\d+)\b/gi;

  return [...text.matchAll(courseCodePattern)];
}

// Extract a subject from a flattened OCR row.
function parseFlattenedRow(segment) {
  const normalized = normalizeLine(segment);

  if (!normalized) {
    return null;
  }

  const unitsTimeMatch = normalized.match(
    /\b(\d{1,2}\.\d{1,2})\s+(\d{1,2}:\d{2}\s*(?:AM|PM)\s*[-–]\s*\d{1,2}:\d{2}\s*(?:AM|PM))\b/i
  );

  if (!unitsTimeMatch) {
    return null;
  }

  const units = parseNumber(unitsTimeMatch[1]);

  if (!Number.isFinite(units) || units <= 0 || units > 10) {
    return null;
  }

  const descriptionStart = normalized.indexOf(
    unitsTimeMatch[0]
  );

  const name = cleanSubjectName(
    normalized.slice(0, descriptionStart)
  );

  const remainingText = normalized.slice(
    descriptionStart + unitsTimeMatch[0].length
  );

  // Find the grade after the room/building identifier.
  const gradeMatch = remainingText.match(
    /\b(?:CAS|BSIT|FIELD|AELD)\s+([1-5](?:\.\d{1,2}|[0-9])?)\b/i
  );

  if (!gradeMatch) {
    return null;
  }

  const subject = {
    name,
    units,
    grade: parseGrade(gradeMatch[1]),
  };

  return isValidSubject(subject) ? subject : null;
}

// Parse flattened OCR text by identifying course-code boundaries.
function parseFlattenedText(text) {
  const normalized = normalizeLine(text);
  const matches = findCourseCodeMatches(normalized);
  const subjects = [];

  for (let index = 0; index < matches.length; index += 1) {
    const currentMatch = matches[index];
    const nextMatch = matches[index + 1];

    const start = currentMatch.index;

    const end = nextMatch
      ? nextMatch.index
      : normalized.length;

    const segment = normalized.slice(start, end);

    const subject = parseFlattenedRow(segment);

    if (subject) {
      subjects.push(subject);
    }
  }

  return subjects;
}

export function parseGwaDocument(text) {
  if (typeof text !== "string" || !text.trim()) {
    throw new Error(
      "The uploaded file contains no readable text."
    );
  }

  const lines = text
    .replace(/\r/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const semesters = [];

  let currentSemester = createSemester("");
  let hasSemesterHeading = false;

  const seen = new Set();

  function addSubject(subject) {
    if (!subject || !isValidSubject(subject)) {
      return;
    }

    const key = createSubjectKey(subject);

    if (seen.has(key)) {
      return;
    }

    seen.add(key);
    currentSemester.subjects.push(subject);
  }

  function saveCurrentSemester() {
    if (currentSemester.subjects.length > 0) {
      semesters.push(currentSemester);
    }
  }

  // Process semester headings and tab-separated rows.
  for (const line of lines) {
    const normalized = normalizeLine(line);

    if (isSemesterHeading(normalized)) {
      saveCurrentSemester();

      hasSemesterHeading = true;
      currentSemester = createSemester(
        cleanSemester(normalized)
      );

      seen.clear();
      continue;
    }

    if (isIgnoredLine(normalized)) {
      continue;
    }

    if (line.includes("\t")) {
      const cells = line.split("\t").map(normalizeLine);

      const subject = parseColumnRow(cells);

      if (subject) {
        addSubject(subject);
      }
    }
  }

  // Also parse flattened OCR text.
  // Process each semester separately.
  const semesterSections = [];
  let currentSection = {
    name: "",
    lines: [],
  };

  for (const line of lines) {
    const normalized = normalizeLine(line);

    if (isSemesterHeading(normalized)) {
      if (currentSection.lines.length > 0) {
        semesterSections.push(currentSection);
      }

      currentSection = {
        name: cleanSemester(normalized),
        lines: [],
      };

      continue;
    }

    if (!isIgnoredLine(normalized)) {
      currentSection.lines.push(normalized);
    }
  }

  if (currentSection.lines.length > 0) {
    semesterSections.push(currentSection);
  }

  if (semesterSections.length === 0) {
    semesterSections.push({
      name: "",
      lines,
    });
  }

  const flattenedSemesters = [];

  for (const section of semesterSections) {
    const flattenedText = section.lines.join(" ");

    const subjects = parseFlattenedText(flattenedText);

    if (subjects.length > 0) {
      flattenedSemesters.push({
        semester: section.name,
        subjects,
      });
    }
  }

  // Prefer flattened OCR results when available.
  if (flattenedSemesters.length > 0) {
    semesters.length = 0;

    for (const semester of flattenedSemesters) {
      const uniqueSubjects = [];
      const localSeen = new Set();

      for (const subject of semester.subjects) {
        const key = createSubjectKey(subject);

        if (!localSeen.has(key)) {
          localSeen.add(key);
          uniqueSubjects.push(subject);
        }
      }

      if (uniqueSubjects.length > 0) {
        semesters.push({
          semester: semester.semester,
          subjects: uniqueSubjects,
        });
      }
    }
  }

  if (semesters.length === 0) {
    // Final fallback for simple text-based grade sheets.
    const fallbackSemester = createSemester("");

    for (const line of lines) {
      const subject = parseSimpleRow(normalizeLine(line));

      if (subject) {
        fallbackSemester.subjects.push(subject);
      }
    }

    if (fallbackSemester.subjects.length > 0) {
      semesters.push(fallbackSemester);
    }
  }

  if (semesters.length === 0) {
    throw new Error(
      "No valid subject rows found. Check that subject descriptions, units, and grades are readable."
    );
  }

  return {
    hasSemesterHeading,
    semesters: semesters.map((semester) => {
      const totalUnits = semester.subjects.reduce(
        (total, subject) => total + subject.units,
        0
      );

      const weightedTotal = semester.subjects.reduce(
        (total, subject) =>
          total + subject.grade * subject.units,
        0
      );

      return {
        semester: semester.semester,
        subjects: semester.subjects,
        totalUnits,
        gwa:
          totalUnits > 0
            ? Number(
                (weightedTotal / totalUnits).toFixed(2)
              )
            : null,
      };
    }),
  };
}
