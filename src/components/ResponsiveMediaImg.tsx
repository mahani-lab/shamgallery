import React from 'react';
import type { MediaFrameSpec, ResponsiveMediaFrame } from '../types/store';
import {
  buildResponsiveMediaCssVars,
  resolveMediaFrameForViewport,
  resolveMediaImageForViewport,
} from '../utils/storeLogic';
import { useDeviceViewport } from '../contexts/DeviceViewportContext';

interface ResponsiveMediaImgProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  frame?: ResponsiveMediaFrame;
  defaults?: {
    desktop?: MediaFrameSpec;
    tablet?: MediaFrameSpec;
    mobile?: MediaFrameSpec;
  };
}

export const ResponsiveMediaImg: React.FC<ResponsiveMediaImgProps> = ({
  frame,
  defaults,
  src,
  className = '',
  style,
  referrerPolicy = 'no-referrer',
  ...rest
}) => {
  const activeViewport = useDeviceViewport();
  const vars = buildResponsiveMediaCssVars(frame, defaults);
  const effectiveSrc = resolveMediaImageForViewport(src, frame, activeViewport) || src;
  const activeSpec = resolveMediaFrameForViewport(frame, activeViewport, defaults?.[activeViewport]);
  const hasExplicitManualSize =
    (typeof frame?.[activeViewport]?.widthPx === 'number' && frame[activeViewport]!.widthPx! > 0) ||
    (typeof frame?.[activeViewport]?.heightPx === 'number' && frame[activeViewport]!.heightPx! > 0);

  return (
    <img
      {...rest}
      src={effectiveSrc}
      referrerPolicy={referrerPolicy}
      data-manual-sized={hasExplicitManualSize ? 'true' : undefined}
      style={{
        ...(vars as React.CSSProperties),
        ...(hasExplicitManualSize && activeSpec.widthPx ? { width: `${activeSpec.widthPx}px`, maxWidth: '100%' } : {}),
        ...(hasExplicitManualSize && activeSpec.heightPx ? { height: `${activeSpec.heightPx}px` } : {}),
        ...(hasExplicitManualSize && activeSpec.objectFit ? { objectFit: activeSpec.objectFit } : {}),
        ...style,
      }}
      className={`sham-responsive-media block ${className}`}
    />
  );
};

