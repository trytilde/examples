/** @jsxImportSource react */
// Markdown as React elements, for agents' reports: headings, paragraphs, lists, fenced code,
// quotes, rules, GitHub tables and inline code, emphasis and links. Text is never parsed as HTML,
// so a report cannot inject markup into the frame; links open outside it and only for http(s).
import { Fragment, type ReactNode } from "react";

const INLINE = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*\s][^*]*\*|_[^_\s][^_]*_)|(\[[^\]]+\]\([^)\s]+\))|(https?:\/\/[^\s)<]+)/g;

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    const [token] = m;
    const at = m.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    const key = out.length;
    if (m[1]) out.push(<code key={key} className="rounded bg-tilde-canvas px-1 font-mono text-[11px]">{token.slice(1, -1)}</code>);
    else if (m[2]) out.push(<strong key={key}>{inline(token.slice(2, -2))}</strong>);
    else if (m[3]) out.push(<em key={key}>{inline(token.slice(1, -1))}</em>);
    else {
      const [label, href] = m[4] ? [token.slice(1, token.indexOf("](")), token.slice(token.indexOf("](") + 2, -1)] : [token, token];
      out.push(
        /^https?:\/\//.test(href) ? (
          <a key={key} href={href} target="_blank" rel="noreferrer" className="text-tilde-accent hover:underline" title={href}>
            {m[4] ? inline(label) : label}
          </a>
        ) : (
          <Fragment key={key}>{label}</Fragment>
        ),
      );
    }
    last = at + token.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const cells = (line: string) => line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
const isRule = (line: string) => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(line);
const listItem = /^\s*([-*+]|\d+[.)])\s+(.*)$/;

export function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const key = blocks.length;
    if (!line.trim()) {
      i++;
    } else if (line.trimStart().startsWith("```")) {
      const body: string[] = [];
      for (i++; i < lines.length && !lines[i].trimStart().startsWith("```"); i++) body.push(lines[i]);
      i++;
      blocks.push(
        <pre key={key} className="overflow-x-auto rounded-tilde bg-tilde-canvas p-2 font-mono text-[11px] leading-relaxed [scrollbar-width:thin]">
          {body.join("\n")}
        </pre>,
      );
    } else if (/^#{1,6}\s/.test(line)) {
      const level = line.match(/^#+/)![0].length;
      const content = inline(line.replace(/^#+\s*/, "").replace(/\s*#+$/, ""));
      blocks.push(
        level <= 2 ? (
          <h3 key={key} className="pt-2 text-sm font-semibold">{content}</h3>
        ) : (
          <h4 key={key} className="pt-1 font-semibold">{content}</h4>
        ),
      );
      i++;
    } else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      blocks.push(<hr key={key} className="border-tilde-line" />);
      i++;
    } else if (line.trimStart().startsWith(">")) {
      const body: string[] = [];
      for (; i < lines.length && lines[i].trimStart().startsWith(">"); i++) body.push(lines[i].replace(/^\s*>\s?/, ""));
      blocks.push(
        <blockquote key={key} className="border-l-2 border-tilde-line pl-2 text-tilde-muted">
          <Markdown text={body.join("\n")} />
        </blockquote>,
      );
    } else if (line.includes("|") && i + 1 < lines.length && isRule(lines[i + 1])) {
      const head = cells(line);
      const rows: string[][] = [];
      for (i += 2; i < lines.length && lines[i].includes("|") && lines[i].trim(); i++) rows.push(cells(lines[i]));
      blocks.push(
        <div key={key} className="overflow-x-auto [scrollbar-width:thin]">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr>{head.map((c, n) => <th key={n} className="border-b border-tilde-line px-1.5 py-1 font-medium text-tilde-muted">{inline(c)}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r, n) => (
                <tr key={n}>{head.map((_, m) => <td key={m} className="border-b border-tilde-line/60 px-1.5 py-1 align-top">{inline(r[m] ?? "")}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
    } else if (listItem.test(line)) {
      const ordered = /^\s*\d/.test(line);
      const items: string[] = [];
      for (; i < lines.length && lines[i].trim(); i++) {
        const item = lines[i].match(listItem);
        if (item) items.push(item[2]);
        else if (items.length) items[items.length - 1] += ` ${lines[i].trim()}`;
      }
      const List = ordered ? "ol" : "ul";
      blocks.push(
        <List key={key} className={ordered ? "list-decimal space-y-0.5 pl-5" : "list-disc space-y-0.5 pl-5"}>
          {items.map((item, n) => <li key={n}>{inline(item)}</li>)}
        </List>,
      );
    } else {
      const body: string[] = [];
      for (; i < lines.length && lines[i].trim() && !/^(#{1,6}\s|\s*```|\s*>)/.test(lines[i]) && !listItem.test(lines[i]); i++) body.push(lines[i].trim());
      blocks.push(<p key={key} className="leading-relaxed">{inline(body.join(" "))}</p>);
    }
  }
  return <div className="space-y-2 break-words">{blocks}</div>;
}
