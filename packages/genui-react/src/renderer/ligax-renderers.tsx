'use client';

import { ActionsNode } from './actions';
import { ChartNode } from './chart';
import { BadgeNode, Callout, Heading, Kv, Md, ProgressNode, Stat, Stats } from './content';
import {
  ApprovalNode,
  AvatarNode,
  FishboneNode,
  GanttNode,
  HeatmapNode,
  PhotoNode,
} from './extras';
import { ChecklistNode, CompareNode, StepsNode, TableNode, TimelineNode } from './data';
import { FlowNode } from './flow';
import {
  CheckboxNode,
  DateNode,
  NumberNode,
  PresetsNode,
  SegmentedNode,
  SelectNode,
  SliderNode,
  TextNode,
  ToggleNode,
} from './inputs';
import { Card, CollapsibleNode, Divider, Grid, Section, Stack, TabsNode } from './layout';
import type { NodeRenderer } from './node';

/**
 * Every LigaX catalogue type and the component that draws it. A test checks this against
 * `LIGAX_CATALOG`, so a component added to the catalogue without a renderer fails the suite rather
 * than drawing "could not be shown". A host's own types (the platform's page components) are added
 * beside these through `GenUiProvider`'s `renderers`.
 */
export const LIGAX_RENDERERS: Readonly<Record<string, NodeRenderer>> = {
  stack: Stack as NodeRenderer,
  grid: Grid as NodeRenderer,
  card: Card as NodeRenderer,
  section: Section as NodeRenderer,
  tabs: TabsNode as NodeRenderer,
  collapsible: CollapsibleNode as NodeRenderer,
  divider: Divider as NodeRenderer,
  md: Md as NodeRenderer,
  heading: Heading as NodeRenderer,
  callout: Callout as NodeRenderer,
  badge: BadgeNode as NodeRenderer,
  kv: Kv as NodeRenderer,
  stat: Stat as NodeRenderer,
  stats: Stats as NodeRenderer,
  progress: ProgressNode as NodeRenderer,
  table: TableNode as NodeRenderer,
  chart: ChartNode as NodeRenderer,
  timeline: TimelineNode as NodeRenderer,
  steps: StepsNode as NodeRenderer,
  checklist: ChecklistNode as NodeRenderer,
  compare: CompareNode as NodeRenderer,
  flow: FlowNode as NodeRenderer,
  slider: SliderNode as NodeRenderer,
  number: NumberNode as NodeRenderer,
  text: TextNode as NodeRenderer,
  select: SelectNode as NodeRenderer,
  segmented: SegmentedNode as NodeRenderer,
  toggle: ToggleNode as NodeRenderer,
  checkbox: CheckboxNode as NodeRenderer,
  date: DateNode as NodeRenderer,
  presets: PresetsNode as NodeRenderer,
  actions: ActionsNode as NodeRenderer,
};

/**
 * The extra catalogue's types (`EXTRA_CATALOG`). Drawn by default, so a host that opts a model into
 * one of them (`extrasFor`) needs no renderer of its own; a test keeps these equal to the catalogue.
 */
export const EXTRA_RENDERERS: Readonly<Record<string, NodeRenderer>> = {
  approval: ApprovalNode as NodeRenderer,
  gantt: GanttNode as NodeRenderer,
  heatmap: HeatmapNode as NodeRenderer,
  fishbone: FishboneNode as NodeRenderer,
  avatar: AvatarNode as NodeRenderer,
  photo: PhotoNode as NodeRenderer,
};
