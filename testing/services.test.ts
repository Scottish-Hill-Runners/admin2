import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  env: {
    SERVICES_D1_ACCOUNT_ID: "account",
    SERVICES_D1_DATABASE_ID: "database",
    SERVICES_D1_API_TOKEN: "private-token",
  },
}));
vi.mock("@/lib/env", () => ({ env: mocks.env }));

import { serviceAccessSchema } from "@/lib/services-schema";
import { readServicesRegister, saveServiceAccess } from "@/lib/services-register";

const values = {
  id: "",
  version: "",
  serviceId: "cloudflare",
  holder: "Example person",
  role: "Administrator",
  status: "unverified" as const,
  reviewedOn: "2026-01-01",
  nextReviewOn: "2026-04-01",
};

function d1Response(rows: unknown[]) {
  return new Response(JSON.stringify({ success: true, result: [{ success: true, results: rows }] }));
}

describe("Services register", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("validates service, dates and the record version together", () => {
    expect(serviceAccessSchema.safeParse(values).success).toBe(true);
    expect(serviceAccessSchema.safeParse({ ...values, serviceId: "other" }).success).toBe(false);
    expect(serviceAccessSchema.safeParse({ ...values, reviewedOn: "2026-02-30" }).success).toBe(false);
    expect(serviceAccessSchema.safeParse({ ...values, nextReviewOn: "2025-12-31" }).success).toBe(false);
    expect(serviceAccessSchema.safeParse({ ...values, id: "c516701e-5997-4999-8c11-30c7e1484e86" }).success).toBe(false);
  });

  it("uses a parameterised D1 request and keeps values out of the URL", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(d1Response([{ id: "new" }]));
    await saveServiceAccess(values, "editor");
    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe("https://api.cloudflare.com/client/v4/accounts/account/d1/database/database/query");
    expect(options?.headers).toMatchObject({ Authorization: "Bearer private-token" });
    const body = JSON.parse(String(options?.body));
    expect(body.sql).toContain("VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
    expect(body.sql).not.toContain(values.holder);
    expect(body.params).toContain(values.holder);
    expect(body.params).toContain("editor");
    expect(options?.cache).toBe("no-store");
  });

  it("rejects stale updates and unconfirmed writes", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => d1Response([]));
    await expect(saveServiceAccess({
      ...values, id: "c516701e-5997-4999-8c11-30c7e1484e86", version: "1",
    }, "editor")).rejects.toThrow("record changed");
    await expect(saveServiceAccess(values, "editor")).rejects.toThrow("did not confirm");
  });

  it("does not mistake an API failure for an empty register", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response(JSON.stringify({ success: false }), { status: 200 }));
    await expect(readServicesRegister()).rejects.toThrow("invalid response");
  });

  it("reads access records and parses their audit snapshots", async () => {
    const snapshot = { holder: "Example", role: "Owner", status: "active", reviewed_on: "2026-01-01", next_review_on: "2026-04-01" };
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, options) => {
      const { sql } = JSON.parse(String(options?.body));
      return d1Response(sql.includes("FROM service_access_audit")
        ? [{ id: 1, service_id: "github", actor: "editor", changed_at: "2026-01-01", action: "created", before_json: null, after_json: JSON.stringify(snapshot) }]
        : [{ id: "id", service_id: "github", ...snapshot, updated_by: "editor", updated_at: "2026-01-01", version: 1 }]);
    });
    const result = await readServicesRegister();
    expect(result.access[0].holder).toBe("Example");
    expect(result.audit[0].before).toBeNull();
    expect(result.audit[0].after).toEqual(snapshot);
  });
});
