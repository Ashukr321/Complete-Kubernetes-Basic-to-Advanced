import Link from "next/link";
import { Children, isValidElement, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import dockerfile from "highlight.js/lib/languages/dockerfile";
import nginx from "highlight.js/lib/languages/nginx";
import powershell from "highlight.js/lib/languages/powershell";
import { common } from "lowlight";
import rehypeHighlight from "rehype-highlight";
import rehypeRaw from "rehype-raw";
import remarkGfm from "remark-gfm";
import { githubSlug } from "@/lib/slug";
import CodeBlock from "./CodeBlock";

const HIGHLIGHT = { languages: { ...common, dockerfile, nginx, powershell }, plainText: ["text", "mermaid"] };

function textOf(node: ReactNode): string {
  return Children.toArray(node)
    .map((c) => (typeof c === "string" || typeof c === "number" ? String(c) : isValidElement<{ children?: ReactNode }>(c) ? textOf(c.props.children) : ""))
    .join("");
}

function buildComponents(): Components {
  const seen = new Map<string, number>();
  const id = (children: ReactNode) => {
    const base = githubSlug(textOf(children));
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return n ? `${base}-${n}` : base;
  };
  return {
    h2: ({ children }) => <h2 id={id(children)}>{children}</h2>,
    h3: ({ children }) => <h3 id={id(children)}>{children}</h3>,
    h4: ({ children }) => <h4 id={id(children)}>{children}</h4>,
    a: ({ href = "", children }) => {
      if (href.startsWith("/docs/")) return <Link href={href}>{children}</Link>;
      if (/^https?:/.test(href))
        return (
          <a href={href} target="_blank" rel="noopener noreferrer">
            {children}
          </a>
        );
      return <a href={href}>{children}</a>;
    },
    pre: ({ node, children }) => {
      const code = node?.children[0];
      const cls = code && code.type === "element" ? String(code.properties.className ?? "") : "";
      return <CodeBlock lang={cls.match(/language-([\w-]+)/)?.[1]}>{children}</CodeBlock>;
    },
    // eslint-disable-next-line @next/next/no-img-element
    img: ({ src, alt }) => <img src={typeof src === "string" ? src : undefined} alt={alt ?? ""} loading="lazy" />,
  };
}

export default function Markdown({ body }: { body: string }) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeRaw, [rehypeHighlight, HIGHLIGHT]]} components={buildComponents()}>
      {body}
    </ReactMarkdown>
  );
}
