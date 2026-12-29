import { parseRichText } from "@/lib/richtext";

export default function RichText({ text, className = "" }: { text: string; className?: string }) {
  return (
    <div className={`space-y-5 ${className}`}>
      {parseRichText(text).map((lines, i) => (
        <p key={i}>
          {lines.map((spans, j) => (
            <span key={j} className="block">
              {spans.map((s, k) => (s.bold ? <strong key={k}>{s.text}</strong> : s.italic ? <em key={k}>{s.text}</em> : <span key={k}>{s.text}</span>))}
            </span>
          ))}
        </p>
      ))}
    </div>
  );
}
