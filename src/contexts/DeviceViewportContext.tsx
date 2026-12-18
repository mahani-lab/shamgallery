import React, { createContext, useContext } from 'react';
import type { DeviceViewportKey } from '../types/store';

const DeviceViewportContext = createContext<DeviceViewportKey>('desktop');

export const DeviceViewportProvider: React.FC<{
  viewport: DeviceViewportKey;
  children: React.ReactNode;
}> = ({ viewport, children }) => (
  <DeviceViewportContext.Provider value={viewport}>{children}</DeviceViewportContext.Provider>
);

export function useDeviceViewport(fallback?: DeviceViewportKey): DeviceViewportKey {
  const ctx = useContext(DeviceViewportContext);
  return ctx || fallback || 'desktop';
}
