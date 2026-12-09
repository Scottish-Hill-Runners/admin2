import matter from "gray-matter";
import { describe, expect, it } from "vitest";
import {
  applyMinorEdit,
  classifyEmail,
  extractSections,
  mergeCalendar,
  mergeMarkdown,
  validateContentPath,
  classifyEmailBody,
} from "@/lib/email-parse";

describe("email parsing", () => {
  it("extracts sections and removes alternating blank lines", () => {
    expect(
      extractSections("intro\n!-- start\nFile: x\n\nValue: y\n\n!-- end"),
    ).toEqual([["File: x", "Value: y"]]);
  });

  it("validates allowed paths", () => {
    expect(validateContentPath("races/BenLomond/1996.csv")).toEqual({
      kind: "csv",
    });
    expect(validateContentPath("news/2026/2026-08-22-1.md")).toEqual({
      kind: "markdown",
    });
    expect(validateContentPath("../calendar.csv")).toHaveProperty("error");
  });

  it("handles Luke's email", () => {
    const sections = classifyEmailBody(
      { text: "\n!--CARE\nFile:+races/Durisdeer/index.md\n---\nraceDate:+Last+Saturday+in+May\norganiser:+Luke+Park+<pluke@live.co.uk>\n---\nbody+with+plus+for+space+here\n!--+END\n",
        html: null
      });
    expect(sections.length).toBe(1);
    const section = sections[0];
    expect(section.kind).toEqual("markdown");
    expect(section.path).toEqual("races/Durisdeer/index.md");
    expect(section.lines).toEqual([
      "File: races/Durisdeer/index.md",
      "---",
      "raceDate: Last Saturday in May",
      "organiser: Luke Park <pluke@live.co.uk>",
      "---",
      "body with plus for space here",
    ]);
  });

  it("decodes form-encoded text when a few literal spaces remain", () => {
    const [update] = classifyEmailBody({
      text: [
        "!--+EDIT",
        "File:+news/2026/2026-11-13-71563.md",
        "---",
        "title:+Southern+Winter+Series",
        "excerpt:+The+new+Southern+Winter+Race+Series",
        "date:+2026-11-13",
        "---",
        "The+series+is+open+to+anyone+aged+16+upwards+with+the+exception+of +Criffel.",
        "!--+END",
      ].join("\n"),
    });

    expect(update.kind).toBe("markdown");
    expect(update.path).toBe("news/2026/2026-11-13-71563.md");
    const frontmatter = matter(mergeMarkdown(null, update.lines ?? [])).data;
    expect(frontmatter).toMatchObject({
      title: "Southern Winter Series",
      excerpt: "The new Southern Winter Race Series",
    });
    expect(frontmatter.date).toEqual(new Date("2026-11-13T00:00:00.000Z"));
    expect(update.body).toContain(
      "The series is open to anyone aged 16 upwards with the exception of  Criffel.",
    );
  });

  it("merges markdown fields and replaces body when supplied", () => {
    const result = mergeMarkdown("---\ntitle: Old\nkeep: yes\n---\nOld body", [
      "File: info/Test.md",
      "---",
      "title: New",
      "---",
      "New body",
    ]);
    expect(matter(result).data).toMatchObject({ title: "New", keep: "yes" });
    expect(matter(result).content).toContain("New body");
    expect(matter(result).content).not.toContain("Old body");
  });

  it("patches a split-name row without changing other columns", () => {
    const csv =
      "Pos,Firstname,Surname,Cat,Time,Leg\n26,Nialcoim,Finbow,MV,1:00,1\n";
    const result = applyMinorEdit(csv, {
      position: "26",
      name: "Nialcoim Finbow",
      "change name to": "Malcolm Finbow",
    });
    expect(result).toContain("26,Malcolm,Finbow,MV,1:00,1");
  });

  it("deduplicates and sorts calendar entries", () => {
    expect(
      mergeCalendar("2026-08-20,Later\n", [
        "2026-08-20,Later",
        "2026-08-15,Earlier",
      ]),
    ).toBe("2026-08-15,Earlier\n2026-08-20,Later\n");
  });

  it("classifies update sections", () => {
    expect(
      classifyEmail(
        "!-- start\nFile: calendar.csv\n2026-08-15,Oldhamstocks\n!-- end",
      )[0].kind,
    ).toBe("calendar");
    expect(
      classifyEmail(
        "!-- start\nFolder: races/BenLomond\nTitle: Summit\n!-- end",
      )[0].kind,
    ).toBe("blob-upload");
  });

  it("recognises the photo submission format with a folded marker", () => {
    const [update] = classifyEmailBody({
      text: "\uFEFF\nTo Secretariat for Competitive Fairness:\n\nPlease find attached image(s) for Ben Chonzie Hill Race (BenChonzie) 2026.\n\nI confirm that:\n\n[ ] I am licensing Scottish Hill Runners to display the attached image(s) on its website.\n[ ] If the attached image(s) depict identifiable individuals, I have obtained their permission for SHR to publish them.\n\nI understand that I need to actually attach the image(s) before sending.\n\n!-- If you edit below this line, please be careful, as the formatting ^\nis important --\nPath: races/BenChonzie\nTags: 2026\nLicense: Licensed for display by SHR\n!-- END OF SENSITIVE SECTION\n\nSent from my iPhone",
    });
    expect(update).toEqual({
      kind: "blob-upload",
      values: {
        path: "races/BenChonzie",
        folder: "races/BenChonzie",
        tags: "2026",
        license: "Licensed for display by SHR",
      },
    });
  });

  it("keeps a file update as a file when it also contains a Path field", () => {
    const [update] = classifyEmail(
      "!-- start\nFile: info/Test.md\nPath: something\n!-- end",
    );
    expect(update.kind).toBe("markdown");
  });

  it("captures inline CSV results embedded in the body as a csv-file update", () => {
    const [update] = classifyEmail(
      "!-- start\nFile: races/BenLomond/2026.csv\n\nPosition,Name,Club,Category,Time\n1,Runner,Club,M40,0:45:00\n!-- end",
    );
    expect(update.kind).toBe("csv-file");
    expect(update.body).toBe(
      "Position,Name,Club,Category,Time\n1,Runner,Club,M40,0:45:00",
    );
  });

  it("reconstructs a CSV row that was line-folded to survive email hard-wrapping", () => {
    // Simulates a mail client hard-wrapping a long row at column 30, using
    // shr-web's caret continuation marker convention (marker + real newline).
    const [update] = classifyEmail(
      "!-- start\nFile: races/BenLomond/2026.csv\n\nPosition,Name,Club,Category,Time\n1,Alexandra Very Long Surn^\name,Long Distance Runners Club,F45,0:4^\n5:00\n!-- end",
    );
    expect(update.kind).toBe("csv-file");
    expect(update.body).toBe(
      "Position,Name,Club,Category,Time\n1,Alexandra Very Long Surname,Long Distance Runners Club,F45,0:45:00",
    );
  });

  it("returns every recognised section, e.g. a results file paired with a news post", () => {
    const updates = classifyEmail(
      "!-- start\nFile: races/BenLomond/2026.csv\n\nPosition,Name,Club,Category,Time\n1,Runner,Club,M40,0:45:00\n!-- end\n\n!-- start\nFile: news/2026/2026-08-22-1.md\n---\ntitle: Ben Lomond Race 2026 results\n---\nGreat racing.\n!-- end",
    );
    expect(updates).toHaveLength(2);
    expect(updates.map((update) => update.kind)).toEqual([
      "csv-file",
      "markdown",
    ]);
    expect(updates.map((update) => update.path)).toEqual([
      "races/BenLomond/2026.csv",
      "news/2026/2026-08-22-1.md",
    ]);
  });
});
