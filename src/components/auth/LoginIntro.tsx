import { useEffect, useRef, useState } from 'react';

const CORD_VIEWBOX_WIDTH = 56;
const CORD_VIEWBOX_HEIGHT = 160;
const PULL_TRIGGER_DISTANCE = 42;
const MAX_PULL_DISTANCE = 48;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function LoginIntro({
  logoUrl,
  siteName,
  areaName,
  heading,
  description,
  tone = 'member',
  transitioning,
  onStart,
  onSkip,
}: {
  logoUrl: string;
  siteName: string;
  areaName: string;
  heading: string;
  description: string;
  tone?: 'member' | 'admin';
  transitioning: boolean;
  onStart: () => void;
  onSkip: () => void;
}) {
  const pullStart = useRef<{ pointerId: number; x: number; y: number; scaleX: number; scaleY: number } | null>(null);
  const pointerDragged = useRef(false);
  const suppressClick = useRef(false);
  const returnFrame = useRef<number | null>(null);
  const [pulling, setPulling] = useState(false);
  const [pullOffset, setPullOffset] = useState({ x: 0, y: 0 });
  const pullOffsetRef = useRef(pullOffset);
  const pullProgress = clamp(Math.max(0, pullOffset.y) / PULL_TRIGGER_DISTANCE, 0, 1);
  const introTone = tone === 'admin' ? 'admin-login-intro' : '';

  function updatePullOffset(offset: { x: number; y: number }) {
    pullOffsetRef.current = offset;
    setPullOffset(offset);
  }

  function cancelReturnAnimation() {
    if (returnFrame.current === null) return;
    window.cancelAnimationFrame(returnFrame.current);
    returnFrame.current = null;
  }

  function returnCordToRest() {
    cancelReturnAnimation();
    const startOffset = pullOffsetRef.current;
    if (Math.abs(startOffset.x) < 0.1 && Math.abs(startOffset.y) < 0.1) {
      updatePullOffset({ x: 0, y: 0 });
      setPulling(false);
      return;
    }

    const startTime = performance.now();
    const duration = 240;
    const animateReturn = (time: number) => {
      const progress = clamp((time - startTime) / duration, 0, 1);
      const eased = 1 - (1 - progress) ** 3;
      updatePullOffset({
        x: startOffset.x * (1 - eased),
        y: startOffset.y * (1 - eased),
      });
      if (progress < 1) {
        returnFrame.current = window.requestAnimationFrame(animateReturn);
      } else {
        returnFrame.current = null;
        updatePullOffset({ x: 0, y: 0 });
      }
    };

    setPulling(false);
    returnFrame.current = window.requestAnimationFrame(animateReturn);
  }

  useEffect(() => () => {
    if (returnFrame.current !== null) window.cancelAnimationFrame(returnFrame.current);
  }, []);

  function handlePointerDown(event: React.PointerEvent<HTMLButtonElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    cancelReturnAnimation();
    const bounds = event.currentTarget.getBoundingClientRect();
    pullStart.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      scaleX: CORD_VIEWBOX_WIDTH / bounds.width,
      scaleY: CORD_VIEWBOX_HEIGHT / bounds.height,
    };
    pointerDragged.current = false;
    suppressClick.current = false;
    updatePullOffset({ x: 0, y: 0 });
    setPulling(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: React.PointerEvent<HTMLButtonElement>) {
    const start = pullStart.current;
    if (!start || start.pointerId !== event.pointerId) return;

    const deltaX = (event.clientX - start.x) * start.scaleX;
    const deltaY = (event.clientY - start.y) * start.scaleY;
    if (Math.abs(deltaX) > 6 || Math.abs(deltaY) > 6) pointerDragged.current = true;
    updatePullOffset({
      x: clamp(deltaX, -7, 7),
      y: clamp(deltaY, -24, MAX_PULL_DISTANCE),
    });
  }

  function handlePointerUp(event: React.PointerEvent<HTMLButtonElement>) {
    const start = pullStart.current;
    if (!start || start.pointerId !== event.pointerId) return;
    pullStart.current = null;

    const deltaX = (event.clientX - start.x) * start.scaleX;
    const deltaY = (event.clientY - start.y) * start.scaleY;
    const dragged = pointerDragged.current || Math.abs(deltaX) > 6 || Math.abs(deltaY) > 6;
    pointerDragged.current = false;
    updatePullOffset({
      x: clamp(deltaX, -7, 7),
      y: clamp(deltaY, -24, MAX_PULL_DISTANCE),
    });
    setPulling(false);
    if (dragged) {
      suppressClick.current = true;
      window.setTimeout(() => { suppressClick.current = false; }, 0);
    }

    if (deltaY >= PULL_TRIGGER_DISTANCE) onStart();
    else returnCordToRest();
  }

  function cancelPull(event: React.PointerEvent<HTMLButtonElement>) {
    if (!pullStart.current || pullStart.current.pointerId !== event.pointerId) return;
    pullStart.current = null;
    pointerDragged.current = false;
    suppressClick.current = false;
    returnCordToRest();
  }

  function handleCordClick() {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    onStart();
  }

  return (
    <section className={`member-login-intro ${introTone}${transitioning ? ' is-transitioning' : ''}`} aria-label={`Pembuka ${areaName}`}>
      <div className="member-login-intro-brand">
        <div className="member-login-intro-logo">
          <span className="member-login-intro-logo-frame flex w-fit shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-gradient-to-br from-blue-50 to-white p-0.5 shadow-[0_5px_14px_rgba(29,94,219,0.1)]">
            <span className="relative isolate block h-12 w-auto overflow-hidden rounded-md sm:h-14">
              <img src={logoUrl} alt={`Logo ${siteName}`} className="block h-full w-auto rounded-md object-contain" />
            </span>
          </span>
        </div>
        <p className="member-login-intro-eyebrow mt-4 text-xs font-extrabold uppercase tracking-[0.2em] text-blue-100">{areaName}</p>
        <h1 className="mt-2 text-2xl font-black text-white sm:text-3xl">{heading}</h1>
        <p className="member-login-intro-description mt-2 max-w-sm text-sm leading-relaxed text-blue-100">{description}</p>
      </div>

      <LoginStageArt
        interactive
        pulling={pulling}
        transitioning={transitioning}
        pullOffsetX={pullOffset.x}
        pullOffsetY={pullOffset.y}
        pullProgress={pullProgress}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={cancelPull}
        onStart={handleCordClick}
      />

      <div className="member-login-intro-actions">
        <p className="text-sm font-bold text-white">Tarik tali atau ketuk untuk mulai</p>
        <button type="button" onClick={onSkip} disabled={transitioning} className="mt-3 rounded-full px-4 py-2 text-xs font-semibold text-blue-100 underline decoration-blue-200/50 underline-offset-4 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:cursor-wait disabled:opacity-70">
          Lewati animasi
        </button>
      </div>
    </section>
  );
}

export function LoginStageArt({
  interactive = false,
  pulling = false,
  transitioning = false,
  pullOffsetX = 0,
  pullOffsetY = 0,
  pullProgress = 0,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onStart,
}: {
  interactive?: boolean;
  pulling?: boolean;
  transitioning?: boolean;
  pullOffsetX?: number;
  pullOffsetY?: number;
  pullProgress?: number;
  onPointerDown?: React.PointerEventHandler<HTMLButtonElement>;
  onPointerMove?: React.PointerEventHandler<HTMLButtonElement>;
  onPointerUp?: React.PointerEventHandler<HTMLButtonElement>;
  onPointerCancel?: React.PointerEventHandler<HTMLButtonElement>;
  onStart?: () => void;
}) {
  const handleX = 28 + pullOffsetX;
  const handleY = 101 + pullOffsetY;
  const cordEndY = handleY - 10;
  const curve = 4 + Math.sin(pullProgress * Math.PI) * 10;
  const cordPath = `M16 0 C${16 + curve} ${cordEndY * 0.32}, ${handleX + curve} ${cordEndY * 0.72}, ${handleX} ${cordEndY}`;

  return (
    <div className="member-login-stage-art">
      <div aria-hidden="true">
        <div className="member-login-stage-beam" style={interactive ? { opacity: pullProgress * 0.86 } : undefined} />
        <div
          className="member-login-stage-floor"
          style={interactive ? {
            opacity: 0.2 + pullProgress * 0.72,
            boxShadow: `0 0 ${0.4 + pullProgress * 1.8}rem rgba(var(--member-login-light-rgb), ${0.12 + pullProgress * 0.5})`,
          } : undefined}
        />
        <div
          className="member-login-lamp"
          style={interactive ? {
            filter: `brightness(${1 + pullProgress * 0.7})`,
            boxShadow: `0 0.4rem 1rem rgba(0, 0, 0, 0.5), 0 0 ${0.8 + pullProgress * 2.4}rem rgba(var(--member-login-light-rgb), ${pullProgress * 0.8})`,
          } : undefined}
        >
          <span style={interactive ? {
            boxShadow: `0 0 ${0.6 + pullProgress * 1.8}rem rgba(var(--member-login-lamp-glow-rgb), ${0.3 + pullProgress * 0.65})`,
          } : undefined} />
        </div>
        <svg
          className="member-login-microphone"
          viewBox="0 0 180 230"
          fill="none"
          style={interactive ? {
            filter: `brightness(${0.42 + pullProgress * 0.58}) saturate(${0.45 + pullProgress * 0.45}) hue-rotate(var(--member-login-mic-hue)) drop-shadow(0 0 ${pullProgress * 1.1}rem rgba(var(--member-login-light-rgb), ${pullProgress * 0.55})) drop-shadow(0 0.6rem 1.2rem rgba(0, 0, 0, 0.5))`,
          } : undefined}
        >
          <ellipse cx="90" cy="214" rx="55" ry="9" fill="#071A38" fillOpacity=".75" />
          <ellipse cx="90" cy="210" rx="39" ry="6" fill="#60A5FA" />
          <path d="M90 204V94" stroke="#DBEAFE" strokeWidth="8" strokeLinecap="round" />
          <path d="M90 204V94" stroke="#2563EB" strokeWidth="3" strokeLinecap="round" />
          <rect x="73" y="31" width="34" height="66" rx="17" fill="#E0F2FE" stroke="#60A5FA" strokeWidth="4" />
          <path d="M78 48H102M78 57H102M78 66H102M78 75H102" stroke="#2563EB" strokeWidth="2" strokeLinecap="round" />
          <path d="M68 64V78C68 90 78 100 90 100C102 100 112 90 112 78V64" stroke="#BFDBFE" strokeWidth="4" strokeLinecap="round" />
        </svg>
      </div>
      {interactive && (
        <button
          type="button"
          className={`member-login-pull-cord${pulling ? ' is-pulling' : ''}`}
          aria-label="Tahan dan tarik tali lampu ke bawah untuk membuka form login"
          disabled={transitioning}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onLostPointerCapture={onPointerCancel}
          onClick={onStart}
        >
          <svg
            viewBox={`0 0 ${CORD_VIEWBOX_WIDTH} ${CORD_VIEWBOX_HEIGHT}`}
            fill="none"
            focusable="false"
            preserveAspectRatio="none"
            style={{
              filter: `brightness(${0.55 + pullProgress * 0.8}) saturate(${0.45 + pullProgress * 0.55}) drop-shadow(0 0 ${pullProgress * 0.65}rem rgba(var(--member-login-light-rgb), ${pullProgress * 0.8}))`,
            }}
          >
            <path d={cordPath} stroke="var(--member-login-cord-shadow)" strokeWidth="5" strokeLinecap="round" />
            <path d={cordPath} stroke="var(--member-login-cord-light)" strokeWidth="2" strokeLinecap="round" />
            <circle cx={handleX} cy={handleY} r="10" fill="var(--member-login-cord-knob)" stroke="var(--member-login-cord-highlight)" strokeWidth="4" />
            <circle cx={handleX} cy={handleY} r="3" fill="var(--member-login-cord-center)" />
          </svg>
        </button>
      )}
    </div>
  );
}

