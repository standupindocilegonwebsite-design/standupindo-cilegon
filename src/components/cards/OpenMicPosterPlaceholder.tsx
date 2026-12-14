export function OpenMicPosterPlaceholder({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`h-full min-h-[150px] w-full overflow-hidden bg-[#06152c] ${compact ? 'flex items-center justify-center' : ''}`}>
      <img
        src="/assets/images/open-mic-empty-state.png"
        alt=""
        width={768}
        height={1024}
        className={compact ? 'h-auto max-h-full w-full object-contain' : 'h-full w-full object-cover object-top'}
      />
    </div>
  );
}
