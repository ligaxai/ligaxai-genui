'use client';

import * as React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

import {
  A2uiSurfaceProcessor,
  messageParts,
  parseChartBlock,
  type A2uiServerMessage,
} from '@ligaxai/genui';

import { useGenUiConfig } from './provider';
import { ChartView } from './renderer/chart';
import { markdownComponents } from './renderer/content';
import { GenUiSurface } from './renderer/GenUiSurface';
import { useGenUiHost } from './renderer/host';
import { Skeleton } from './ui/skeleton';

const MD_PLUGINS = [remarkGfm];

/**
 * One reply from a model: its markdown, and every view, chart, diagram and A2UI surface in it, drawn
 * in place as the text streams. Give it the text so far; nothing else is needed.
 *
 * Markdown is drawn the host's way (`renderMarkdown`) or with a safe fallback (no raw HTML, no
 * images, links only to allowed https sites). Diagrams use the host's `renderDiagram`; without one,
 * their source is shown as code.
 */
export function GenUiMessage({
  text,
  streaming = false,
  className,
}: {
  text: string;
  /** More text is coming: an unclosed block is drawn as still arriving. */
  streaming?: boolean;
  className?: string;
}) {
  const parts = React.useMemo(() => messageParts(text), [text]);
  return (
    <div data-lgx-ui="" className={className ?? 'lgx-message min-w-0 space-y-3'}>
      {parts.map((part, i) =>
        part.kind === 'markdown' ? (
          <Markdown key={`md-${i}`} text={part.text} />
        ) : (
          <Block
            key={`${part.lang}-${part.index}`}
            lang={part.lang}
            source={part.source}
            complete={part.complete || !streaming}
          />
        ),
      )}
    </div>
  );
}

function Markdown({ text }: { text: string }) {
  const host = useGenUiHost();
  const components = React.useMemo(
    () => markdownComponents(host.allowedLinkHosts),
    [host.allowedLinkHosts],
  );
  if (host.renderMarkdown) return <>{host.renderMarkdown(text)}</>;
  return (
    <div className="min-w-0 space-y-2 text-body-sm">
      <ReactMarkdown
        remarkPlugins={MD_PLUGINS}
        components={components}
        disallowedElements={['img']}
        skipHtml
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}

function Block({
  lang,
  source,
  complete,
}: {
  lang: 'ligax-ui' | 'ligax-chart' | 'mermaid' | 'a2ui';
  source: string;
  complete: boolean;
}) {
  const host = useGenUiHost();
  switch (lang) {
    case 'ligax-ui':
      return <GenUiSurface source={source} complete={complete} />;
    case 'ligax-chart': {
      if (!complete) return <Skeleton className="h-[260px] w-full rounded-xl" aria-hidden />;
      const parsed = parseChartBlock(source);
      if (!('spec' in parsed)) return <Markdown text={'```\n' + source + '\n```'} />;
      return <ChartView spec={parsed.spec} />;
    }
    case 'mermaid':
      if (host.renderDiagram) return <>{host.renderDiagram(source, !complete)}</>;
      return (
        <pre className="overflow-x-auto rounded-lg bg-muted p-3 text-caption">
          <code>{source}</code>
        </pre>
      );
    case 'a2ui':
      return <A2uiBlock source={source} complete={complete} />;
  }
}

/** ```a2ui: one A2UI message per line, drawn through the same parser as everything else. */
function A2uiBlock({ source, complete }: { source: string; complete: boolean }) {
  const { catalog } = useGenUiConfig();
  const surfaces = React.useMemo(() => {
    const processor = new A2uiSurfaceProcessor({ catalogs: [catalog] });
    const lines = source.split('\n');
    // While streaming, the last line may be half-written: only whole lines are applied.
    const whole = complete ? lines : lines.slice(0, -1);
    for (const line of whole) {
      if (!line.trim()) continue;
      try {
        processor.apply(JSON.parse(line) as A2uiServerMessage);
      } catch {
        // A line that is not JSON is skipped; the processor reports protocol errors itself.
      }
    }
    return processor.surfaces();
  }, [source, complete, catalog]);
  return (
    <>
      {surfaces.map((surface) => (
        <GenUiSurface key={surface.surfaceId} definition={surface.definition} />
      ))}
    </>
  );
}
