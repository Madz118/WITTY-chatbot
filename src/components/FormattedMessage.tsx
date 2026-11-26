import React from 'react';

interface FormattedMessageProps {
  content: string;
}

function renderInline(text: string): React.ReactNode[] {
  // Match **bold**, *italic*, or `code` safely without HTML injection
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#F8FAFC]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-[#E4E4E7]">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="font-mono text-[0.88em] px-1.5 py-0.5 rounded bg-white/8 text-[#22D3EE]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function FormattedMessage({ content }: FormattedMessageProps) {
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: { ordered: boolean; items: string[] } | null = null;

  const flushList = (keyPrefix: string) => {
    if (!listItems) return;
    if (listItems.ordered) {
      blocks.push(
        <ol key={keyPrefix} className="list-decimal pl-5 space-y-1.5 my-2 text-[#F8FAFC]/95">
          {listItems.items.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ol>
      );
    } else {
      blocks.push(
        <ul key={keyPrefix} className="list-disc pl-5 space-y-1.5 my-2 text-[#F8FAFC]/95">
          {listItems.items.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ul>
      );
    }
    listItems = null;
  };

  lines.forEach((rawLine, index) => {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      flushList(`list-${index}`);
      return;
    }

    const unorderedMatch = trimmed.match(/^[-*•]\s+(.*)$/);
    if (unorderedMatch) {
      if (listItems && listItems.ordered) flushList(`list-${index}`);
      if (!listItems) listItems = { ordered: false, items: [] };
      listItems.items.push(unorderedMatch[1]);
      return;
    }

    const orderedMatch = trimmed.match(/^\d+[.)]\s+(.*)$/);
    if (orderedMatch) {
      if (listItems && !listItems.ordered) flushList(`list-${index}`);
      if (!listItems) listItems = { ordered: true, items: [] };
      listItems.items.push(orderedMatch[1]);
      return;
    }

    flushList(`list-${index}`);

    if (trimmed.startsWith('> ')) {
      blocks.push(
        <blockquote
          key={`quote-${index}`}
          className="my-2 px-3.5 py-2 rounded-lg bg-white/[0.04] border border-white/10 text-[#E4E4E7] italic"
        >
          {renderInline(trimmed.slice(2))}
        </blockquote>
      );
      return;
    }

    if (trimmed.startsWith('### ') || trimmed.startsWith('## ')) {
      const headingText = trimmed.replace(/^#{2,3}\s+/, '');
      blocks.push(
        <p key={`h-${index}`} className="font-display font-semibold text-base text-[#F8FAFC] mt-3 mb-1">
          {renderInline(headingText)}
        </p>
      );
      return;
    }

    blocks.push(
      <p key={`p-${index}`} className="leading-[1.65] my-1.5 first:mt-0 last:mb-0 text-[#F8FAFC]/95">
        {renderInline(trimmed)}
      </p>
    );
  });

  flushList('list-end');

  return <div className="text-[15px] break-words">{blocks}</div>;
}
