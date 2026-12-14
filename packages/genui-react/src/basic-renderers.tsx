'use client';

/**
 * The four A2UI basic-catalogue components with no LigaX equivalent (`image`, `icon`, `media`,
 * `modal`; see `BRIDGE_ENTRIES` in the core). Drawn when an A2UI agent sends them; never taught to
 * a model.
 *
 * Remote media loads only from hosts on `allowedImageHosts` (an image is a request the person did not
 * choose); otherwise the alt text stands in.
 */

import * as React from 'react';
import { ArrowClockwise } from '@phosphor-icons/react/dist/ssr/ArrowClockwise';
import { ArrowLeft } from '@phosphor-icons/react/dist/ssr/ArrowLeft';
import { ArrowRight } from '@phosphor-icons/react/dist/ssr/ArrowRight';
import { Bell } from '@phosphor-icons/react/dist/ssr/Bell';
import { BellSlash } from '@phosphor-icons/react/dist/ssr/BellSlash';
import { Calendar } from '@phosphor-icons/react/dist/ssr/Calendar';
import { CalendarDots } from '@phosphor-icons/react/dist/ssr/CalendarDots';
import { Camera } from '@phosphor-icons/react/dist/ssr/Camera';
import { Check } from '@phosphor-icons/react/dist/ssr/Check';
import { CreditCard } from '@phosphor-icons/react/dist/ssr/CreditCard';
import { DotsThree } from '@phosphor-icons/react/dist/ssr/DotsThree';
import { DotsThreeVertical } from '@phosphor-icons/react/dist/ssr/DotsThreeVertical';
import { DownloadSimple } from '@phosphor-icons/react/dist/ssr/DownloadSimple';
import { Envelope } from '@phosphor-icons/react/dist/ssr/Envelope';
import { Eye } from '@phosphor-icons/react/dist/ssr/Eye';
import { EyeSlash } from '@phosphor-icons/react/dist/ssr/EyeSlash';
import { FastForward } from '@phosphor-icons/react/dist/ssr/FastForward';
import { Folder } from '@phosphor-icons/react/dist/ssr/Folder';
import { Gear } from '@phosphor-icons/react/dist/ssr/Gear';
import { Heart } from '@phosphor-icons/react/dist/ssr/Heart';
import { HeartBreak } from '@phosphor-icons/react/dist/ssr/HeartBreak';
import { House } from '@phosphor-icons/react/dist/ssr/House';
import { Image as ImageIcon } from '@phosphor-icons/react/dist/ssr/Image';
import { Info } from '@phosphor-icons/react/dist/ssr/Info';
import { List } from '@phosphor-icons/react/dist/ssr/List';
import { Lock } from '@phosphor-icons/react/dist/ssr/Lock';
import { LockOpen } from '@phosphor-icons/react/dist/ssr/LockOpen';
import { MagnifyingGlass } from '@phosphor-icons/react/dist/ssr/MagnifyingGlass';
import { MapPin } from '@phosphor-icons/react/dist/ssr/MapPin';
import { PaperPlaneTilt } from '@phosphor-icons/react/dist/ssr/PaperPlaneTilt';
import { Paperclip } from '@phosphor-icons/react/dist/ssr/Paperclip';
import { Pause } from '@phosphor-icons/react/dist/ssr/Pause';
import { PencilSimple } from '@phosphor-icons/react/dist/ssr/PencilSimple';
import { Phone } from '@phosphor-icons/react/dist/ssr/Phone';
import { Play } from '@phosphor-icons/react/dist/ssr/Play';
import { Plus } from '@phosphor-icons/react/dist/ssr/Plus';
import { Printer } from '@phosphor-icons/react/dist/ssr/Printer';
import { Question } from '@phosphor-icons/react/dist/ssr/Question';
import { Rewind } from '@phosphor-icons/react/dist/ssr/Rewind';
import { ShareNetwork } from '@phosphor-icons/react/dist/ssr/ShareNetwork';
import { ShoppingCart } from '@phosphor-icons/react/dist/ssr/ShoppingCart';
import { SkipBack } from '@phosphor-icons/react/dist/ssr/SkipBack';
import { SkipForward } from '@phosphor-icons/react/dist/ssr/SkipForward';
import { SpeakerHigh } from '@phosphor-icons/react/dist/ssr/SpeakerHigh';
import { SpeakerLow } from '@phosphor-icons/react/dist/ssr/SpeakerLow';
import { SpeakerNone } from '@phosphor-icons/react/dist/ssr/SpeakerNone';
import { SpeakerX } from '@phosphor-icons/react/dist/ssr/SpeakerX';
import { Star } from '@phosphor-icons/react/dist/ssr/Star';
import { StarHalf } from '@phosphor-icons/react/dist/ssr/StarHalf';
import { Stop } from '@phosphor-icons/react/dist/ssr/Stop';
import { Trash } from '@phosphor-icons/react/dist/ssr/Trash';
import { UploadSimple } from '@phosphor-icons/react/dist/ssr/UploadSimple';
import { User } from '@phosphor-icons/react/dist/ssr/User';
import { UserCircle } from '@phosphor-icons/react/dist/ssr/UserCircle';
import { Warning } from '@phosphor-icons/react/dist/ssr/Warning';
import { WarningCircle } from '@phosphor-icons/react/dist/ssr/WarningCircle';
import { X } from '@phosphor-icons/react/dist/ssr/X';
import type { ComponentNode } from '@ligaxai/genui';

import { imageAllowed } from './security';
import { useResolvers, useSurface } from './renderer/context';
import { NodeView, type NodeRenderer } from './renderer/node';
import { cn } from './ui/utils';

type IconComponent = React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;

/** The basic catalogue's icon names (Material-style), drawn with Phosphor like the rest of our icons. */
export const BASIC_ICONS: Readonly<Record<string, IconComponent>> = {
  accountCircle: UserCircle,
  add: Plus,
  arrowBack: ArrowLeft,
  arrowForward: ArrowRight,
  attachFile: Paperclip,
  calendarToday: Calendar,
  call: Phone,
  camera: Camera,
  check: Check,
  close: X,
  delete: Trash,
  download: DownloadSimple,
  edit: PencilSimple,
  event: CalendarDots,
  error: WarningCircle,
  fastForward: FastForward,
  favorite: Heart,
  favoriteOff: HeartBreak,
  folder: Folder,
  help: Question,
  home: House,
  info: Info,
  locationOn: MapPin,
  lock: Lock,
  lockOpen: LockOpen,
  mail: Envelope,
  menu: List,
  moreVert: DotsThreeVertical,
  moreHoriz: DotsThree,
  notificationsOff: BellSlash,
  notifications: Bell,
  pause: Pause,
  payment: CreditCard,
  person: User,
  phone: Phone,
  photo: ImageIcon,
  play: Play,
  print: Printer,
  refresh: ArrowClockwise,
  rewind: Rewind,
  search: MagnifyingGlass,
  send: PaperPlaneTilt,
  settings: Gear,
  share: ShareNetwork,
  shoppingCart: ShoppingCart,
  skipNext: SkipForward,
  skipPrevious: SkipBack,
  star: Star,
  starHalf: StarHalf,
  starOff: Star,
  stop: Stop,
  upload: UploadSimple,
  visibility: Eye,
  visibilityOff: EyeSlash,
  volumeDown: SpeakerLow,
  volumeMute: SpeakerNone,
  volumeOff: SpeakerX,
  volumeUp: SpeakerHigh,
  warning: Warning,
};

type P<T> = { node: ComponentNode & { props: T } };

const IMAGE_SIZE: Record<string, string> = {
  icon: 'size-6',
  avatar: 'size-10 rounded-full',
  smallFeature: 'max-h-24',
  mediumFeature: 'max-h-48',
  largeFeature: 'max-h-80',
  header: 'max-h-64 w-full',
};

const FIT: Record<string, string> = {
  contain: 'object-contain',
  cover: 'object-cover',
  fill: 'object-fill',
  none: 'object-none',
  scaleDown: 'object-scale-down',
};

function Withheld({ label, kind }: { label: string; kind: string }) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-dashed border-border px-3 py-2 text-caption text-muted-foreground">
      <ImageIcon className="size-4 shrink-0" aria-hidden />
      <span>
        {label || `A ${kind}`}
        <span className="sr-only"> ({kind} not loaded: this app does not allow its site)</span>
      </span>
    </div>
  );
}

function ImageNode({ node }: P<{ url: string; alt?: string; fit?: string; variant?: string }>) {
  const { host } = useSurface();
  const { value, text } = useResolvers();
  const url = String(value(node.props.url) ?? '');
  const alt = text(node.props.alt ?? '');
  if (!imageAllowed(url, host.allowedImageHosts)) return <Withheld label={alt} kind="image" />;
  return (
    <img
      src={url}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      className={cn(
        'max-w-full rounded-lg',
        IMAGE_SIZE[node.props.variant ?? ''] ?? 'max-h-80',
        FIT[node.props.fit ?? ''] ?? 'object-contain',
      )}
    />
  );
}

function IconNode({ node }: P<{ name: string }>) {
  const Icon = BASIC_ICONS[node.props.name];
  if (!Icon) return null;
  return <Icon className="size-5 text-muted-foreground" aria-hidden />;
}

function MediaNode({
  node,
}: P<{ kind: 'video' | 'audio'; url: string; poster?: string; alt?: string }>) {
  const { host } = useSurface();
  const { value, text } = useResolvers();
  const url = String(value(node.props.url) ?? '');
  const alt = text(node.props.alt ?? '');
  if (!imageAllowed(url, host.allowedImageHosts))
    return <Withheld label={alt} kind={node.props.kind} />;
  if (node.props.kind === 'audio')
    return (
      <audio src={url} controls preload="none" aria-label={alt || 'Audio'} className="w-full" />
    );
  const poster = node.props.poster ? String(value(node.props.poster) ?? '') : '';
  return (
    <video
      src={url}
      controls
      preload="none"
      playsInline
      aria-label={alt || 'Video'}
      poster={poster && imageAllowed(poster, host.allowedImageHosts) ? poster : undefined}
      className="max-h-96 w-full rounded-lg bg-muted"
    />
  );
}

/**
 * A2UI's Modal: a trigger and its content. The content opens in a dialog over the view from a
 * button beside the trigger (the trigger itself may be an interactive component, and a button inside
 * a button is not allowed). Open/closed is view state, so it survives a reload like everything else.
 */
function ModalNode({ node }: P<{ c: string[] }>) {
  const { runtime, dispatch } = useSurface();
  const [trigger, content] = node.children;
  const key = `modal:${node.id}`;
  const open = runtime.ui[key] === true;
  const close = React.useCallback(
    () => dispatch({ type: 'ui', key, value: false }),
    [dispatch, key],
  );
  React.useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {trigger ? <NodeView id={trigger} /> : null}
      {content ? (
        <button
          type="button"
          className="rounded-md border border-border px-2.5 py-1 text-caption text-foreground hover:bg-muted"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => dispatch({ type: 'ui', key, value: true })}
        >
          Show
        </button>
      ) : null}
      {open && content ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={(event) => event.target === event.currentTarget && close()}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="relative max-h-[85vh] w-full max-w-lg overflow-auto rounded-xl border border-border bg-card p-4 shadow-lg"
          >
            <button
              type="button"
              aria-label="Close"
              onClick={close}
              className="absolute right-2 top-2 rounded p-1 text-muted-foreground hover:bg-muted"
            >
              <X className="size-4" aria-hidden />
            </button>
            <NodeView id={content} />
          </div>
        </div>
      ) : null}
    </div>
  );
}

export const BASIC_RENDERERS: Readonly<Record<string, NodeRenderer>> = {
  image: ImageNode as NodeRenderer,
  icon: IconNode as NodeRenderer,
  media: MediaNode as NodeRenderer,
  modal: ModalNode as NodeRenderer,
};
