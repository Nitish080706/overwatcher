import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export interface DropdownOption {
  value: string;
  label: string;
}

interface DropdownProps {
  value: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  direction?: 'up' | 'down';
  align?: 'left' | 'right';
  mono?: boolean;
  triggerStyle?: React.CSSProperties;
  menuMinWidth?: number;
  ariaLabel?: string;
}

export const Dropdown: React.FC<DropdownProps> = ({
  value,
  options,
  onChange,
  direction = 'down',
  align = 'left',
  mono = false,
  triggerStyle,
  menuMinWidth = 220,
  ariaLabel,
}) => {
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const [menuPos, setMenuPos] = useState<{
    top?: number;
    bottom?: number;
    left?: number;
    right?: number;
    minWidth: number;
  } | null>(null);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const updatePosition = () => {
    if (!rootRef.current) return;
    const rect = rootRef.current.getBoundingClientRect();
    const minW = Math.max(rect.width, menuMinWidth);

    setMenuPos({
      ...(direction === 'up'
        ? { bottom: window.innerHeight - rect.top + 8 }
        : { top: rect.bottom + 8 }),
      ...(align === 'right'
        ? { right: Math.max(8, window.innerWidth - rect.right) }
        : { left: Math.max(8, rect.left) }),
      minWidth: minW,
    });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, direction, align, menuMinWidth]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        rootRef.current &&
        !rootRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleResizeOrScroll = () => updatePosition();

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleResizeOrScroll);
    window.addEventListener('scroll', handleResizeOrScroll, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleResizeOrScroll);
      window.removeEventListener('scroll', handleResizeOrScroll, true);
    };
  }, [open]);

  const selectedOption = options.find((o) => o.value === value) ?? options[0];

  return (
    <div ref={rootRef} style={{ position: 'relative', flex: 1, minWidth: 0 }}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={mono ? 'mono' : undefined}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 6,
          background: 'transparent',
          border: 'none',
          color: 'var(--text-primary)',
          fontSize: 11,
          fontWeight: 500,
          cursor: 'pointer',
          padding: 0,
          textAlign: 'left',
          ...triggerStyle,
        }}
      >
        <span
          style={{
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            minWidth: 0,
          }}
        >
          {selectedOption?.label ?? value}
        </span>
        <ChevronDown
          size={13}
          color="var(--text-muted)"
          style={{
            flexShrink: 0,
            transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />
      </button>

      {open &&
        menuPos &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            style={{
              position: 'fixed',
              top: menuPos.top,
              bottom: menuPos.bottom,
              left: menuPos.left,
              right: menuPos.right,
              minWidth: menuPos.minWidth,
              width: 'max-content',
              maxWidth: 320,
              maxHeight: 260,
              overflowY: 'auto',
              background: 'var(--bg-card)',
              border: '1px solid var(--accent-crimson)',
              borderRadius: 12,
              padding: 6,
              zIndex: 9999,
              boxShadow: 'var(--shadow-dropdown)',
              display: 'flex',
              flexDirection: 'column',
              gap: 3,
            }}
          >
            {options.map((opt) => {
              const isSelected = opt.value === value;
              const isHovered = hovered === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setHovered(opt.value)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={mono ? 'mono' : undefined}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '8px 10px',
                    borderRadius: 8,
                    border: isSelected
                      ? '1px solid var(--border-strong)'
                      : '1px solid transparent',
                    background: isSelected
                      ? 'var(--bg-subcard)'
                      : isHovered
                        ? 'rgba(87, 10, 10, 0.16)'
                        : 'transparent',
                    color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)',
                    fontSize: 11,
                    fontWeight: isSelected ? 600 : 400,
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'background-color 140ms ease, border-color 140ms ease',
                  }}
                >
                  <span style={{ whiteSpace: 'nowrap' }}>{opt.label}</span>
                  {isSelected && <Check size={12} color="var(--accent-allow)" style={{ flexShrink: 0 }} />}
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </div>
  );
};
