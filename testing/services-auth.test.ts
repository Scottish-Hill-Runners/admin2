import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ requireAdmin: vi.fn(), redirect: vi.fn() }));
vi.mock("@/lib/auth-session", () => ({ requireAdmin: mocks.requireAdmin }));
vi.mock("@/lib/env", () => ({ env: {}, adminLogins: new Set(["editor"]) }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

import { requireServicesAdmin } from "@/lib/services-auth";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.redirect.mockImplementation(() => { throw new Error("redirect"); });
});

it("rechecks the current allowlist for existing sessions", async () => {
  mocks.requireAdmin.mockResolvedValue({ user: { login: "Editor" } });
  await expect(requireServicesAdmin()).resolves.toMatchObject({ user: { login: "Editor" } });
  mocks.requireAdmin.mockResolvedValue({ user: { login: "removed-user" } });
  await expect(requireServicesAdmin()).rejects.toThrow("redirect");
  expect(mocks.redirect).toHaveBeenCalledWith("/sign-in");
});
