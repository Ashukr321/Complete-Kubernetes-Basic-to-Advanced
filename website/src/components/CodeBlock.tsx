"use client";

import { Check, Copy } from "lucide-react";
import { useRef, useState } from "react";

const LABELS: Record<string, string> = {
  yaml: "YAML", bash: "Bash", powershell: "PowerShell", js: "JavaScript", javascript: "JavaScript",
  json: "JSON", dockerfile: "Dockerfile", nginx: "nginx", text: "Text", mermaid: "Mermaid",
};

export default function CodeBlock({ lang, children }: { lang?: string; children: React.ReactNode }) {
  const pre = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(pre.current?.innerText.replace(/\n$/, "") ?? "");
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  return (
    <div className="not-prose group my-5 overflow-hidden rounded-xl border border-neutral-800 bg-[#0d1117]">
      <div className="flex items-center justify-between border-b border-neutral-800 px-4 py-1.5 text-xs text-neutral-400">
        <span className="font-medium">{(lang && LABELS[lang]) || lang || "Code"}</span>
        <button
          type="button"
          onClick={copy}
          aria-label={copied ? "Copied" : "Copy code"}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 transition-colors hover:bg-neutral-800 hover:text-white"
        >
          {copied ? <Check className="size-3.5 text-green-400" /> : <Copy className="size-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre
        ref={pre}
        onClick={(e) => {
          // click on the code itself copies too, unless the reader is selecting text
          if (!window.getSelection()?.toString()) void copy();
          e.stopPropagation();
        }}
        title="Click to copy"
        className="cursor-copy overflow-x-auto p-4 font-mono text-[13px] leading-relaxed text-neutral-100 [&_code]:bg-transparent [&_code]:p-0"
      >
        {children}
      </pre>
    </div>
  );
}
