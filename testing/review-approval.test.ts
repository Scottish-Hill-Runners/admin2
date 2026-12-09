import { beforeEach, describe, expect, it, vi } from "vitest";
import matter from "gray-matter";

vi.mock("next/navigation", () => ({
  redirect: vi.fn(() => {
    throw new Error("redirected");
  }),
}));
vi.mock("@/lib/auth-session", () => ({
  requireAdmin: vi.fn(),
}));
vi.mock("@/lib/resend", () => ({
  getReceivedEmail: vi.fn(),
}));
vi.mock("@/lib/github", () => ({
  ensureStagingBranch: vi.fn(),
  getFile: vi.fn(),
  commitFiles: vi.fn(),
}));
vi.mock("@/lib/email-status", () => ({
  updateStatus: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/asset-cache", () => ({
  refreshCache: vi.fn(),
  refreshFolders: vi.fn(),
}));
vi.mock("@/lib/blob-upload", () => ({
  uploadEmailAsset: vi.fn(),
}));

import {
  approveEmail,
  previewCorrectedEmail,
} from "@/app/inbox/[id]/actions";
import { requireAdmin } from "@/lib/auth-session";
import { commitFiles, ensureStagingBranch, getFile } from "@/lib/github";
import { updateStatus } from "@/lib/email-status";
import { getReceivedEmail } from "@/lib/resend";
import { uploadEmailAsset } from "@/lib/blob-upload";
import { refreshCache, refreshFolders } from "@/lib/asset-cache";

describe("email approval", () => {
  beforeEach(() => {
    vi.mocked(requireAdmin).mockResolvedValue({
      githubAccessToken: "token",
      user: { name: "Admin", login: "admin" },
    } as Awaited<ReturnType<typeof requireAdmin>>);
    vi.mocked(getReceivedEmail).mockResolvedValue({
      id: "email-id",
      from: "editor@example.com",
      to: ["news@example.com"],
      subject: "News",
      created_at: "2026-11-05T00:00:00.000Z",
      text: [
        "!-- START",
        "File: news/2026/2026-11-05-41284.md",
        "---",
        "title: News",
        "excerpt: This excerpt has a^",
        "broken continuation",
        "date: 2026-11-05",
        "---",
        "Body",
        "!-- END",
      ].join("\n"),
    });
    vi.mocked(getFile).mockResolvedValue(null);
    vi.mocked(ensureStagingBranch).mockResolvedValue(undefined);
    vi.mocked(commitFiles).mockResolvedValue({ commitUrl: "", sha: "" });
    vi.mocked(updateStatus).mockResolvedValue(undefined);
  });

  it("previews corrected email without committing, then approves the reviewed content once", async () => {
    vi.mocked(getFile).mockResolvedValue({
      content: "---\ntitle: Existing\nkeep: yes\n---\nOld body\n",
      sha: "current-sha",
    });
    const correctedEmailText = [
      "!-- START",
      "File: news/2026/2026-11-05-41284.md",
      "---",
      "title: News",
      "excerpt: This excerpt has a^",
      "corrected continuation",
      "date: 2026-11-05",
      "---",
      "Body",
      "!-- END",
    ].join("\n");
    const correctionForm = new FormData();
    correctionForm.set("emailId", "email-id");
    correctionForm.set("emailText", correctedEmailText);
    const preview = await previewCorrectedEmail(
      { status: "idle" },
      correctionForm,
    );

    expect(preview.status).toBe("success");
    expect(commitFiles).not.toHaveBeenCalled();

    const approvalForm = new FormData();
    approvalForm.set("emailId", "email-id");
    approvalForm.set("emailText", correctedEmailText);
    approvalForm.set(
      "content-0",
      "---\ntitle: News\nkeep: yes\nexcerpt: Reviewed by admin\n---\n\nBody\n",
    );

    await expect(
      approveEmail({ status: "idle" }, approvalForm),
    ).rejects.toThrow("redirected");

    expect(commitFiles).toHaveBeenCalledTimes(1);
    expect(commitFiles).toHaveBeenCalledWith(
      "token",
      expect.any(Array),
      "Update news/2026/2026-11-05-41284.md via admin review",
    );
    const [file] = vi.mocked(commitFiles).mock.calls[0][1];
    expect(file).toMatchObject({
      path: "news/2026/2026-11-05-41284.md",
      sha: "current-sha",
    });
    expect(matter(file.content).data).toMatchObject({
      title: "News",
      keep: "yes",
      excerpt: "Reviewed by admin",
    });
    expect(matter(file.content).content).toContain("Body");
    expect(updateStatus).toHaveBeenCalledWith("email-id", "approved", "Admin");
  });

  it("uploads using the corrected photo details rather than the original email", async () => {
    const email = await getReceivedEmail("email-id");
    const form = new FormData();
    form.set("emailId", "email-id");
    form.set(
      "emailText",
      "!-- start\nPath: races/BenChonzie\nTags: 2026\nLicense: Licensed for display by SHR\n!-- end",
    );

    await expect(approveEmail({ status: "idle" }, form)).rejects.toThrow("redirected");

    expect(uploadEmailAsset).toHaveBeenCalledWith(email, {
      path: "races/BenChonzie",
      folder: "races/BenChonzie",
      tags: "2026",
      license: "Licensed for display by SHR",
    });
    expect(refreshCache).toHaveBeenCalledWith("races/BenChonzie");
    expect(refreshFolders).toHaveBeenCalled();
    expect(updateStatus).toHaveBeenCalledWith("email-id", "approved", "Admin");
  });

  it("uploads photo details recovered from the HTML body", async () => {
    const email = await getReceivedEmail("email-id");
    vi.mocked(getReceivedEmail).mockResolvedValue({
      ...email,
      text: "Plain text without section markers",
      html: "<p>!-- start</p><p>Path: races/BenChonzie</p><p>Tags: 2026</p><p>!-- end</p>",
    });
    const form = new FormData();
    form.set("emailId", "email-id");

    await expect(approveEmail({ status: "idle" }, form)).rejects.toThrow("redirected");

    expect(uploadEmailAsset).toHaveBeenCalledWith(
      expect.objectContaining({ id: "email-id" }),
      { path: "races/BenChonzie", folder: "races/BenChonzie", tags: "2026" },
    );
  });
});
