import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  config: vi.fn(),
  uploadStream: vi.fn(),
  attachmentBytes: vi.fn(),
}));

vi.mock("cloudinary", () => ({
  v2: { config: mocks.config, uploader: { upload_stream: mocks.uploadStream } },
}));
vi.mock("@/lib/env", () => ({
  env: {
    CLOUDINARY_CLOUD_NAME: "cloud",
    CLOUDINARY_API_KEY: "key",
    CLOUDINARY_API_SECRET: "secret",
  },
}));
vi.mock("@/lib/resend", () => ({ attachmentBytes: mocks.attachmentBytes }));

import { uploadEmailAsset } from "@/lib/blob-upload";
import { classifyEmailBody } from "@/lib/email-parse";
import type { ReceivedEmail } from "@/lib/resend";

describe("email asset upload", () => {
  const email: ReceivedEmail = {
    id: "email-id",
    from: "sender@example.com",
    to: ["photos@example.com"],
    subject: "Photo",
    created_at: "2026-01-01",
    text: "!-- start\nPath: races/BenChonzie\nTags: 2026\nLicense: Licensed for display by SHR\n!-- end",
    attachments: [
      { id: "a1", filename: "one.jpg" },
      { id: "a2", filename: "two.jpg" },
      { id: "a3", filename: "results.csv" },
      { id: "a4", filename: "three.jpg" },
    ],
  };

  it("uploads a classified photo to its folder with its tags and license", async () => {
    const bytes = Buffer.from("photo");
    mocks.attachmentBytes.mockResolvedValue(bytes);
    const end = vi.fn();
    mocks.uploadStream.mockImplementation((_options, callback) => {
      callback(null, { secure_url: "https://example.com/photo.jpg" });
      return { end };
    });
    const update = classifyEmailBody(email)[0];
    expect(update.values).toBeDefined();

    await expect(uploadEmailAsset(email, update.values!)).resolves.toEqual(
      Array(3).fill({ secure_url: "https://example.com/photo.jpg" }),
    );
    expect(mocks.uploadStream).toHaveBeenCalledTimes(3);
    expect(mocks.uploadStream).toHaveBeenCalledWith(
      expect.objectContaining({
        folder: "races/BenChonzie",
        tags: ["2026"],
        context: "license=Licensed for display by SHR",
      }),
      expect.any(Function),
    );
    expect(end).toHaveBeenCalledTimes(3);
    expect(end).toHaveBeenCalledWith(bytes);
  });

  it("rejects an unsafe folder before uploading", async () => {
    await expect(
      uploadEmailAsset(email, { folder: "races/../other" }),
    ).rejects.toThrow("The asset folder is not allowed");
  });
});
