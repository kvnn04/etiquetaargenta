'use client';

import type { ReactNode } from 'react';
import type { Plan } from '@/lib/permissions';
import AppHeader from '@/components/layout/app-header';

/**
 * La top bar del editor es el header compartido de la app.
 * Se mantiene este wrapper para no acoplar la shell al layout.
 */
export default function TopBar({
  plan,
  baseName,
  logoThumbUrl,
  graceDaysLeft,
  priceText,
  demoUsed,
  onUnlockRequest,
  contextSlot,
  wide,
}: {
  plan: Plan;
  baseName: string;
  logoThumbUrl?: string | null;
  graceDaysLeft: number | null;
  priceText: string | null;
  demoUsed: boolean;
  onUnlockRequest: () => void;
  contextSlot?: ReactNode;
  wide?: boolean;
}) {
  return (
    <AppHeader
      plan={plan}
      baseName={baseName}
      logoThumbUrl={logoThumbUrl}
      graceDaysLeft={graceDaysLeft}
      priceText={priceText}
      demoUsed={demoUsed}
      onUnlockRequest={onUnlockRequest}
      contextSlot={contextSlot}
      wide={wide}
    />
  );
}
