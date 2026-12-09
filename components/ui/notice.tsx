import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import { cn } from '@/lib/cn';

type NoticeTone = 'info' | 'success' | 'warning' | 'danger';

const TONE_STYLES: Record<
  NoticeTone,
  { container: string; icon: string; Icon: typeof Info }
> = {
  info: {
    container: 'border-info/35 bg-info/10 text-info',
    icon: 'text-info',
    Icon: Info,
  },
  success: {
    container: 'border-success/35 bg-success/10 text-success',
    icon: 'text-success',
    Icon: CheckCircle2,
  },
  warning: {
    container: 'border-warning/40 bg-warning/10 text-warning',
    icon: 'text-warning',
    Icon: AlertTriangle,
  },
  danger: {
    container: 'border-danger/40 bg-danger/10 text-danger',
    icon: 'text-danger',
    Icon: ShieldAlert,
  },
};

/**
 * Aviso destacado para mensajes de estado, errores y confirmaciones.
 * Texto de 14 px, ícono y color semántico para que no pase desapercibido.
 */
export default function Notice({
  tone = 'info',
  title,
  children,
  action,
  className,
}: {
  tone?: NoticeTone;
  title?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const { container, icon, Icon } = TONE_STYLES[tone];

  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-3 rounded-xl border px-4 py-3.5 text-base leading-relaxed shadow-sm shadow-black/30',
        container,
        className,
      )}
    >
      <Icon className={cn('mt-0.5 size-5 shrink-0', icon)} aria-hidden />
      <div className="min-w-0 flex-1">
        {title && <p className="text-lg font-semibold">{title}</p>}
        <div className={cn(title && 'mt-0.5')}>{children}</div>
        {action && <div className="mt-2.5">{action}</div>}
      </div>
    </div>
  );
}
