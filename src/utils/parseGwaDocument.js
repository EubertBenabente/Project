
function normalizeLine(value) {
  return String(value || "")
    .replace(/\u00a0/g, " ")
    .replace(/[|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseNumber(value) {
  const cleaned = String(value || "").trim().replace(/,/g, "");

  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) {
    return NaN;
  }

  return Number(cleaned);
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
    .replace(/\s+/g, " ")
    .trim();
}

function isIgnoredLine(line) {
  return (
    /^(code|subject|description|unit|units|time|day|room|grade|comp)$/i.test(
      line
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

// Detects the beginning of a CTU subject row.
function startsSubjectRow(line) {
  return /^CS\s*\d{1,3}\b/i.test(normalizeLine(line));
}

// Removes CTU subject and curriculum codes from the beginning
// of a subject description.
function extractDescription(prefix) {
  let value = normalizeLine(prefix);

  // Remove course code: CS2, CS10, CS5, etc.
  value = value.replace(/^CS\s*\d+\s*/i, "");

  // Remove GEC, GEE, and CEC codes.
  // Examples: GEC-MMW, GEC-RPH, GEE-TEM, CEC-US.
  value = value.replace(
    /^(?:GEC|GEE|CEC)\s*-\s*[A-Z0-9-]+\s*/i,
    ""
  );

  // Remove CC codes.
  // Examples: CC 112 L, CC 123L, CC 111.
  value = value.replace(
    /^CC\s+\d+[A-Z]?(?:\s+[A-Z])?\s*/i,
    ""
  );

  // Remove NSTP, PATHFIT, and AP codes.
  // Examples: NSTP 1, PATHFIT 2, AP 1.
  value = value.replace(
    /^(?:NSTP|PATHFIT|AP)\s+\d+\s*/i,
    ""
  );

  // Remove PC codes.
  // Example: PC 121/MATH-E 2.
  value = value.replace(
    /^PC\s+\d+(?:\/[A-Z-]+)?(?:\s+\d+)?\s*/i,
    ""
  );

  return normalizeLine(value);
}

function getDecimalMatches(line) {
  return [...line.matchAll(/\b\d{1,2}\.\d{1,2}\b/g)];
}

// Parses a complete CTU table row.
function parseTableRow(line) {
  const normalized = normalizeLine(line);

  if (!normalized || isIgnoredLine(normalized)) {
    return null;
  }

  const matches = getDecimalMatches(normalized);

  if (matches.length < 2) {
    return null;
  }

  // CTU grade sheets place units before time and grade.
  // Units normally appear as 2.00 or 3.00.
  const possibleUnits = matches.find((match) => {
    const number = parseNumber(match[0]);

    return (
      Number.isFinite(number) &&
      number > 0 &&
      number <= 10
    );
  });

  if (!possibleUnits) {
    return null;
  }

  // The final decimal value in the row is normally the grade.
  const possibleGrade = [...matches]
    .reverse()
    .find((match) => {
      const number = parseNumber(match[0]);

      return (
        Number.isFinite(number) &&
        number >= 1 &&
        number <= 5 &&
        match.index > possibleUnits.index
      );
    });

  if (!possibleGrade) {
    return null;
  }

  const prefix = normalized.slice(0, possibleUnits.index);
  const name = extractDescription(prefix);

  const subject = {
    name,
    units: parseNumber(possibleUnits[0]),
    grade: parseNumber(possibleGrade[0]),
  };

  return isValidSubject(subject) ? subject : null;
}

// Supports simple formats such as:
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
    name: normalizeLine(match[1]),
    units: Number(match[2]),
    grade: Number(match[3]),
  };

  return isValidSubject(subject) ? subject : null;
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

export function parseGwaDocument(text) {
  if (typeof text !== "string" || !text.trim()) {
    throw new Error("The uploaded file contains no readable text.");
  }

  const lines = text
    .replace(/\r/g, "\n")
    .replace(/[•●▪]/g, " ")
    .split("\n")
    .map(normalizeLine)
    .filter(Boolean);

  const semesters = [];

  let currentSemester = createSemester("");
  let hasSemesterHeading = false;
  let pendingRow = "";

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

  // Process a complete row, including any wrapped text lines.
  function flushPendingRow() {
    if (!pendingRow) {
      return;
    }

    const subject =
      parseTableRow(pendingRow) ||
      parseSimpleRow(pendingRow);

    addSubject(subject);

    pendingRow = "";
  }

  function saveCurrentSemester() {
    flushPendingRow();

    if (currentSemester.subjects.length > 0) {
      semesters.push(currentSemester);
    }
  }

  for (const line of lines) {
    // Start a new semester.
    if (isSemesterHeading(line)) {
      saveCurrentSemester();

      hasSemesterHeading = true;
      currentSemester = createSemester(cleanSemester(line));

      // Allow the same subject in another semester.
      seen.clear();

      continue;
    }

    // Ignore headers, totals, and document information.
    if (isIgnoredLine(line)) {
      flushPendingRow();
      continue;
    }

    // A new CTU subject code means the previous row has ended.
    if (startsSubjectRow(line)) {
      flushPendingRow();
      pendingRow = line;
      continue;
    }

    // Collect wrapped subject descriptions and other
    // continuation lines belonging to the current row.
    if (pendingRow) {
      pendingRow += " " + line;
      continue;
    }

    // Fallback for simple grade-sheet formats.
    const subject =
      parseTableRow(line) ||
      parseSimpleRow(line);

    addSubject(subject);
  }

  // Process the final subject row.
  saveCurrentSemester();

  if (semesters.length === 0) {
    throw new Error(
      "No valid subject rows found. Check the document quality and make sure subject descriptions, units, and grades are readable."
    );
  }

  const results = semesters.map((semester) => {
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
          ? Number((weightedTotal / totalUnits).toFixed(2))
          : null,
    };
  });

  return {
    hasSemesterHeading,
    semesters: results,
  };
}
