import { z } from "zod";
import { env } from "@/lib/env";
import type { ServiceAccessValues } from "@/lib/services-schema";

const accessSchema = z.object({
  id: z.string(),
  service_id: z.string(),
  holder: z.string(),
  role: z.string(),
  status: z.enum(["active", "removed", "unverified"]),
  reviewed_on: z.string(),
  next_review_on: z.string(),
  updated_by: z.string(),
  updated_at: z.string(),
  version: z.number().int(),
});

const snapshotSchema = z.object({
  holder: z.string(),
  role: z.string(),
  status: z.string(),
  reviewed_on: z.string(),
  next_review_on: z.string(),
});

const auditSchema = z.object({
  id: z.number(),
  service_id: z.string(),
  actor: z.string(),
  changed_at: z.string(),
  action: z.enum(["created", "updated"]),
  before_json: z.string().nullable(),
  after_json: z.string(),
});

const responseSchema = z.object({
  success: z.literal(true),
  result: z.tuple([z.object({ success: z.literal(true), results: z.array(z.unknown()) })]),
});

export type ServiceAccess = z.infer<typeof accessSchema>;
export type ServiceAudit = Omit<z.infer<typeof auditSchema>, "before_json" | "after_json"> & {
  before: z.infer<typeof snapshotSchema> | null;
  after: z.infer<typeof snapshotSchema>;
};

async function query(sql: string, params: string[] = []) {
  const { SERVICES_D1_ACCOUNT_ID: account, SERVICES_D1_DATABASE_ID: database, SERVICES_D1_API_TOKEN: token } = env;
  if (!account || !database || !token) throw new Error("Services register is not configured.");
  const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/d1/database/${encodeURIComponent(database)}/query`;
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ sql, params }),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Services database request failed (HTTP ${response.status}).`);
  const result = responseSchema.safeParse(await response.json());
  if (!result.success) throw new Error("Services database returned an invalid response.");
  return result.data.result[0].results;
}

export async function readServicesRegister(): Promise<{ access: ServiceAccess[]; audit: ServiceAudit[] }> {
  const [accessRows, auditRows] = await Promise.all([
    query("SELECT * FROM service_access ORDER BY service_id, holder COLLATE NOCASE"),
    query("SELECT id, service_id, actor, changed_at, action, before_json, after_json FROM service_access_audit ORDER BY id DESC LIMIT 50"),
  ]);
  return {
    access: z.array(accessSchema).parse(accessRows),
    audit: z.array(auditSchema).parse(auditRows).map(({ before_json, after_json, ...entry }) => ({
      ...entry,
      before: before_json === null ? null : snapshotSchema.parse(JSON.parse(before_json)),
      after: snapshotSchema.parse(JSON.parse(after_json)),
    })),
  };
}

export async function saveServiceAccess(values: ServiceAccessValues, actor: string): Promise<void> {
  const now = new Date().toISOString();
  const common = [values.holder, values.role, values.status, values.reviewedOn, values.nextReviewOn, actor, now];
  if (!values.id) {
    const rows = await query(
      "INSERT INTO service_access (id, service_id, holder, role, status, reviewed_on, next_review_on, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id",
      [crypto.randomUUID(), values.serviceId, ...common],
    );
    if (rows.length !== 1) throw new Error("Services database did not confirm the new record.");
    return;
  }
  const rows = await query(
    "UPDATE service_access SET holder = ?, role = ?, status = ?, reviewed_on = ?, next_review_on = ?, updated_by = ?, updated_at = ?, version = version + 1 WHERE id = ? AND service_id = ? AND version = ? RETURNING id",
    [...common, values.id, values.serviceId, values.version],
  );
  if (rows.length !== 1) throw new Error("This record changed or no longer exists. Reload the page before saving.");
}
