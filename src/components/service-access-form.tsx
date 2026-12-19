"use client";

import { useActionState } from "react";
import { saveAccess, type ServiceActionState } from "@/app/services/actions";
import type { ServiceAccess } from "@/lib/services-register";

const initialState: ServiceActionState = { status: "idle" };
const inputClass = "mt-1 block w-full border border-[var(--ink)] bg-white px-3 py-2";

export function ServiceAccessForm({ serviceId, record }: { serviceId: string; record?: ServiceAccess }) {
  const [state, action, pending] = useActionState(saveAccess, initialState);
  return (
    <form action={action} className="mt-4 grid gap-4 border-t border-[var(--line)] pt-4 sm:grid-cols-2">
      <input type="hidden" name="serviceId" value={serviceId} />
      <input type="hidden" name="id" value={record?.id ?? ""} />
      <input type="hidden" name="version" value={record?.version ?? ""} />
      <label className="text-sm font-bold">
        Person or account
        <input name="holder" defaultValue={record?.holder} maxLength={100} required className={inputClass} />
      </label>
      <label className="text-sm font-bold">
        Access role
        <input name="role" defaultValue={record?.role} maxLength={100} required className={inputClass} />
      </label>
      <label className="text-sm font-bold">
        Status
        <select name="status" defaultValue={record?.status ?? "unverified"} className={inputClass}>
          <option value="unverified">Unverified</option>
          <option value="active">Active</option>
          <option value="removed">Removed</option>
        </select>
      </label>
      <div />
      <label className="text-sm font-bold">
        Last reviewed
        <input name="reviewedOn" type="date" defaultValue={record?.reviewed_on} required className={inputClass} />
      </label>
      <label className="text-sm font-bold">
        Next review
        <input name="nextReviewOn" type="date" defaultValue={record?.next_review_on} required className={inputClass} />
      </label>
      <div className="sm:col-span-2">
        <button type="submit" disabled={pending} className="border-2 border-[var(--ink)] bg-[var(--accent)] px-4 py-2 font-bold disabled:opacity-50">
          {pending ? "Saving..." : record ? "Save changes" : "Add access record"}
        </button>
        <p role="status" className={`mt-2 text-sm ${state.status === "error" ? "font-bold text-red-800" : ""}`}>
          {state.message}
        </p>
      </div>
    </form>
  );
}
