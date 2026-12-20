import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ authorize: vi.fn(), read: vi.fn() }));
vi.mock("@/lib/services-auth", () => ({ requireServicesAdmin: mocks.authorize }));
vi.mock("@/lib/services-register", () => ({ readServicesRegister: mocks.read }));
vi.mock("@/app/services/actions", () => ({ saveAccess: vi.fn() }));

import ServicesPage from "@/app/services/page";
import { ServiceSteps } from "@/components/service-steps";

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

it("renders Markdown and turns GitHub URLs into badges without changing other links or code", () => {
  const markdown = `1. **Check** https://github.com/owner/repo.
2. Visit http://github.com/owner/other and [docs](https://example.com/).
3. Use \`https://github.com/owner/code\` or https://github.com.example.com/owner/repo.
4. See [the repository](https://github.com/owner/named).`;
  const html = renderToStaticMarkup(createElement(ServiceSteps, { markdown }));

  expect(html).toContain("<ol");
  expect(html.match(/<li>/g)).toHaveLength(4);
  expect(html).toContain("<strong>Check</strong>");
  expect(html).toContain('href="https://github.com/owner/repo"');
  expect(html).toContain('href="http://github.com/owner/other"');
  expect(html).toContain(">owner/repo</span>");
  expect(html).toContain(">owner/other</span>");
  expect(html).toContain(">owner/named</span>");
  expect(html.match(/<svg /g)).toHaveLength(3);
  expect(html).toContain('href="https://example.com/"');
  expect(html).toContain(">docs</a>");
  expect(html).toContain("<code>https://github.com/owner/code</code>");
  expect(html).toContain('href="https://github.com.example.com/owner/repo"');
});

it("renders the service catalog checklist links as GitHub badges", async () => {
  mocks.read.mockResolvedValue({ access: [], audit: [] });
  const html = renderToStaticMarkup(await ServicesPage());
  expect(html).toContain('href="https://github.com/Scottish-Hill-Runners/site-builder"');
  expect(html).toContain(">Scottish-Hill-Runners/site-builder</span>");
  expect(html).toContain('href="https://github.com/Scottish-Hill-Runners/contents"');
});
