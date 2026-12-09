import { requireAdmin } from "@/lib/auth-session";
import { getAttachmentDownloadUrl, getReceivedEmail } from "@/lib/resend";
import { uploadableAttachments } from "@/lib/blob-upload";
import { ensureStagingBranch } from "@/lib/github";
import { previewEmail } from "@/lib/review-preview";
import { getEmailStatuses, describeEmailStatus } from "@/lib/email-status";
import { ReviewActions } from "@/components/review-actions";
import { BackHomeLink } from "@/components/back-home-link";
import { RawEmailView } from "@/components/raw-email-view";

export default async function EmailReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  const { id } = await params;
  let email: Awaited<ReturnType<typeof getReceivedEmail>> | undefined;
  try {
    email = await getReceivedEmail(id);
  } catch { }
  if (!email)
    return (
      <main className="p-8">
        <BackHomeLink />
        <h1 className="text-4xl">This email could not be loaded.</h1>
        <p className="mt-4">Please return to the inbox and try again.</p>
      </main>);

  const statuses = await getEmailStatuses();
  const record = statuses[id];
  if (record && record.status !== "pending")
    return (
      <main className="min-h-screen px-6 py-8 md:px-16">
        <BackHomeLink />
        <p className="text-sm font-bold uppercase tracking-[0.18em] text-[var(--accent)]">
          Review update
        </p>
        <h1 className="mt-3 max-w-4xl text-5xl leading-none">
          {email.subject || "(no subject)"}
        </h1>
        <p className="mt-4 text-lg">
          From {email.from}
        </p>
        <p className="mt-8 border-2 border-[var(--ink)] bg-[var(--accent)] p-5 text-lg font-bold">
          {describeEmailStatus(record)}
        </p>
        <RawEmailView text={email.text} html={email.html} />
      </main>);

  let updates: Awaited<ReturnType<typeof previewEmail>>;
  try {
    await ensureStagingBranch(admin.githubAccessToken);
    updates = await previewEmail(admin.githubAccessToken, email);
  } catch (error) {
    console.error("Unable to preview email update", error instanceof Error ? error.message : "unknown error");
    return (
      <main className="min-h-screen px-6 py-8 md:px-16">
        <BackHomeLink />
        <h1 className="text-4xl">This update could not be loaded.</h1>
        <p className="mt-4">Please return to the inbox and try again.</p>
        <RawEmailView text={email.text} html={email.html} />
      </main>);
  }
  const thumbnails = updates.some(({ update }) => update.kind === "blob-upload")
    ? await attachmentThumbnails(email)
    : [];
  return (
  <main className="min-h-screen px-6 py-8 md:px-16">
    <BackHomeLink />
    <p className="text-sm font-bold uppercase tracking-[0.18em] text-[var(--accent)]">
      Review update
    </p>
    <h1 className="mt-3 max-w-4xl text-5xl leading-none">
      {email.subject || "(no subject)"}
    </h1>
    <p className="mt-4 text-lg">
      From {email.from}
    </p>
    <RawEmailView text={email.text} html={email.html} />
    {updates.map(({ update, previewError }, index) => (
      <section key={update.path ?? index} className="mt-10 border-t-2 border-[var(--ink)] pt-5">
        <p className="font-bold uppercase">
          Detected: {update.kind}
        </p>
        <p className="mt-3">
          {update.path ? `File: ${update.path}` : update.reason ?? "This update is ready to review."}
        </p>
        {previewError && (
          <p className="mt-3 border border-amber-700 bg-amber-100 p-3 text-sm">
            {previewError}
          </p>
        )}
        {update.kind === "blob-upload" &&
          <pre className="mt-8 whitespace-pre-wrap border border-[var(--line)] bg-white/50 p-5 text-sm">
            {email.text}
          </pre>
        }
        {update.kind === "blob-upload" && thumbnails.length > 0 &&
          <ul className="mt-6 flex flex-wrap gap-4">
            {thumbnails.map(({ filename, url }) => (
              <li key={filename + url} className="w-40 text-xs">
                {url
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={url} alt={filename} className="h-40 w-40 border border-[var(--line)] object-cover" />
                  : <div className="grid h-40 w-40 place-items-center border border-[var(--line)] bg-white/50">No preview</div>}
                <p className="mt-1 break-all">{filename}</p>
              </li>
            ))}
          </ul>
        }
      </section>
    ))}
    <ReviewActions
      updates={updates}
      emailText={email.text ?? ""}
      emailId={id} />
  </main>);
}

const imageFile = /\.(jpe?g|png|gif|webp|avif)$/i;

async function attachmentThumbnails(email: Awaited<ReturnType<typeof getReceivedEmail>>) {
  return Promise.all(
    uploadableAttachments(email).map(async (attachment) => {
      let url: string | undefined;
      try {
        if (imageFile.test(attachment.filename)) {
          if (attachment.content)
            url = `data:${attachment.content_type ?? "image/jpeg"};base64,${attachment.content}`;
          else if (attachment.id)
            url = await getAttachmentDownloadUrl(email.id, attachment.id);
        }
      } catch (error) {
        console.error("Unable to preview attachment", error instanceof Error ? error.message : "unknown error");
      }
      return { filename: attachment.filename, url };
    }),
  );
}
