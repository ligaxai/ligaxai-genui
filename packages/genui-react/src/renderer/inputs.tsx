'use client';

import * as React from 'react';

import { Checkbox } from '../ui/checkbox';
import { Input } from '../ui/input';
import { SegmentedControl, SegmentedControlItem } from '../ui/segmented-control';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Slider } from '../ui/slider';
import { Switch } from '../ui/switch';
import { Textarea } from '../ui/textarea';
import { formatValue, sliderRange, type ComponentNode, type Value } from '@ligaxai/genui';
import { cn } from '../ui/utils';

import { useResolvers, useSurface } from './context';

type P<T> = { node: ComponentNode & { props: T } };
type Option = string | { label: string; value: string | number };

const optionValue = (option: Option) =>
  typeof option === 'string' ? option : String(option.value);
const optionLabel = (option: Option) => (typeof option === 'string' ? option : option.label);

/** The bound value and a setter that goes through the store (coerced, clamped, undoable). */
function useBinding(key: string) {
  const { values, dispatch } = useSurface();
  const set = React.useCallback(
    (value: Value) => React.startTransition(() => dispatch({ type: 'set', key, value })),
    [dispatch, key],
  );
  return [values[key], set] as const;
}

function FieldLabel({
  htmlFor,
  children,
  aside,
}: {
  htmlFor?: string;
  children: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between gap-3">
      <label htmlFor={htmlFor} className="text-body-sm font-medium text-foreground">
        {children}
      </label>
      {aside}
    </div>
  );
}

/**
 * A number shown formatted and typed exactly: "₹1,00,000" at rest, "100000" while editing.
 *
 * Beside every slider (WCAG 2.2 SC 2.5.7 — dragging must not be the only way, and a slider over a
 * ₹1 crore range cannot hit ₹6,15,000 by hand) and as the `number` component itself.
 */
function ExactField({
  id,
  value,
  fmt,
  label,
  onCommit,
  className,
  variant = 'field',
}: {
  id?: string;
  value: Value | undefined;
  fmt?: string;
  label: string;
  onCommit: (raw: string) => void;
  className?: string;
  /** `inline`: reads as the value itself (a slider's headline figure), a field only on focus. */
  variant?: 'field' | 'inline';
}) {
  const { host } = useSurface();
  const [draft, setDraft] = React.useState<string | null>(null);
  const shown =
    draft ??
    (typeof value === 'number' ? formatValue(value, fmt, host.locale) : String(value ?? ''));
  const commit = () => {
    if (draft !== null && draft.trim() !== '') onCommit(draft);
    setDraft(null);
  };
  const shared = {
    id,
    inputMode: 'decimal' as const,
    'aria-label': label,
    value: shown,
    onFocus: () =>
      setDraft(
        typeof value === 'number' ? String(Math.round(value * 1e6) / 1e6) : String(value ?? ''),
      ),
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => setDraft(event.target.value),
    onBlur: commit,
    onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        commit();
      } else if (event.key === 'Escape') {
        setDraft(null);
      }
    },
  };
  if (variant === 'inline') {
    // A plain input, not the field primitive: it must read as the figure itself — no box until it is
    // hovered or focused — and the primitive's chrome is a stylesheet class utilities do not outrank.
    return (
      <input
        {...shared}
        className={cn(
          'block h-9 w-full rounded-md border border-transparent bg-transparent px-0 text-lg font-semibold tabular-nums tracking-tight text-foreground outline-none transition-[padding,border-color] duration-(--dur-fast)',
          'hover:border-border focus-visible:border-ring focus-visible:px-2 focus-visible:ring-2 focus-visible:ring-ring/30 motion-reduce:transition-none pointer-coarse:h-11',
          className,
        )}
      />
    );
  }
  return (
    <Input
      {...shared}
      className={cn('h-8 text-right tabular-nums pointer-coarse:h-11', className)}
    />
  );
}

export function SliderNode({
  node,
}: P<{
  bind: string;
  label: string;
  min?: number;
  max?: number;
  step?: number;
  fmt?: string;
}>) {
  const { text } = useResolvers();
  const { host } = useSurface();
  const [value, set] = useBinding(node.props.bind);
  const { min, max } = sliderRange(node.props, value);
  const step =
    node.props.step ?? (max - min > 1000 ? Math.round((max - min) / 200) : (max - min) / 100 || 1);
  const numeric = typeof value === 'number' ? value : min;
  // The thumb follows the hand at once; the store (and every derived value) follows in a transition.
  const [thumb, setThumb] = React.useState(numeric);
  const dragging = React.useRef(false);
  React.useEffect(() => {
    if (!dragging.current) setThumb(numeric);
  }, [numeric]);
  const label = text(node.props.label);
  const id = React.useId();
  return (
    <div className="min-w-0">
      {/* Label, then the value in bold, then the track: the value is also the exact-entry field. */}
      <label htmlFor={id} className="block text-body-sm text-muted-foreground">
        {label}
      </label>
      <ExactField
        value={thumb}
        fmt={node.props.fmt}
        label={`${label}, exact value`}
        onCommit={(raw) => set(raw)}
        variant="inline"
      />
      {/* Padding enlarges the hit area around a thin track (SC 2.5.8; Volt: 44 px on coarse pointers). */}
      <div className="py-2 pointer-coarse:py-3">
        <Slider
          id={id}
          min={min}
          max={max}
          step={step}
          value={[thumb]}
          aria-label={label}
          getAriaValueText={(v) => formatValue(v, node.props.fmt, host.locale)}
          onValueChange={([next]) => {
            dragging.current = true;
            setThumb(next);
            set(next);
          }}
          onValueCommitted={() => {
            dragging.current = false;
          }}
        />
      </div>
    </div>
  );
}

export function NumberNode({ node }: P<{ bind: string; label: string; fmt?: string }>) {
  const { text } = useResolvers();
  const [value, set] = useBinding(node.props.bind);
  const id = React.useId();
  const label = text(node.props.label);
  return (
    <div className="min-w-0">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <ExactField
        id={id}
        value={value}
        fmt={node.props.fmt}
        label={label}
        onCommit={(raw) => set(raw)}
      />
    </div>
  );
}

export function TextNode({
  node,
}: P<{
  bind: string;
  label: string;
  placeholder?: string;
  multiline?: boolean;
}>) {
  const { text } = useResolvers();
  const [value, set] = useBinding(node.props.bind);
  const [draft, setDraft] = React.useState<string | null>(null);
  const id = React.useId();
  const shared = {
    id,
    value: draft ?? String(value ?? ''),
    placeholder: node.props.placeholder ? text(node.props.placeholder) : undefined,
    onChange: (event: React.ChangeEvent<HTMLInputElement & HTMLTextAreaElement>) =>
      setDraft(event.target.value),
    // Committed on blur, not per keystroke: every derived value would otherwise recompute per letter.
    onBlur: () => {
      if (draft !== null) set(draft);
      setDraft(null);
    },
  };
  return (
    <div className="min-w-0">
      <FieldLabel htmlFor={id}>{text(node.props.label)}</FieldLabel>
      {node.props.multiline ? <Textarea rows={3} {...shared} /> : <Input {...shared} />}
    </div>
  );
}

export function SelectNode({ node }: P<{ bind: string; label: string; options: Option[] }>) {
  const { text } = useResolvers();
  const [value, set] = useBinding(node.props.bind);
  const id = React.useId();
  return (
    <div className="min-w-0">
      <FieldLabel htmlFor={id}>{text(node.props.label)}</FieldLabel>
      <Select
        value={String(value ?? '')}
        onValueChange={(next) => set(next)}
        // So the trigger shows an option's label, not its value.
        items={node.props.options.map((option) => ({
          value: optionValue(option),
          label: text(optionLabel(option)),
        }))}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {node.props.options.map((option) => (
            <SelectItem key={optionValue(option)} value={optionValue(option)}>
              {text(optionLabel(option))}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function SegmentedNode({ node }: P<{ bind: string; label?: string; options: Option[] }>) {
  const { text } = useResolvers();
  const [value, set] = useBinding(node.props.bind);
  const label = node.props.label ? text(node.props.label) : undefined;
  return (
    <div className="min-w-0">
      {label && <p className="mb-1.5 text-body-sm font-medium text-foreground">{label}</p>}
      <div className="max-w-full overflow-x-auto">
        <SegmentedControl
          aria-label={label}
          value={String(value ?? '')}
          onValueChange={(next) => set(next)}
          size="sm"
        >
          {node.props.options.map((option) => (
            <SegmentedControlItem key={optionValue(option)} value={optionValue(option)}>
              {text(optionLabel(option))}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
      </div>
    </div>
  );
}

export function ToggleNode({ node }: P<{ bind: string; label: string }>) {
  const { text } = useResolvers();
  const [value, set] = useBinding(node.props.bind);
  const id = React.useId();
  return (
    <div className="flex min-w-0 items-center justify-between gap-3 py-1">
      <label htmlFor={id} className="text-body-sm font-medium text-foreground">
        {text(node.props.label)}
      </label>
      <Switch id={id} checked={value === true} onCheckedChange={(checked) => set(checked)} />
    </div>
  );
}

export function CheckboxNode({ node }: P<{ bind: string; label: string }>) {
  const { text } = useResolvers();
  const [value, set] = useBinding(node.props.bind);
  const id = React.useId();
  return (
    <div className="flex min-w-0 items-center gap-3 py-1">
      <Checkbox
        id={id}
        checked={value === true}
        onCheckedChange={(checked) => set(checked === true)}
      />
      <label htmlFor={id} className="text-body-sm text-foreground">
        {text(node.props.label)}
      </label>
    </div>
  );
}

export function DateNode({ node }: P<{ bind: string; label: string }>) {
  const { text } = useResolvers();
  const [value, set] = useBinding(node.props.bind);
  const id = React.useId();
  return (
    <div className="min-w-0">
      <FieldLabel htmlFor={id}>{text(node.props.label)}</FieldLabel>
      <Input
        id={id}
        type="date"
        value={String(value ?? '')}
        onChange={(event) => set(event.target.value)}
      />
    </div>
  );
}

export function PresetsNode({
  node,
}: P<{
  options: { label: string; note?: string; set: Record<string, unknown> }[];
  label?: string;
}>) {
  const { text, value } = useResolvers();
  const { runtime, dispatch } = useSurface();
  const key = `preset:${node.id}`;
  const chosen = typeof runtime.ui[key] === 'number' ? (runtime.ui[key] as number) : undefined;
  const id = React.useId();
  const choose = (index: number) => {
    const option = node.props.options[index];
    if (!option) return;
    const values: Record<string, Value> = {};
    for (const [k, raw] of Object.entries(option.set)) {
      const resolved = value(raw);
      if (resolved !== undefined) values[k] = resolved;
    }
    React.startTransition(() => {
      dispatch({ type: 'setMany', values });
      dispatch({ type: 'ui', key, value: index });
    });
  };
  const note = chosen !== undefined ? node.props.options[chosen]?.note : undefined;
  return (
    <div className="min-w-0">
      <FieldLabel htmlFor={id}>{text(node.props.label ?? 'Scenario')}</FieldLabel>
      <Select
        value={chosen !== undefined ? String(chosen) : null}
        onValueChange={(next) => choose(Number(next))}
        // So the trigger shows the scenario's name, not its index.
        items={node.props.options.map((option, i) => ({
          value: String(i),
          label: text(option.label),
        }))}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue placeholder="Choose a scenario" />
        </SelectTrigger>
        <SelectContent>
          {node.props.options.map((option, i) => (
            <SelectItem key={i} value={String(i)}>
              {text(option.label)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {note && <p className="mt-1.5 text-caption text-muted-foreground">{text(note)}</p>}
    </div>
  );
}
