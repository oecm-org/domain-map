import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { routeHash, useRoute, type Route } from '../app/router.ts';
import { rendererChanges, type RendererState } from './state.ts';
import './view-menu.css';

interface Choice {
  id: string;
  label: string;
}

/** What the menu offers on the part of the drawing it opened on, such as a domain, as links. */
export interface MenuActions {
  /** The part, such as the name of a domain. */
  title: string;
  items: readonly { label: string; href: string }[];
}

/** A choice of the renderer's own, below the views: its options with their addresses. */
export interface RendererChoice {
  label: string;
  current: string;
  /** The first is the default. */
  options: readonly (Choice & { href: string })[];
}

/**
 * A choice a renderer offers in the view menu, such as how the map arranges each domain. It is
 * kept in the renderer's parameter `param`; the first option is the default and stays out of the
 * address.
 */
export interface OfferedChoice {
  param: string;
  label: string;
  options: readonly Choice[];
}

/** The renderer's own choice as the view menu offers it, with the address of each option. */
export function rendererChoice(
  rendererId: string,
  offered: OfferedChoice | undefined,
  state: RendererState,
  route: Route,
): RendererChoice | undefined {
  if (!offered) return undefined;
  return {
    label: offered.label,
    current: state[offered.param] ?? offered.options[0]?.id ?? '',
    options: offered.options.map((option, index) => ({
      ...option,
      href: routeHash(route, {
        [`${rendererId}.${offered.param}`]: index === 0 ? undefined : option.id,
      }),
    })),
  };
}

/** Where the right click landed, or where the keyboard opened the menu. */
interface Opened {
  x: number;
  y: number;
  /** What had the focus, which gets it back when the menu closes with Escape. */
  from: Element | null;
  /** What the menu offers on the part of the drawing it opened on. */
  actions?: MenuActions;
}

/**
 * Lets the reader draw the view with another renderer from a menu that opens with a right click
 * on the drawing, or with the context menu key. The views are kept for trying them on real data
 * (ADR 0004), so the page shows no switch of its own; a view other than the default says so in
 * one quiet line. The first renderer is the default and is never written into the address; the
 * parameters of other renderers are dropped. Opened on a part of the drawing that has actions of
 * its own, such as a domain, the menu offers them first.
 */
export function ViewMenu({
  renderers,
  current,
  param,
  label,
  choice,
  actionsAt,
  children,
}: {
  renderers: readonly Choice[];
  /** The renderer that draws the view. */
  current: string;
  param: string;
  label: string;
  /** A choice of the renderer's own, offered below the views. */
  choice?: RendererChoice;
  /** What the menu offers on the part of the drawing it opens on, if anything. */
  actionsAt?(target: Element): MenuActions | undefined;
  children: ReactNode;
}) {
  const route = useRoute();
  const [opened, setOpened] = useState<Opened>();
  const fallback = renderers[0]?.id;
  const switchable = renderers.length > 1 || choice !== undefined;
  const chosen = choice?.options.find((option) => option.id === choice.current);
  const usual = choice?.options[0];

  const onContextMenu = (event: MouseEvent) => {
    if (ownMenu(event)) return;
    const actions = event.target instanceof Element ? actionsAt?.(event.target) : undefined;
    if (!switchable && !actions) return;
    event.preventDefault();
    // The context menu key reports no pointer position; the menu then opens at the focus.
    const keyboard = event.clientX === 0 && event.clientY === 0;
    const anchor = keyboard ? (event.target as Element).getBoundingClientRect() : undefined;
    setOpened({
      x: anchor ? anchor.left + 8 : event.clientX,
      y: anchor ? anchor.top + 8 : event.clientY,
      from: document.activeElement,
      ...(actions ? { actions } : {}),
    });
  };

  const shown = renderers.find((item) => item.id === current);
  const hrefOf = (id: string | undefined) =>
    routeHash(route, {
      ...rendererChanges(route.params, id ?? '', {}, { others: true }),
      [param]: id === fallback ? undefined : id,
    });
  return (
    <div className="vm-area" data-view-menu={param} onContextMenu={onContextMenu}>
      {switchable && current !== fallback && shown && (
        <p className="vm-note">
          Trial view: {shown.label}.{' '}
          {/* A drawing made of links, such as the list, leaves the right click to the browser. */}
          <a href={hrefOf(fallback)}>Back to {renderers[0]?.label}</a>; right-click the drawing for
          the other views.
        </p>
      )}
      {chosen && usual && chosen !== usual && (
        <p className="vm-note">
          {choice?.label}: {chosen.label} (trial). <a href={usual.href}>Back to {usual.label}</a>.
        </p>
      )}
      {children}
      {opened &&
        createPortal(
          <Menu
            label={label}
            at={opened}
            items={renderers.map((item) => ({ ...item, href: hrefOf(item.id) }))}
            current={current}
            fallback={fallback}
            {...(choice ? { choice } : {})}
            {...(opened.actions ? { actions: opened.actions } : {})}
            onClose={(restore) => {
              setOpened(undefined);
              if (restore && opened.from instanceof HTMLElement) opened.from.focus();
            }}
          />,
          document.body,
        )}
    </div>
  );
}

/**
 * Leaves the browser's own menu where it is useful: with Shift held, on a link, in a field,
 * and on selected text.
 */
function ownMenu(event: MouseEvent): boolean {
  if (event.shiftKey) return true;
  const target = event.target instanceof Element ? event.target : undefined;
  if (target?.closest('a[href], input, textarea, select, [contenteditable]')) return true;
  return (window.getSelection()?.toString() ?? '') !== '';
}

function Menu({
  label,
  at,
  items,
  current,
  fallback,
  choice,
  actions,
  onClose,
}: {
  label: string;
  at: Opened;
  items: readonly (Choice & { href: string })[];
  current: string;
  fallback: string | undefined;
  choice?: RendererChoice;
  actions?: MenuActions;
  /** `restore` gives the focus back to where it was before the menu opened. */
  onClose: (restore: boolean) => void;
}) {
  const menu = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState({ left: at.x, top: at.y });
  const close = useRef(onClose);
  close.current = onClose;

  // Keep the whole menu on the screen and put the focus on the first action, or else on the view
  // that is shown.
  useLayoutEffect(() => {
    const element = menu.current;
    if (!element) return;
    const box = element.getBoundingClientRect();
    setPlace({
      left: Math.max(4, Math.min(at.x, window.innerWidth - box.width - 4)),
      top: Math.max(4, Math.min(at.y, window.innerHeight - box.height - 4)),
    });
    element
      .querySelector<HTMLElement>(actions ? '[role="menuitem"]' : '[aria-checked="true"]')
      ?.focus();
    // The actions come with the place the menu opened at.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);

  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (!(event.target instanceof Node && menu.current?.contains(event.target)))
        close.current(false);
    };
    const away = () => close.current(false);
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('resize', away);
    window.addEventListener('scroll', away, true);
    window.addEventListener('blur', away);
    window.addEventListener('hashchange', away);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('resize', away);
      window.removeEventListener('scroll', away, true);
      window.removeEventListener('blur', away);
      window.removeEventListener('hashchange', away);
    };
  }, []);

  const onKeyDown = (event: KeyboardEvent) => {
    const entries = [
      ...(menu.current?.querySelectorAll<HTMLElement>(
        '[role="menuitem"], [role="menuitemradio"]',
      ) ?? []),
    ];
    const index = entries.indexOf(document.activeElement as HTMLElement);
    const focus = (next: number) => entries[(next + entries.length) % entries.length]?.focus();
    switch (event.key) {
      case 'ArrowDown':
        focus(index + 1);
        break;
      case 'ArrowUp':
        focus(index - 1);
        break;
      case 'Home':
        focus(0);
        break;
      case 'End':
        focus(entries.length - 1);
        break;
      case 'Escape':
        close.current(true);
        break;
      case 'Tab':
        close.current(true);
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  return (
    <div
      ref={menu}
      className="vm-menu"
      role="menu"
      aria-label={label}
      style={{ left: place.left, top: place.top }}
      onKeyDown={onKeyDown}
    >
      {actions && (
        <div role="group" aria-label={actions.title} className="vm-actions">
          <div className="vm-title" aria-hidden="true">
            {actions.title}
          </div>
          {actions.items.map((item) => (
            <a
              key={item.label}
              role="menuitem"
              tabIndex={-1}
              className="vm-item"
              href={item.href}
              onClick={() => close.current(false)}
            >
              {item.label}
            </a>
          ))}
        </div>
      )}
      <div className={actions ? 'vm-title vm-after' : 'vm-title'} aria-hidden="true">
        {label}
      </div>
      {items.map((item) => (
        <a
          key={item.id}
          role="menuitemradio"
          aria-checked={item.id === current}
          tabIndex={-1}
          className="vm-item"
          href={item.href}
          onClick={() => close.current(false)}
        >
          {item.label}
          {item.id === fallback && <span className="vm-default"> (default)</span>}
        </a>
      ))}
      {choice && (
        <div role="group" aria-label={choice.label} className="vm-group">
          <div className="vm-title" aria-hidden="true">
            {choice.label}
          </div>
          {choice.options.map((option, index) => (
            <a
              key={option.id}
              role="menuitemradio"
              aria-checked={option.id === choice.current}
              tabIndex={-1}
              className="vm-item"
              href={option.href}
              onClick={() => close.current(false)}
            >
              {option.label}
              {index === 0 && <span className="vm-default"> (default)</span>}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
