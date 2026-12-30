type LogoWithLightLeakProps = {
  src: string;
  alt: string;
  className: string;
  imageClassName?: string;
  variant?: 'brand' | 'ticket';
};

export function LogoWithLightLeak({
  src,
  alt,
  className,
  imageClassName = 'block h-full w-auto object-contain',
  variant = 'brand',
}: LogoWithLightLeakProps) {
  return (
    <span className={className}>
      <img src={src} alt={alt} className={imageClassName} />
      <img
        src={src}
        alt=""
        aria-hidden="true"
        draggable={false}
        className={`logo-light-leak-overlay${variant === 'ticket' ? ' logo-light-leak-overlay--ticket' : ''}`}
      />
    </span>
  );
}
