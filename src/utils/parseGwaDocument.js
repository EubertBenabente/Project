function parseNumber(value) {
  const match = value.trim().match(/^(\d+(?:\.\d+)?)\s*(?:units?)?$/i);
  return match ? Number(match[1]) : NaN;
}

function parseDelimitedRow(line) {
  const columns = line.split(/[,\t;|]+/).map((column) => column.trim());

  if (columns.length < 3) return null;

  const name = columns.slice(0, -2).join(" ").trim();
  const units = parseNumber(columns[columns.length - 2]);
  const grade = parseNumber(columns[columns.length - 1]);

  if (!name || !Number.isFinite(units) || !Number.isFinite(grade)) {
    return null;
  }

  return { name, units, grade };
}

function parseSpacedRow(line) {
  const match = line.match(/^(.+)\s+(\d+(?:\.\d+)?)\s+([1-5](?:\.\d{1,2})?)$/);
  if (!match) return null;

  const [, name, rawUnits, rawGrade] = match;
  const units = Number(rawUnits);
  const grade = Number(rawGrade);

  if (!name.trim() || !Number.isFinite(units)) return null;
  return { name: name.trim(), units, grade };
}

export function parseGwaDocument(text) {
  const subjects = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => parseDelimitedRow(line) || parseSpacedRow(line))
    .filter(
      (subject) =>
        subject &&
        Number.isFinite(subject.units) &&
        subject.units > 0 &&
        Number.isFinite(subject.grade) &&
        subject.grade >= 1 &&
        subject.grade <= 5
    );

  if (subjects.length === 0) {
    throw new Error(
      "No grade rows found. Use one subject per row with its name, units, and grade (1 to 5)."
    );
  }

  return subjects;
}
