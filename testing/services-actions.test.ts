import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ requireServicesAdmin: vi.fn(), save: vi.fn(), revalidate: vi.fn() }));
vi.mock("@/lib/services-auth", () => ({ requireServicesAdmin: mocks.requireServicesAdmin }));
vi.mock("@/lib/services-register", () => ({ saveServiceAccess: mocks.save }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));

import { saveAccess } from "@/app/services/actions";

function form() {
  const data = new FormData();
  for (const [key, value] of Object.entries({
    id: "", version: "", serviceId: "github", holder: "Example person", role: "Owner",
    status: "active", reviewedOn: "2026-01-01", nextReviewOn: "2026-12-01",
  })) data.set(key, value);
  return data;
}

describe("Services access action", () => {
  beforeEach(() => vi.resetAllMocks());

  it("authorizes before reading or writing register data", async () => {
    mocks.requireServicesAdmin.mockRejectedValue(new Error("not authorized"));
    await expect(saveAccess({ status: "idle" }, form())).rejects.toThrow("not authorized");
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it("rejects invalid input without writing and records the authorized actor on success", async () => {
    mocks.requireServicesAdmin.mockResolvedValue({ user: { login: "editor" } });
    const invalid = form();
    invalid.set("serviceId", "unknown");
    expect((await saveAccess({ status: "idle" }, invalid)).status).toBe("error");
    expect(mocks.save).not.toHaveBeenCalled();
    expect((await saveAccess({ status: "idle" }, form())).status).toBe("success");
    expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({ serviceId: "github" }), "editor");
    expect(mocks.revalidate).toHaveBeenCalledWith("/services");
  });
});
