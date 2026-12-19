import { z } from "zod";
import { getService } from "@/lib/services-catalog";

export const serviceAccessSchema = z.object({
  id: z.union([z.literal(""), z.uuid()]),
  version: z.union([z.literal(""), z.string().regex(/^[1-9]\d{0,8}$/)]),
  serviceId: z.string().refine((value) => Boolean(getService(value)), "Choose a known service."),
  holder: z.string().trim().min(1, "Enter a person or account.").max(100),
  role: z.string().trim().min(1, "Enter an access role.").max(100),
  status: z.enum(["active", "removed", "unverified"]),
  reviewedOn: z.iso.date(),
  nextReviewOn: z.iso.date(),
}).superRefine((value, context) => {
  if ((value.id === "") !== (value.version === "")) {
    context.addIssue({ code: "custom", path: ["id"], message: "Invalid record. Reload the page." });
  }
  if (value.nextReviewOn < value.reviewedOn) {
    context.addIssue({ code: "custom", path: ["nextReviewOn"], message: "Next review must not be before the last review." });
  }
});

export type ServiceAccessValues = z.infer<typeof serviceAccessSchema>;
