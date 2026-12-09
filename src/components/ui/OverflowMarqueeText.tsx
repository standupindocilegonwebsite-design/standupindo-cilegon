import { useLayoutEffect, useRef, useState } from 'react';

export function OverflowMarqueeText({ text, className = '' }: { text: string; className?: string }) {
  const containerRef = useRef<HTMLSpanElement>(null);
  const lineProbeRef = useRef<HTMLSpanElement>(null);
  const tickerProbeRef = useRef<HTMLSpanElement>(null);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const [lineHeight, setLineHeight] = useState(0);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const lineProbe = lineProbeRef.current;
    const tickerProbe = tickerProbeRef.current;
    if (!container || !lineProbe || !tickerProbe) return;

    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const measure = () => {
      const style = window.getComputedStyle(lineProbe);
      const computedLineHeight = Number.parseFloat(style.lineHeight);
      const fontSize = Number.parseFloat(style.fontSize);
      const measuredLineHeight = Number.isFinite(computedLineHeight) ? computedLineHeight : fontSize * 1.2;
      const overflows = !motionPreference.matches
        && lineProbe.scrollHeight > Math.ceil(measuredLineHeight * 2) + 1
        && tickerProbe.scrollWidth > container.clientWidth;

      container.style.setProperty('--overflow-marquee-distance', `${tickerProbe.scrollWidth + 32}px`);
      container.style.setProperty('--overflow-marquee-duration', `${Math.min(24, Math.max(8, (tickerProbe.scrollWidth + 32) / 35))}s`);
      setLineHeight(measuredLineHeight);
      setIsOverflowing(overflows);
    };

    const observer = new ResizeObserver(measure);
    observer.observe(container);
    observer.observe(lineProbe);
    observer.observe(tickerProbe);
    motionPreference.addEventListener('change', measure);
    measure();

    return () => {
      observer.disconnect();
      motionPreference.removeEventListener('change', measure);
    };
  }, [text]);

  return (
    <span ref={containerRef} className={`overflow-marquee-text ${className}`}>
      {isOverflowing ? (
        <span className="overflow-marquee-text__viewport" style={{ height: `${lineHeight * 2}px` }}>
          <span className="overflow-marquee-text__track">
            <span>{text}</span>
            <span aria-hidden="true">{text}</span>
          </span>
        </span>
      ) : (
        <span className="overflow-marquee-text__static">{text}</span>
      )}
      <span ref={lineProbeRef} className="overflow-marquee-text__line-probe" aria-hidden="true">{text}</span>
      <span ref={tickerProbeRef} className="overflow-marquee-text__ticker-probe" aria-hidden="true">{text}</span>
    </span>
  );
}
