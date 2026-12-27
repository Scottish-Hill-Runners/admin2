import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { z } from "zod";

const serviceSchema = z.object({
  id: z.string(),
  name: z.string(),
  purpose: z.string(),
  url: z.string().optional(),
  notes: z.string(),
});

const catalogPath = join(process.cwd(), "src/lib/services-catalog.yaml");

export const services = z
  .array(serviceSchema)
  .parse(parse(readFileSync(catalogPath, "utf8")));

export function getService(id: string) {
  return services.find((service) => service.id === id);
}
