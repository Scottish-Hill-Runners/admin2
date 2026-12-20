import { githubReferenceHtml } from "@/lib/github-reference";

export function GithubReference({ url }: { url: string }) {
  return <span dangerouslySetInnerHTML={{ __html: githubReferenceHtml(url) }} />;
}
