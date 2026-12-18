import { motion, useReducedMotion } from 'framer-motion';
import { ThemeMode } from '../types/weather';
import { describeWmoCode } from '../utils/weatherCodes';

interface AnimatedWeatherBackdropProps {
  weatherCode?: number;
  isDay?: boolean;
  theme: ThemeMode;
}

export function AnimatedWeatherBackdrop({
  weatherCode = 1,
  isDay = true,
  theme,
}: AnimatedWeatherBackdropProps) {
  const shouldReduceMotion = useReducedMotion();
  const { category } = describeWmoCode(weatherCode);

  const isRainy = category === 'rain' || category === 'drizzle' || category === 'showers' || category === 'thunderstorm';
  const isSnowy = category === 'snow';
  const isCloudy = category === 'cloudy' || category === 'partly_cloudy' || category === 'fog';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden z-0"
    >
      {/* Ambient Atmospheric Mesh Orb */}
      <motion.div
        animate={
          shouldReduceMotion
            ? undefined
            : {
                scale: [1, 1.08, 1],
                opacity: [0.3, 0.42, 0.3],
              }
        }
        transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
        className={`absolute -top-40 -right-32 w-[520px] h-[520px] rounded-full blur-3xl ${
          theme === 'dark'
            ? isDay
              ? 'bg-sky-600/20'
              : 'bg-indigo-600/20'
            : isDay
              ? 'bg-sky-300/35'
              : 'bg-indigo-300/25'
        }`}
      />

      <motion.div
        animate={
          shouldReduceMotion
            ? undefined
            : {
                scale: [1, 1.06, 1],
                x: [0, 18, 0],
              }
        }
        transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
        className={`absolute top-1/3 -left-36 w-[440px] h-[440px] rounded-full blur-3xl ${
          theme === 'dark' ? 'bg-blue-700/15' : 'bg-blue-200/30'
        }`}
      />

      {/* Subtle Cloud Drift for Cloudy/Overcast */}
      {(isCloudy || isRainy) && !shouldReduceMotion && (
        <motion.div
          initial={{ x: '-8%' }}
          animate={{ x: '8%' }}
          transition={{ duration: 24, repeat: Infinity, repeatType: 'reverse', ease: 'easeInOut' }}
          className={`absolute top-20 left-1/4 w-96 h-28 rounded-full blur-2xl ${
            theme === 'dark' ? 'bg-slate-600/15' : 'bg-white/50'
          }`}
        />
      )}

      {/* Subtle Rain Streaks */}
      {isRainy && !shouldReduceMotion && (
        <div className="absolute inset-0 opacity-20 dark:opacity-25">
          {Array.from({ length: 14 }).map((_, i) => (
            <motion.div
              key={i}
              initial={{ y: -40, opacity: 0 }}
              animate={{ y: '100vh', opacity: [0, 0.7, 0] }}
              transition={{
                duration: 1.4 + (i % 4) * 0.25,
                repeat: Infinity,
                delay: (i * 0.19) % 1.8,
                ease: 'linear',
              }}
              style={{ left: `${(i * 7.3) % 96 + 2}%` }}
              className="absolute top-0 w-[1.5px] h-10 bg-gradient-to-b from-transparent via-sky-400 to-transparent"
            />
          ))}
        </div>
      )}

      {/* Subtle Snow Drift */}
      {isSnowy && !shouldReduceMotion && (
        <div className="absolute inset-0 opacity-35 dark:opacity-30">
          {Array.from({ length: 16 }).map((_, i) => (
            <motion.div
              key={i}
              initial={{ y: -20, x: 0 }}
              animate={{ y: '100vh', x: [0, 14, -10, 0] }}
              transition={{
                duration: 6 + (i % 5),
                repeat: Infinity,
                delay: (i * 0.4) % 4,
                ease: 'linear',
              }}
              style={{ left: `${(i * 6.5) % 94 + 3}%` }}
              className="absolute top-0 w-2 h-2 rounded-full bg-white dark:bg-sky-200 blur-[0.5px]"
            />
          ))}
        </div>
      )}
    </div>
  );
}
