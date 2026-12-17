'use client';

import * as React from 'react';
import { Menu as MenuPrimitive } from '@base-ui/react/menu';

import { cn } from './utils';
import { splitAsChild } from './_internal/as-child';
import { splitPositionerProps, type PositionerProps } from './_internal/positioner';
import {
  CheckIcon,
  ChevronRightIcon,
  CircleIcon,
  MenuCheckIndicator,
  menuCheckableItemClass,
  menuItemClass,
  menuLabelClass,
  menuPopupClass,
  menuSeparatorClass,
  menuShortcutClass,
  menuSubTriggerClass,
  selectToClick,
} from './_internal/menu-parts';

function DropdownMenu({ ...props }: React.ComponentProps<typeof MenuPrimitive.Root>) {
  return <MenuPrimitive.Root {...props} />;
}

function DropdownMenuPortal({ ...props }: React.ComponentProps<typeof MenuPrimitive.Portal>) {
  return <MenuPrimitive.Portal data-slot="dropdown-menu-portal" {...props} />;
}

function DropdownMenuTrigger({
  asChild,
  children,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.Trigger> & { asChild?: boolean }) {
  const split = splitAsChild(asChild, children);
  return (
    <MenuPrimitive.Trigger
      data-slot="dropdown-menu-trigger"
      render={split.render}
      nativeButton={split.nativeButton}
      {...props}
    >
      {split.children}
    </MenuPrimitive.Trigger>
  );
}

function DropdownMenuContent({
  className,
  sideOffset = 4,
  onCloseAutoFocus,
  finalFocus,
  ...allProps
}: React.ComponentProps<typeof MenuPrimitive.Popup> &
  PositionerProps & {
    /** Radix idiom: `event => event.preventDefault()` meant "don't move focus back on close". */
    onCloseAutoFocus?: (event: Event) => void;
  }) {
  const { positioner, rest } = splitPositionerProps({
    ...allProps,
    sideOffset,
  });
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner
        data-slot="dropdown-menu-positioner"
        data-lgx-ui=""
        className="z-100 outline-none"
        {...positioner}
      >
        <MenuPrimitive.Popup
          data-slot="dropdown-menu-content"
          finalFocus={onCloseAutoFocus ? false : finalFocus}
          className={cn(menuPopupClass, className)}
          {...rest}
        />
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

function DropdownMenuGroup({ ...props }: React.ComponentProps<typeof MenuPrimitive.Group>) {
  return <MenuPrimitive.Group data-slot="dropdown-menu-group" {...props} />;
}

function DropdownMenuItem({
  className,
  inset,
  variant = 'default',
  onSelect,
  onClick,
  asChild,
  children,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.Item> & {
  inset?: boolean;
  variant?: 'default' | 'destructive';
  onSelect?: (event: Event) => void;
  asChild?: boolean;
}) {
  const split = splitAsChild(asChild, children);
  return (
    <MenuPrimitive.Item
      data-slot="dropdown-menu-item"
      data-inset={inset ? '' : undefined}
      data-variant={variant}
      render={split.render}
      nativeButton={asChild ? split.nativeButton : undefined}
      onClick={selectToClick(onSelect, onClick)}
      className={cn(menuItemClass, className)}
      {...props}
    >
      {split.children}
    </MenuPrimitive.Item>
  );
}

function DropdownMenuCheckboxItem({
  className,
  children,
  checked,
  closeOnClick = true,
  onSelect,
  onClick,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.CheckboxItem> & {
  onSelect?: (event: Event) => void;
}) {
  return (
    <MenuPrimitive.CheckboxItem
      data-slot="dropdown-menu-checkbox-item"
      className={cn(menuCheckableItemClass, className)}
      checked={checked}
      closeOnClick={closeOnClick}
      onClick={selectToClick(onSelect, onClick)}
      {...props}
    >
      <MenuCheckIndicator>
        <MenuPrimitive.CheckboxItemIndicator>
          <CheckIcon className="size-4" />
        </MenuPrimitive.CheckboxItemIndicator>
      </MenuCheckIndicator>
      {children}
    </MenuPrimitive.CheckboxItem>
  );
}

function DropdownMenuRadioGroup({
  ...props
}: React.ComponentProps<typeof MenuPrimitive.RadioGroup>) {
  return <MenuPrimitive.RadioGroup data-slot="dropdown-menu-radio-group" {...props} />;
}

function DropdownMenuRadioItem({
  className,
  children,
  closeOnClick = true,
  onSelect,
  onClick,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.RadioItem> & {
  onSelect?: (event: Event) => void;
}) {
  return (
    <MenuPrimitive.RadioItem
      data-slot="dropdown-menu-radio-item"
      className={cn(menuCheckableItemClass, className)}
      closeOnClick={closeOnClick}
      onClick={selectToClick(onSelect, onClick)}
      {...props}
    >
      <MenuCheckIndicator>
        <MenuPrimitive.RadioItemIndicator>
          <CircleIcon weight="fill" className="size-2" />
        </MenuPrimitive.RadioItemIndicator>
      </MenuCheckIndicator>
      {children}
    </MenuPrimitive.RadioItem>
  );
}

/** A plain heading row. Base UI's GroupLabel must sit inside a Group; callers use labels loose. */
function DropdownMenuLabel({
  className,
  inset,
  ...props
}: React.ComponentProps<'div'> & { inset?: boolean }) {
  return (
    <div
      role="presentation"
      data-slot="dropdown-menu-label"
      data-inset={inset ? '' : undefined}
      className={cn(menuLabelClass, className)}
      {...props}
    />
  );
}

function DropdownMenuSeparator({
  className,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.Separator>) {
  return (
    <MenuPrimitive.Separator
      data-slot="dropdown-menu-separator"
      className={cn(menuSeparatorClass, className)}
      {...props}
    />
  );
}

function DropdownMenuShortcut({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot="dropdown-menu-shortcut"
      className={cn(menuShortcutClass, className)}
      {...props}
    />
  );
}

function DropdownMenuSub({ ...props }: React.ComponentProps<typeof MenuPrimitive.SubmenuRoot>) {
  return <MenuPrimitive.SubmenuRoot {...props} />;
}

function DropdownMenuSubTrigger({
  className,
  inset,
  children,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.SubmenuTrigger> & {
  inset?: boolean;
}) {
  return (
    <MenuPrimitive.SubmenuTrigger
      data-slot="dropdown-menu-sub-trigger"
      data-inset={inset ? '' : undefined}
      className={cn(menuSubTriggerClass, className)}
      {...props}
    >
      {children}
      <ChevronRightIcon className="ml-auto size-4" />
    </MenuPrimitive.SubmenuTrigger>
  );
}

function DropdownMenuSubContent({
  className,
  sideOffset = 0,
  alignOffset = -4,
  ...allProps
}: React.ComponentProps<typeof MenuPrimitive.Popup> & PositionerProps) {
  const { positioner, rest } = splitPositionerProps({
    ...allProps,
    sideOffset,
    alignOffset,
  });
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner data-lgx-ui="" className="z-100 outline-none" {...positioner}>
        <MenuPrimitive.Popup
          data-slot="dropdown-menu-sub-content"
          className={cn(menuPopupClass, 'shadow-lg', className)}
          {...rest}
        />
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

export {
  DropdownMenu,
  DropdownMenuPortal,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
};
