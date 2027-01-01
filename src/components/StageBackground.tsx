import type { BackgroundConfig } from '../types/presentation';

interface StageBackgroundProps {
  background: BackgroundConfig;
  animated?: boolean;
}

const PARTICLES = [
  { left: '12%', top: '76%', size: '0.55cqw', duration: '15s', delay: '0s' },
  { left: '24%', top: '62%', size: '0.4cqw', duration: '19s', delay: '-4s' },
  { left: '38%', top: '82%', size: '0.65cqw', duration: '14s', delay: '-7s' },
  { left: '51%', top: '68%', size: '0.45cqw', duration: '21s', delay: '-2s' },
  { left: '64%', top: '78%', size: '0.6cqw', duration: '16s', delay: '-9s' },
  { left: '77%', top: '64%', size: '0.4cqw', duration: '18s', delay: '-5s' },
  { left: '86%', top: '74%', size: '0.55cqw', duration: '15s', delay: '-11s' },
  { left: '18%', top: '44%', size: '0.35cqw', duration: '22s', delay: '-6s' },
  { left: '46%', top: '48%', size: '0.5cqw', duration: '17s', delay: '-3s' },
  { left: '72%', top: '42%', size: '0.4cqw', duration: '20s', delay: '-8s' },
];

export function StageBackground({ background, animated = true }: StageBackgroundProps) {
  const renderLayer = () => {
    if (background.type === 'solid') {
      return (
        <div
          className="absolute inset-0"
          style={{ backgroundColor: background.solidColor }}
        />
      );
    }

    if (background.type === 'gradient') {
      return (
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `linear-gradient(${background.gradientAngle}deg, ${background.gradientStart}, ${background.gradientEnd})`,
          }}
        />
      );
    }

    if (background.type === 'image') {
      if (background.imageUrl) {
        return (
          <img
            src={background.imageUrl}
            alt="Fundo da apresentação"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover"
          />
        );
      }
      return (
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: 'linear-gradient(135deg, #0b101b 0%, #172033 100%)',
          }}
        />
      );
    }

    // Animated / Textured CSS backgrounds
    if (background.animatedPreset === 'acoustic-mist') {
      return (
        <div className="absolute inset-0 overflow-hidden bg-[#071124]">
          <div
            className={`absolute -inset-[12%] opacity-95 ${animated ? 'animate-bg-wave' : ''}`}
            style={{
              backgroundImage:
                'radial-gradient(circle at 50% 48%, #13294B 0%, rgba(19, 41, 75, 0.55) 38%, rgba(7, 17, 36, 0.96) 76%)',
            }}
          />
          <div
            className={`absolute -inset-[15%] opacity-40 ${animated ? 'animate-bg-aurora-alt' : ''}`}
            style={{
              backgroundImage:
                'radial-gradient(ellipse at 52% 55%, rgba(147, 197, 253, 0.14), transparent 52%)',
            }}
          />
        </div>
      );
    }

    if (background.animatedPreset === 'stage-ember') {
      return (
        <div className="absolute inset-0 overflow-hidden bg-[#1F0718]">
          <div
            className={`absolute -inset-[18%] opacity-95 ${animated ? 'animate-bg-aurora' : ''}`}
            style={{
              backgroundImage:
                'linear-gradient(135deg, #1F0718 0%, #4A1219 54%, #6C2214 100%)',
            }}
          />
          <div
            className={`absolute -inset-[15%] opacity-75 ${animated ? 'animate-bg-aurora-alt' : ''}`}
            style={{
              backgroundImage:
                'radial-gradient(circle at 78% 72%, rgba(234, 88, 12, 0.36), transparent 50%), radial-gradient(circle at 22% 28%, rgba(136, 19, 55, 0.48), transparent 52%)',
            }}
          />
        </div>
      );
    }

    if (background.animatedPreset === 'sepia-noise') {
      return (
        <div className="absolute inset-0 overflow-hidden bg-[#1A1816]">
          <div
            className="absolute inset-0"
            style={{
              backgroundImage:
                'radial-gradient(circle at 38% 42%, rgba(62, 54, 44, 0.35), transparent 62%), radial-gradient(circle at 80% 80%, rgba(12, 10, 9, 0.65), transparent 65%)',
            }}
          />
          {/* Subtle fine CSS paper/film grain texture */}
          <div
            className="absolute inset-0 opacity-35"
            style={{
              backgroundImage:
                'radial-gradient(rgba(235, 227, 213, 0.16) 0.7px, transparent 0.7px), radial-gradient(rgba(235, 227, 213, 0.1) 0.9px, transparent 0.9px)',
              backgroundSize: '18px 18px, 29px 29px',
              backgroundPosition: '0 0, 9px 13px',
            }}
          />
        </div>
      );
    }

    if (background.animatedPreset === 'neon-vignette') {
      return (
        <div className="absolute inset-0 overflow-hidden bg-[#080412]">
          <div
            className={`absolute -inset-[12%] opacity-85 ${animated ? 'animate-bg-aurora' : ''}`}
            style={{
              backgroundImage:
                'radial-gradient(circle at 50% 50%, rgba(36, 12, 68, 0.75) 0%, rgba(8, 4, 18, 0.98) 68%), radial-gradient(circle at 24% 35%, rgba(0, 240, 255, 0.08), transparent 44%), radial-gradient(circle at 76% 65%, rgba(255, 0, 170, 0.08), transparent 44%)',
            }}
          />
          {/* Subtle dark vignette at edges */}
          <div
            className="absolute inset-0"
            style={{
              backgroundImage:
                'radial-gradient(ellipse at center, transparent 42%, rgba(0, 0, 0, 0.78) 100%)',
            }}
          />
        </div>
      );
    }

    if (background.animatedPreset === 'violet-kinetic') {
      return (
        <div className="absolute inset-0 overflow-hidden bg-[#5b17c8]">
          <div
            className={`absolute -inset-[18%] opacity-95 ${animated ? 'animate-bg-aurora' : ''}`}
            style={{
              backgroundImage:
                'radial-gradient(circle at 24% 32%, rgba(176, 56, 255, 0.92), transparent 55%), radial-gradient(circle at 82% 52%, rgba(52, 20, 168, 0.95), transparent 58%), radial-gradient(circle at 52% 86%, rgba(142, 42, 232, 0.85), transparent 52%)',
            }}
          />
          <div
            className={`absolute -inset-[15%] opacity-65 ${animated ? 'animate-bg-aurora-alt' : ''}`}
            style={{
              backgroundImage:
                'radial-gradient(circle at 72% 24%, rgba(212, 118, 255, 0.35), transparent 46%)',
            }}
          />
        </div>
      );
    }

    if (background.animatedPreset === 'paper-grain') {
      return (
        <div className="absolute inset-0 overflow-hidden bg-[#f1f1f1]">
          <div
            className={`absolute -inset-[12%] opacity-80 ${animated ? 'animate-bg-wave' : ''}`}
            style={{
              backgroundImage:
                'radial-gradient(circle at 20% 25%, rgba(255, 255, 255, 0.9), transparent 50%), radial-gradient(circle at 80% 75%, rgba(214, 214, 218, 0.65), transparent 55%)',
            }}
          />
          {/* Subtle organic paper speckle texture rendered purely in CSS */}
          <div
            className="absolute inset-0 opacity-45"
            style={{
              backgroundImage:
                'radial-gradient(rgba(30, 30, 35, 0.22) 0.9px, transparent 0.9px), radial-gradient(rgba(30, 30, 35, 0.14) 1.2px, transparent 1.2px)',
              backgroundSize: '26px 26px, 41px 41px',
              backgroundPosition: '0 0, 13px 17px',
            }}
          />
        </div>
      );
    }

    if (background.animatedPreset === 'golden-particles') {
      return (
        <div className="absolute inset-0 overflow-hidden bg-[#0e0a06]">
          <div
            className={`absolute -inset-[15%] opacity-75 ${animated ? 'animate-bg-aurora' : ''}`}
            style={{
              backgroundImage:
                'radial-gradient(circle at 28% 35%, rgba(180, 118, 36, 0.42), transparent 52%), radial-gradient(circle at 75% 70%, rgba(120, 68, 18, 0.45), transparent 55%)',
            }}
          />
          <div
            className={`absolute -inset-[10%] opacity-50 ${animated ? 'animate-bg-aurora-alt' : ''}`}
            style={{
              backgroundImage:
                'radial-gradient(circle at 68% 28%, rgba(235, 179, 86, 0.22), transparent 45%)',
            }}
          />
          {PARTICLES.map((p, idx) => (
            <span
              key={idx}
              aria-hidden="true"
              className={`absolute rounded-full bg-amber-200/75 blur-[0.5px] ${animated ? 'animate-particle' : 'opacity-45'}`}
              style={
                {
                  left: p.left,
                  top: p.top,
                  width: p.size,
                  height: p.size,
                  '--particle-duration': p.duration,
                  '--particle-delay': p.delay,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      );
    }

    if (background.animatedPreset === 'deep-nebula') {
      return (
        <div className="absolute inset-0 overflow-hidden bg-[#070814]">
          <div
            className={`absolute -inset-[20%] opacity-85 ${animated ? 'animate-bg-aurora' : ''}`}
            style={{
              backgroundImage:
                'radial-gradient(circle at 25% 30%, rgba(56, 52, 138, 0.55), transparent 52%), radial-gradient(circle at 78% 72%, rgba(22, 68, 116, 0.52), transparent 56%)',
            }}
          />
          <div
            className={`absolute -inset-[15%] opacity-60 ${animated ? 'animate-bg-aurora-alt' : ''}`}
            style={{
              backgroundImage:
                'radial-gradient(circle at 62% 24%, rgba(92, 68, 168, 0.35), transparent 46%)',
            }}
          />
        </div>
      );
    }

    if (background.animatedPreset === 'warm-waves') {
      return (
        <div className="absolute inset-0 overflow-hidden bg-[#12070b]">
          <div
            className={`absolute -inset-[20%] opacity-85 ${animated ? 'animate-bg-wave' : ''}`}
            style={{
              backgroundImage:
                'radial-gradient(ellipse at 20% 80%, rgba(145, 42, 68, 0.55), transparent 55%), radial-gradient(ellipse at 82% 25%, rgba(176, 86, 48, 0.38), transparent 50%)',
            }}
          />
          <div
            className={`absolute -inset-[15%] opacity-55 ${animated ? 'animate-bg-aurora-alt' : ''}`}
            style={{
              backgroundImage:
                'linear-gradient(125deg, transparent 20%, rgba(224, 118, 92, 0.14) 50%, transparent 80%)',
            }}
          />
        </div>
      );
    }

    // Default: midnight-aurora
    return (
      <div className="absolute inset-0 overflow-hidden bg-[#050b16]">
        <div
          className={`absolute -inset-[20%] opacity-90 ${animated ? 'animate-bg-aurora' : ''}`}
          style={{
            backgroundImage:
              'radial-gradient(circle at 22% 28%, rgba(20, 74, 138, 0.56), transparent 54%), radial-gradient(circle at 78% 72%, rgba(15, 96, 112, 0.45), transparent 56%)',
          }}
        />
        <div
          className={`absolute -inset-[15%] opacity-60 ${animated ? 'animate-bg-aurora-alt' : ''}`}
          style={{
            backgroundImage:
              'radial-gradient(circle at 66% 24%, rgba(44, 110, 178, 0.32), transparent 45%)',
          }}
        />
      </div>
    );
  };

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {renderLayer()}
      {background.overlayOpacity > 0 && (
        <div
          className="absolute inset-0 bg-black transition-opacity duration-200"
          style={{ opacity: background.overlayOpacity / 100 }}
        />
      )}
    </div>
  );
}
