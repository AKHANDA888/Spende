import { useEffect, useRef, useState, type ReactNode } from 'react';

const SLIDE_DURATION_MS = 200;
const COLLAPSE_DURATION_MS = 250;
const EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

interface CollapsibleDeleteItemProps {
  onDelete: () => Promise<void> | void;
  className?: string;
  children: (controls: { isDeleting: boolean; triggerDelete: () => void }) => ReactNode;
}

/**
 * Animates row removal in two coordinated GPU/layout stages:
 * 1) Slide left (-16px) & fade opacity to 0 over 200ms
 * 2) Smoothly collapse height, margin, padding, and divider border over 250ms
 * before invoking onDelete() to remove the node from state/DOM.
 */
export function CollapsibleDeleteItem({
  onDelete,
  className = '',
  children,
}: CollapsibleDeleteItemProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const timersRef = useRef<number[]>([]);
  const deletingRef = useRef(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    return () => {
      for (const id of timersRef.current) {
        window.clearTimeout(id);
      }
      timersRef.current = [];
    };
  }, []);

  const triggerDelete = () => {
    if (deletingRef.current) return;
    deletingRef.current = true;
    setIsDeleting(true);

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const wrapper = wrapperRef.current;
    const inner = innerRef.current;

    if (prefersReduced || !wrapper || !inner) {
      void onDelete();
      return;
    }

    // Lock current layout height before starting collapse
    const rect = wrapper.getBoundingClientRect();
    wrapper.style.height = `${rect.height}px`;
    wrapper.style.overflow = 'hidden';
    wrapper.style.boxSizing = 'border-box';
    // Force layout flush so the starting height is committed
    void wrapper.offsetHeight;

    // Phase 1: Slide left (-16px) + fade out (200ms)
    inner.style.transition = `transform ${SLIDE_DURATION_MS}ms ${EASING}, opacity ${SLIDE_DURATION_MS}ms ${EASING}`;
    inner.style.transform = 'translateX(-16px)';
    inner.style.opacity = '0';

    // Phase 2: Collapse height, margin, padding, and border (250ms)
    const collapseTimer = window.setTimeout(() => {
      if (!wrapperRef.current) return;
      const el = wrapperRef.current;
      el.style.transition = [
        `height ${COLLAPSE_DURATION_MS}ms ${EASING}`,
        `margin-top ${COLLAPSE_DURATION_MS}ms ${EASING}`,
        `margin-bottom ${COLLAPSE_DURATION_MS}ms ${EASING}`,
        `padding-top ${COLLAPSE_DURATION_MS}ms ${EASING}`,
        `padding-bottom ${COLLAPSE_DURATION_MS}ms ${EASING}`,
        `border-top-width ${COLLAPSE_DURATION_MS}ms ${EASING}`,
        `border-bottom-width ${COLLAPSE_DURATION_MS}ms ${EASING}`,
      ].join(', ');
      el.style.height = '0px';
      el.style.marginTop = '0px';
      el.style.marginBottom = '0px';
      el.style.paddingTop = '0px';
      el.style.paddingBottom = '0px';
      el.style.borderTopWidth = '0px';
      el.style.borderBottomWidth = '0px';
    }, SLIDE_DURATION_MS);

    // Remove node cleanly from DOM once collapse completes
    const removeTimer = window.setTimeout(() => {
      void onDelete();
    }, SLIDE_DURATION_MS + COLLAPSE_DURATION_MS);

    timersRef.current.push(collapseTimer, removeTimer);
  };

  return (
    <div ref={wrapperRef} data-deleting={isDeleting ? 'true' : 'false'} className={className}>
      <div ref={innerRef} className="will-change-[transform,opacity]">
        {children({ isDeleting, triggerDelete })}
      </div>
    </div>
  );
}
