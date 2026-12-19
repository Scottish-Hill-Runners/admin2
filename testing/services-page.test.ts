import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ authorize: vi.fn(), read: vi.fn() }));
vi.mock("@/lib/services-auth", () => ({ requireServicesAdmin: mocks.authorize }));
vi.mock("@/lib/services-register", () => ({ readServicesRegister: mocks.read }));
vi.mock("@/app/services/actions", () => ({ saveAccess: vi.fn() }));

import ServicesPage from "@/app/services/page";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.authorize.mockResolvedValue({ user: { login: "editor" } });
});

it("keeps the directory available but reports an unavailable register", async () => {
  mocks.read.mockRejectedValue(new Error("not configured"));
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const html = renderToStaticMarkup(await ServicesPage());
  expect(html).toContain("The access register is unavailable");
  expect(html).toContain("Maintenance checklist");
  expect(html).not.toContain("No access reviews are due");
  log.mockRestore();
});

it("shows overdue records and before/after audit details", async () => {
  mocks.read.mockResolvedValue({
    access: [{
      id: "record", service_id: "github", holder: "Example", role: "Editor",
      status: "active", reviewed_on: "2020-01-01", next_review_on: "2020-02-01",
      updated_by: "editor", updated_at: "2020-01-01T00:00:00Z", version: 1,
    }],
    audit: [{
      id: 1, service_id: "github", actor: "editor", changed_at: "2020-01-01T00:00:00Z",
      action: "updated",
      before: { holder: "Example", role: "Owner", status: "active", reviewed_on: "2020-01-01", next_review_on: "2020-02-01" },
      after: { holder: "Example", role: "Editor", status: "active", reviewed_on: "2020-01-01", next_review_on: "2020-02-01" },
    }],
  });
  const html = renderToStaticMarkup(await ServicesPage());
  expect(html).toContain("Overdue");
  expect(html).toContain("Before: Example");
  expect(html).toContain("After: Example");
  expect(html).toContain("Add an access record");
});

it("does not read the register before authorization", async () => {
  mocks.authorize.mockRejectedValue(new Error("not authorized"));
  await expect(ServicesPage()).rejects.toThrow("not authorized");
  expect(mocks.read).not.toHaveBeenCalled();
});
