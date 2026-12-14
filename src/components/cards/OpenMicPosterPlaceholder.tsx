import { Mic } from 'lucide-react';

export function OpenMicPosterPlaceholder({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`flex h-full min-h-[150px] w-full flex-col items-center justify-start bg-gradient-to-br from-blue-950 via-blue-800 to-sky-600 text-center text-white ${compact ? 'px-1.5 pt-9' : 'px-4 pt-12 sm:pt-16'}`}>
      <span className={`flex shrink-0 items-center justify-center rounded-full border border-blue-100/70 bg-white/10 text-blue-100 ring-2 ring-white/10 ${compact ? 'h-9 w-9' : 'h-14 w-14 sm:h-16 sm:w-16'}`}>
        <Mic className={compact ? 'h-5 w-5' : 'h-7 w-7 sm:h-8 sm:w-8'} />
      </span>
      <span className={`font-black uppercase leading-tight tracking-[0.08em] ${compact ? 'mt-2 text-[8px]' : 'mt-3 text-sm sm:text-base'}`}>Open Mic Rutin</span>
      <span className={`mt-1 font-extrabold uppercase leading-tight ${compact ? 'text-[7px]' : 'text-xs sm:text-sm'}`}>Standupindo Cilegon</span>
    </div>
  );
}
