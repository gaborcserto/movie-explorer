import { useState } from 'react';
import type { ComponentPropsWithoutRef } from 'react';

import './tooltipButton.scss';

type TooltipButtonProps = ComponentPropsWithoutRef<'button'> & {
  tooltip: string;
  // Keeps the tooltip inside its container: start/end extend away from an edge.
  tooltipAlign?: 'start' | 'center' | 'end';
};

// A native button whose tooltip is CSS-rendered from data-tooltip, so the text
// follows state changes. The accessible name stays on the element itself.
export default function TooltipButton({
  tooltip,
  tooltipAlign = 'center',
  className,
  onKeyDown,
  onPointerLeave,
  onBlur,
  ...props
}: TooltipButtonProps) {
  const [dismissed, setDismissed] = useState(false);

  return (
    <button
      type="button"
      {...props}
      className={className ? `tooltip-button ${className}` : 'tooltip-button'}
      data-tooltip={tooltip}
      data-tooltip-align={tooltipAlign}
      data-dismissed={dismissed || undefined}
      onKeyDown={(event) => {
        onKeyDown?.(event);

        if (
          event.key === 'Escape' &&
          event.currentTarget.matches(':hover, :focus-visible')
        ) {
          event.stopPropagation();
          setDismissed(true);
        }
      }}
      onPointerLeave={(event) => {
        onPointerLeave?.(event);
        setDismissed(false);
      }}
      onBlur={(event) => {
        onBlur?.(event);
        setDismissed(false);
      }}
    />
  );
}
