import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  CloudMoon,
  Moon,
  Sun,
} from 'lucide-react';
import { describeWmoCode } from '../utils/weatherCodes';

interface WeatherIconProps {
  code: number;
  isDay?: boolean;
  className?: string;
}

export function WeatherConditionIcon({ code, isDay = true, className = 'w-5 h-5' }: WeatherIconProps) {
  const { category } = describeWmoCode(code);

  switch (category) {
    case 'clear':
      return isDay ? (
        <Sun className={`${className} text-amber-500`} aria-hidden="true" />
      ) : (
        <Moon className={`${className} text-sky-300`} aria-hidden="true" />
      );
    case 'partly_cloudy':
      return isDay ? (
        <CloudSun className={`${className} text-amber-400`} aria-hidden="true" />
      ) : (
        <CloudMoon className={`${className} text-sky-300`} aria-hidden="true" />
      );
    case 'cloudy':
      return <Cloud className={`${className} text-slate-400 dark:text-slate-300`} aria-hidden="true" />;
    case 'fog':
      return <CloudFog className={`${className} text-slate-400 dark:text-slate-300`} aria-hidden="true" />;
    case 'drizzle':
      return <CloudDrizzle className={`${className} text-sky-500 dark:text-sky-400`} aria-hidden="true" />;
    case 'rain':
    case 'showers':
      return <CloudRain className={`${className} text-sky-600 dark:text-sky-400`} aria-hidden="true" />;
    case 'snow':
      return <CloudSnow className={`${className} text-cyan-500 dark:text-cyan-300`} aria-hidden="true" />;
    case 'thunderstorm':
      return <CloudLightning className={`${className} text-amber-500 dark:text-amber-400`} aria-hidden="true" />;
    default:
      return <CloudSun className={`${className} text-sky-500`} aria-hidden="true" />;
  }
}

interface WeatherIllustrationProps {
  code: number;
  isDay: boolean;
  size?: number;
}

export function WeatherIllustration({ code, isDay, size = 128 }: WeatherIllustrationProps) {
  const { category, label } = describeWmoCode(code);

  const showSun = isDay && (category === 'clear' || category === 'partly_cloudy' || category === 'showers');
  const showMoon = !isDay && (category === 'clear' || category === 'partly_cloudy' || category === 'showers');
  const showCloud = category !== 'clear';
  const showRain = category === 'rain' || category === 'drizzle' || category === 'showers' || category === 'thunderstorm';
  const showSnow = category === 'snow';
  const showBolt = category === 'thunderstorm';
  const showFog = category === 'fog';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      role="img"
      aria-label={label}
      className="animate-float-slow select-none shrink-0"
    >
      <defs>
        <radialGradient id="sunGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FDE047" stopOpacity="0.95" />
          <stop offset="60%" stopColor="#F59E0B" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sunCore" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
        <linearGradient id="moonGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="100%" stopColor="#7DD3FC" />
        </linearGradient>
        <linearGradient id="cloudLight" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#CBD5E1" />
        </linearGradient>
        <linearGradient id="cloudStorm" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#94A3B8" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
      </defs>

      {showSun && (
        <g transform={category === 'clear' ? 'translate(0, 0)' : 'translate(18, -10)'}>
          <circle cx="64" cy="58" r="42" fill="url(#sunGlow)" />
          <circle cx="64" cy="58" r="22" fill="url(#sunCore)" />
          {category === 'clear' && (
            <g stroke="#FBBF24" strokeWidth="3" strokeLinecap="round" opacity="0.85">
              <line x1="64" y1="22" x2="64" y2="28" />
              <line x1="64" y1="88" x2="64" y2="94" />
              <line x1="28" y1="58" x2="34" y2="58" />
              <line x1="94" y1="58" x2="100" y2="58" />
              <line x1="38.5" y1="32.5" x2="42.8" y2="36.8" />
              <line x1="85.2" y1="79.2" x2="89.5" y2="83.5" />
              <line x1="89.5" y1="32.5" x2="85.2" y2="36.8" />
              <line x1="42.8" y1="79.2" x2="38.5" y2="83.5" />
            </g>
          )}
        </g>
      )}

      {showMoon && (
        <g transform={category === 'clear' ? 'translate(0, 0)' : 'translate(18, -10)'}>
          <circle cx="64" cy="58" r="34" fill="#38BDF8" opacity="0.16" />
          <path
            d="M72 38C60.5 38 51 47.5 51 59C51 70.5 60.5 80 72 80C76.2 80 80.1 78.7 83.4 76.5C75.5 75.5 69.5 68.7 69.5 60.5C69.5 52.1 75.8 45.2 83.9 44.3C80.5 40.5 76.5 38 72 38Z"
            fill="url(#moonGrad)"
          />
          <circle cx="44" cy="42" r="2" fill="#BAE6FD" opacity="0.9" />
          <circle cx="88" cy="36" r="1.5" fill="#E0F2FE" opacity="0.8" />
          <circle cx="92" cy="64" r="1.8" fill="#BAE6FD" opacity="0.7" />
        </g>
      )}

      {showCloud && (
        <g>
          <path
            d="M38 86H89C98.4 86 106 78.6 106 69.5C106 61.1 99.6 54.2 91.3 53.2C88.5 41.6 78.1 33 65.6 33C51.6 33 40.2 43.9 39.2 57.6C31.2 58.6 25 65.3 25 73.5C25 80.4 30.8 86 38 86Z"
            fill={showBolt || category === 'rain' ? 'url(#cloudStorm)' : 'url(#cloudLight)'}
          />
        </g>
      )}

      {showFog && (
        <g stroke="#94A3B8" strokeWidth="4" strokeLinecap="round" opacity="0.85">
          <line x1="28" y1="95" x2="98" y2="95" />
          <line x1="36" y1="104" x2="88" y2="104" />
        </g>
      )}

      {showRain && (
        <g stroke="#38BDF8" strokeWidth="3.5" strokeLinecap="round">
          <line x1="45" y1="94" x2="41" y2="105" />
          <line x1="63" y1="94" x2="59" y2="108" />
          <line x1="81" y1="94" x2="77" y2="105" />
        </g>
      )}

      {showSnow && (
        <g fill="#E0F2FE" stroke="#7DD3FC" strokeWidth="1.2">
          <circle cx="44" cy="98" r="3.2" />
          <circle cx="64" cy="104" r="3.5" />
          <circle cx="84" cy="98" r="3.2" />
          <circle cx="54" cy="110" r="2.5" />
          <circle cx="74" cy="110" r="2.5" />
        </g>
      )}

      {showBolt && (
        <path
          d="M66 82L57 98H66L61 114L76 94H67L72 82H66Z"
          fill="#FACC15"
          stroke="#F59E0B"
          strokeWidth="1"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}
