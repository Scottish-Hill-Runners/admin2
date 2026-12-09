import matter from "gray-matter";
import { parse } from "csv-parse/sync";
import { stringify } from "csv-stringify/sync";
import { unfoldEmailBody } from "./email-line-fold";

export type UpdateKind =
  | "markdown"
  | "csv-file"
  | "csv-minor-edit"
  | "calendar"
  | "blob-upload"
  | "unrecognised";
export type EmailUpdate = {
  kind: UpdateKind;
  path?: string;
  frontmatter?: Record<string, unknown>;
  body?: string;
  values?: Record<string, string>;
  lines?: string[];
  reason?: string;
};

const sectionMarker = /^\s*!--/;

export function extractSections(body: string): string[][] {
  const sections: string[][] = [];
  let current: string[] | undefined;
  for (const line of body.replace(/\r\n?/g, "\n").split("\n")) {
    if (sectionMarker.test(line)) {
      if (current) {
        sections.push(cleanSection(current));
        current = undefined;
      } else {
        current = [];
      }
    } else if (current) {
      current.push(line);
    }
  }
  if (current) sections.push(cleanSection(current));
  return sections;
}

function cleanSection(lines: string[]): string[] {
  const blanks = lines.filter((line) => line.trim() === "").length;
  return blanks >= lines.length / 2
    ? lines.filter((line) => line.trim() !== "")
    : lines;
}

export function parseKeyValues(lines: string[]): Record<string, string> {
  return Object.fromEntries(
    lines.flatMap((line) => {
      const match = line.match(/^([^:]+):\s*(.*)$/);
      return match ? [[match[1].trim().toLowerCase(), match[2].trim()]] : [];
    }),
  );
}

export function validateContentPath(
  path: string,
): { kind: "markdown" | "csv" | "geojson" | "calendar" } | { error: string } {
  if (
    !path ||
    path.startsWith("/") ||
    path.includes("..") ||
    path.includes("\\")
  )
    return { error: "Invalid content path" };
  if (path === "calendar.csv")
    return { kind: "calendar" };
  if (path.endsWith(".geojson"))
    return { kind: "geojson" };
  if (path.endsWith(".csv"))
    return { kind: "csv" };
  if (path.endsWith(".md"))
    return { kind: "markdown" };
  return { error: "Path is not a known content type" };
}

export function mergeMarkdown(
  existing: string | null,
  sectionLines: string[],
): string {
  const fileLine = sectionLines.findIndex((line) => /^File:\s*/i.test(line));
  const payload = sectionLines.slice(fileLine + 1);
  const existingParsed = existing
    ? matter(existing)
    : { data: {}, content: "" };
  let incomingData: Record<string, unknown> = {};
  let bodyLines = payload;
  const start = payload.findIndex((line) => line.trim() === "---");
  if (start >= 0) {
    const end = payload.findIndex(
      (line, index) => index > start && line.trim() === "---",
    );
    if (end < 0) throw new Error("The saved fields block is not closed");
    incomingData = matter(
      `---\n${payload.slice(start + 1, end).join("\n")}\n---\n`,
    ).data;
    bodyLines = payload.slice(end + 1);
  }
  const hasBody = bodyLines.some((line) => line.trim() !== "");
  return matter.stringify(
    hasBody ? bodyLines.join("\n").trim() : existingParsed.content.trim(),
    { ...existingParsed.data, ...incomingData },
  );
}

const aliases = {
  position: ["position", "runnerposition", "finishposition", "pos"],
  category: ["category", "runnercategory", "cat"],
  club: ["club"],
  name: ["name"],
  first: ["firstname", "first name"],
  surname: ["surname"],
  time: ["time"],
};

function columnIndex(headers: string[], names: string[]): number {
  return headers.findIndex((header) =>
    names.includes(header.trim().toLowerCase()),
  );
}

export function applyMinorEdit(
  csvText: string,
  values: Record<string, string>,
): string {
  const rows: string[][] = parse(csvText.replace(/^\uFEFF/, ""), {
    relax_column_count: true,
    skip_empty_lines: false,
  });
  if (rows.length < 2) throw new Error("The results file has no data rows");
  const headers = rows[0];
  const positionIndex = columnIndex(headers, aliases.position);
  const nameIndex = columnIndex(headers, aliases.name);
  const firstIndex = columnIndex(headers, aliases.first);
  const surnameIndex = columnIndex(headers, aliases.surname);
  if (positionIndex < 0) throw new Error("No Position column found");
  if (nameIndex < 0 && (firstIndex < 0 || surnameIndex < 0))
    throw new Error("No Name column found");
  const matches = rows
    .slice(1)
    .map((row, index) => ({ row, index: index + 1 }))
    .filter(({ row }) => row[positionIndex] === values.position);
  if (!matches.length) throw new Error("No row matches that position");
  const expectedName = values.name?.trim().toLowerCase();
  const named = expectedName
    ? matches.filter(
        ({ row }) =>
          (nameIndex >= 0
            ? row[nameIndex]
            : `${row[firstIndex]} ${row[surnameIndex]}`
          )
            .trim()
            .toLowerCase() === expectedName,
      )
    : [];
  const selected =
    matches.length === 1
      ? matches[0]
      : named.length === 1
        ? named[0]
        : undefined;
  if (!selected)
    throw new Error(
      "The position matches multiple rows; provide the matching name",
    );
  const row = [...selected.row];
  if (values["change position to"] || values["change time to"])
    throw new Error("Position and Time cannot be changed");
  if (values["change name to"]) {
    if (nameIndex >= 0) row[nameIndex] = values["change name to"];
    else {
      const split = values["change name to"].trim().split(/\s+/);
      row[firstIndex] = split.shift() ?? "";
      row[surnameIndex] = split.join(" ");
    }
  }
  for (const [key, aliasesForKey] of [
    ["change club to", aliases.club],
    ["change category to", aliases.category],
  ] as const) {
    if (values[key]) {
      const index = columnIndex(headers, aliasesForKey);
      if (index < 0)
        throw new Error(
          `No ${key.replace("change ", "").replace(" to", "")} column found`,
        );
      row[index] = values[key];
    }
  }
  rows[selected.index] = row;
  return stringify(rows, { record_delimiter: "\n" });
}

export function mergeCalendar(existing: string, incoming: string[]): string {
  const lines = existing
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .filter((line, index, all) => !(index === all.length - 1 && line === ""));
  const additions = incoming.filter(
    (line) => /^\d{4}-\d{2}-\d{2},[-\w]*$/.test(line) && !lines.includes(line),
  );
  return (
    [...lines, ...additions]
      .sort((a, b) => {
        const aDate = a.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? "9999-99-99";
        const bDate = b.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? "9999-99-99";
        return aDate.localeCompare(bDate);
      })
      .join("\n") + "\n"
  );
}

export function classifySection(lines: string[]): EmailUpdate {
  const values = parseKeyValues(lines);
  const path = values.file;
  const folder = values.folder || (!path && values.path);
  if (folder) return { kind: "blob-upload", values: { ...values, folder } };
  if (!path)
    return { kind: "unrecognised", reason: "No file or folder was specified" };
  const valid = validateContentPath(path);
  if ("error" in valid)
    return { kind: "unrecognised", path, reason: valid.error };
  if (path === "calendar.csv")
    return {
      kind: "calendar",
      path,
      lines: lines.filter((line) => /^\d{4}-\d{2}-\d{2},[-\w]*$/.test(line)),
    };
  if (path.endsWith(".md"))
    return { kind: "markdown", path, body: lines.slice(1).join("\n"), lines };
  if (
    values["change name to"] ||
    values["change club to"] ||
    values["change category to"]
  )
    return { kind: "csv-minor-edit", path, values };
  return { kind: "csv-file", path, values, body: lines.slice(1).join("\n").trim() };
}

// A single email can contain several sections (e.g. a results CSV and a
// matching news post); recognised sections are all returned so they can be
// reviewed and saved together.
export function classifyEmail(body: string): EmailUpdate[] {
  const recognised = extractSections(unfoldEmailBody(body))
    .map(classifySection)
    .filter((item) => item.kind !== "unrecognised");
  return recognised.length
    ? recognised
    : [{ kind: "unrecognised", reason: "No recognised update section found" }];
}

const blockTags = /<\/(p|div|tr|li|h[1-6])>|<br\s*\/?>/gi;

// Some mail clients strip line breaks from the plain-text part but keep
// them (as <br>/block tags) in the HTML part, which breaks the "!--"
// section markers this parser relies on. Converting <br>/block tags to
// newlines here recovers the original layout well enough to re-classify.
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(blockTags, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

// If the plain-text body fails to classify (e.g. line breaks were
// stripped), try replacing "+" with spaces and if that fails retry
// with an HTML-to-text conversion of the HTML body.
export function classifyEmailBody(email: {
  text?: string | null;
  html?: string | null;
}): EmailUpdate[] {
  const text = email.text ?? "";
  // An encoded section marker also identifies form-encoded bodies when a few
  // literal spaces remain, preventing a raw "+" path from parsing as valid.
  if (
    text.includes("+") &&
    (!/[ \t]/.test(text.trim()) || /^\s*!--\+/m.test(text))
  ) {
    const decoded = classifyEmail(text.replace(/\+/g, " "));
    if (decoded.some((update) => update.kind !== "unrecognised")) return decoded;
  }
  const fromText = classifyEmail(text);
  if (fromText.some((update) => update.kind !== "unrecognised")) return fromText;
  const fromPlusText = classifyEmail(text.replace(/\+/g, " "));
  if (fromPlusText.some((update) => update.kind !== "unrecognised")) return fromPlusText;
  if (!email.html) return fromText;
  const fromHtml = classifyEmail(htmlToText(email.html));
  return fromHtml.some((update) => update.kind !== "unrecognised")
    ? fromHtml
    : fromText;
}
