import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { GithubReference } from "@/components/github-reference";

export function ServiceSteps({ markdown }: { markdown: string }) {
  return (
    <div className="mt-3 text-sm">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          ol: ({ children, start }) => <ol className="list-decimal space-y-2 pl-5" start={start}>{children}</ol>,
          ul: ({ children }) => <ul className="list-disc space-y-2 pl-5">{children}</ul>,
          a: ({ href, title, children }) => {
            if (href && URL.canParse(href)) {
              const url = new URL(href);
              if ((url.protocol === "http:" || url.protocol === "https:") && url.hostname === "github.com") {
                return <GithubReference url={href} />;
              }
            }
            return <a href={href} title={title} className="underline underline-offset-4">{children}</a>;
          },
        }}
      >
        {markdown}
      </ReactMarkdown>
    </div>
  );
}
