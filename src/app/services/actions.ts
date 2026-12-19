"use server";

import { revalidatePath } from "next/cache";
import { requireServicesAdmin } from "@/lib/services-auth";
import { saveServiceAccess } from "@/lib/services-register";
import { serviceAccessSchema } from "@/lib/services-schema";

export type ServiceActionState = { status: "idle" | "success" | "error"; message?: string };

export async function saveAccess(
  _previous: ServiceActionState,
  formData: FormData,
): Promise<ServiceActionState> {
  const admin = await requireServicesAdmin();
  const parsed = serviceAccessSchema.safeParse({
    id: formData.get("id"),
    version: formData.get("version"),
    serviceId: formData.get("serviceId"),
    holder: formData.get("holder"),
    role: formData.get("role"),
    status: formData.get("status"),
    reviewedOn: formData.get("reviewedOn"),
    nextReviewOn: formData.get("nextReviewOn"),
  });
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }
  try {
    await saveServiceAccess(parsed.data, admin.user.login);
    revalidatePath("/services");
    return { status: "success", message: "Access record saved." };
  } catch (error) {
    console.error("Unable to save service access", error instanceof Error ? error.message : "unknown error");
    return {
      status: "error",
      message: error instanceof Error && error.message.startsWith("This record changed")
        ? error.message
        : "The access record could not be saved. Check the Services database configuration and try again.",
    };
  }
}
