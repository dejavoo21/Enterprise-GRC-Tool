import React from 'react';
import { theme } from '../theme';

interface CardProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'onClick'> {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  noPadding?: boolean;
  hover?: boolean;
  onClick?: () => void;
  onKeyDown?: React.KeyboardEventHandler<HTMLDivElement>;
  tabIndex?: number;
  role?: React.AriaRole;
}

export function Card({ children, className, style, noPadding = false, hover = false, onClick, onKeyDown, tabIndex, role, ...rest }: CardProps) {
  const [isHovered, setIsHovered] = React.useState(false);

  return (
    <div
      {...rest}
      className={className}
      onClick={onClick}
      onKeyDown={onKeyDown}
      tabIndex={tabIndex}
      role={role}
      onMouseEnter={() => hover && setIsHovered(true)}
      onMouseLeave={() => hover && setIsHovered(false)}
      style={{
        backgroundColor: theme.colors.surface,
        borderRadius: theme.borderRadius.xl,
        padding: noPadding ? 0 : theme.spacing[6],
        boxShadow: isHovered ? theme.shadows.cardHover : theme.shadows.card,
        border: `1px solid ${theme.colors.border}`,
        transition: 'box-shadow 0.2s ease, transform 0.2s ease',
        transform: isHovered ? 'translateY(-2px)' : 'none',
        ...style,
      }}
    >
      {children}
    </div>
  );
}
