
function normalizeLine(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .replace(/[|]/g, " ")
    .trim();
}

function parseNumber(value) {
  const cleaned = String(value || "").trim().replace(/,/g, "");

  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) {
    return NaN;
  }

  return Number(cleaned);
}

function isValidSubject(subject) {
  return (
    subject.name.length > 1 &&
    Number.isFinite(subject.units) &&
    subject.units > 0 &&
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
    .replace(/^[^a-z0-9]*/i, "")
    .trim();
}

function isIgnoredLine(line) {
  return (
    /^(code|subject|description|unit|units|time|day|room|grade|comp)$/i.test(line) ||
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

function extractDescription(prefix) {
  let value = normalizeLine(prefix);

  // Remove the first column, for example CS2, CS10, CS5.
  value = value.replace(/^\s*CS\d+\s+/i, "");

  // Remove the subject-code column.
  // Examples: GEC-MMW, GEC-RPH, GEE-TEM, GEE-GSPS, CEC-US.
  value = value.replace(
    /^\s*(?:GEC-[A-Z]+|GEE-[A-Z]+|CEC-[A-Z]+)\s+/i,
    ""
  );

  // Examples: CC 112 L, CC 123L, CC 111.
  value = value.replace(
    /^\s*CC\s+\d+[A-Z]?(?:\s+[A-Z])?\s+/i,
    ""
  );

  // Examples: NSTP 1, PATHFIT 2, AP 1, PC 121/MATH-E 2.
  value = value.replace(
    /^\s*(?:NSTP|PATHFIT|AP|PC)\s+[A-Z0-9/-]+(?:\s+\d+)?\s+/i,
    ""
  );

  return value.trim();
}

function parseTableRow(line) {
  const normalized = normalizeLine(line);

  if (!normalized || isIgnoredLine(normalized)) {
    return null;
  }

  // The unit column is normally 2.00 or 3.00.
  // The final grade is normally 1.0 through 5.0.
  const numberPattern = /\b\d+(?:\.\d{1,2})?\b/g;
  const matches = [...normalized.matchAll(numberPattern)];

  if (matches.length < 2) {
    return null;
  }

  const possibleUnits = matches.find((match) => {
    const number = parseNumber(match[0]);

    return (
      Number.isFinite(number) &&
      number > 0 &&
      number <= 10 &&
      /^\d+\.\d{2}$/.test(match[0])
    );
  });

  const possibleGrade = [...matches]
    .reverse()
    .find((match) => {
      const number = parseNumber(match[0]);

      return (
        Number.isFinite(number) &&
        number >= 1 &&
        number <= 5 &&
        /^\d+\.\d{1,2}$/.test(match[0])
      );
    });

  if (!possibleUnits || !possibleGrade) {
    return null;
  }

  if (possibleGrade.index <= possibleUnits.index) {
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

function parseSimpleRow(line) {
  const normalized = normalizeLine(line);

  const match = normalized.match(
    /^(.+?)\s+(\d+(?:\.\d{1,2})?)\s+([1-5](?:\.\d{1,2})?)$/
  );

  if (!match) return null;

  const subject = {
    name: match[1].trim(),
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

export function parseGwaDocument(text) {
  if (typeof text !== "string" || !text.trim()) {
    throw new Error("The uploaded file contains no readable text.");
  }

  const lines = text
    .replace(/\r/g, "\n")
    .replace(/[•●▪]/g, " ")
    .split(/\n/)
    .map(normalizeLine)
    .filter(Boolean);

  const semesters = [];
  let currentSemester = createSemester("");
  let hasSemesterHeading = false;

  const seen = new Set();

  for (const line of lines) {
    if (isSemesterHeading(line)) {
      hasSemesterHeading = true;

      if (currentSemester.subjects.length > 0) {
        semesters.push(currentSemester);
      }

      currentSemester = createSemester(cleanSemester(line));
      continue;
    }

    if (isIgnoredLine(line)) {
      continue;
    }

    const subject =
      parseTableRow(line) ||
      parseSimpleRow(line);

    if (!subject) {
      continue;
    }

    const key = [
      currentSemester.semester.toLowerCase(),
      subject.name.toLowerCase(),
      subject.units,
      subject.grade,
    ].join("-");

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    currentSemester.subjects.push(subject);
  }

  if (currentSemester.subjects.length > 0) {
    semesters.push(currentSemester);
  }

  if (semesters.length === 0) {
    throw new Error(
      "No valid subject rows found. Check the image quality and make sure the subject descriptions, units, and grades are readable."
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
      gwa: Number((weightedTotal / totalUnits).toFixed(2)),
    };
  });

  return {
    hasSemesterHeading,
    semesters: results,
  };
}
