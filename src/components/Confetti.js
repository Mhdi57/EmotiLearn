/**
 * Confetti.js - Dynamic Top-to-Bottom Cascading Celebration Animation
 *
 * Renders multi-layered falling streamers, stars, and colorful confetti particles
 * cascading smoothly from the top of the screen to the bottom with lively sway physics.
 */

import React, { useEffect, useState } from 'react';
import './Confetti.css';

const CONFETTI_COLORS = [
  '#FFD700',
  '#FF5252',
  '#4ECDC4',
  '#54A0FF',
  '#FF9FF3',
  '#FFA726',
  '#66BB6A',
  '#AB47BC',
];
const SHAPES = ['streamer', 'ribbon', 'circle', 'square', 'star'];

const Confetti = ({ active, duration = 4500 }) => {
  const [particles, setParticles] = useState([]);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!active) {
      setVisible(false);
      return;
    }

    // Generate 80 deterministic-spread falling confetti & streamer particles
    const newParticles = Array.from({ length: 80 }, (_, i) => {
      const shape = SHAPES[i % SHAPES.length];
      return {
        id: i,
        left: (i * 1.25 + (i % 7) * 3.1) % 98 + 1,
        delay: (i % 12) * 0.14,
        duration: 2.1 + (i % 6) * 0.35,
        size: shape === 'streamer' || shape === 'ribbon' ? 14 + (i % 5) * 4 : 8 + (i % 6) * 2.5,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        shape,
        rotation: (i * 47) % 360,
        swayAmp: (i % 2 === 0 ? 1 : -1) * (18 + (i % 5) * 10),
      };
    });

    setParticles(newParticles);
    setVisible(true);

    const timer = setTimeout(() => setVisible(false), duration);
    return () => clearTimeout(timer);
  }, [active, duration]);

  if (!visible) return null;

  return (
    <div className="confetti-container" aria-hidden="true" data-testid="piko-falling-confetti">
      {particles.map((p) => (
        <div
          key={p.id}
          className={`confetti-particle confetti-particle--${p.shape}`}
          style={{
            left: `${p.left}%`,
            '--fall-delay': `${p.delay}s`,
            '--fall-duration': `${p.duration}s`,
            '--particle-size': `${p.size}px`,
            '--particle-color': p.color,
            '--particle-rotation': `${p.rotation}deg`,
            '--particle-sway': `${p.swayAmp}px`,
          }}
        />
      ))}

      {/* Cascading Golden Stars from Top to Bottom */}
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <div
          key={`star-${i}`}
          className="confetti-falling-star"
          style={{
            left: `${10 + i * 13}%`,
            '--star-delay': `${i * 0.18}s`,
            '--star-dur': `${2.4 + (i % 3) * 0.4}s`,
          }}
        >
          ⭐
        </div>
      ))}
    </div>
  );
};

export default Confetti;
