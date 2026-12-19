import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { NavLink } from 'react-router-dom';
import { BRAND } from '../lib/brand';

function useCompactBrand(compact: boolean) {
  const [isNarrow, setIsNarrow] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 40rem)').matches,
  );

  useEffect(() => {
    const media = window.matchMedia('(max-width: 40rem)');
    const update = () => setIsNarrow(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  return compact || isNarrow;
}

function Letters({ value, animate }: { value: string; animate: boolean }) {
  return (
    <>
      {Array.from(value).map((letter, index) => (
        <span
          aria-hidden="true"
          className="animated-brand__letter"
          key={`${letter}-${index}`}
          style={{ '--letter-index': index } as CSSProperties}
        >
          {letter === ' ' ? '\u00a0' : letter}
        </span>
      ))}
      {!animate && <span className="visually-hidden">{value}</span>}
    </>
  );
}

export function AnimatedBrand({
  compact = false,
  animateIntro = false,
  className = '',
}: {
  compact?: boolean;
  animateIntro?: boolean;
  className?: string;
}) {
  const compactName = useCompactBrand(compact);
  const [intro, setIntro] = useState(animateIntro);

  useEffect(() => {
    if (!animateIntro) return;
    const timeout = window.setTimeout(() => setIntro(false), 1200);
    return () => window.clearTimeout(timeout);
  }, [animateIntro]);

  return (
    <NavLink
      to="/"
      aria-label={BRAND.fullName}
      className={`animated-brand ${className}`}
      data-compact={compactName}
      data-responsive={compactName}
      data-intro={intro}
    >
      <span className="animated-brand__name animated-brand__name--full">
        <Letters value={BRAND.fullName} animate={animateIntro} />
      </span>
      <span className="animated-brand__name animated-brand__name--short" aria-hidden="true">
        <Letters value={BRAND.shortName} animate={false} />
      </span>
      {intro && <span className="animated-brand__ball" aria-hidden="true" />}
    </NavLink>
  );
}
