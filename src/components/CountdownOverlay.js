import React, { useState, useEffect, useRef } from 'react';
import './CountdownOverlay.css';

const STEP_DURATION_MS = 1000;

const CountdownOverlay = ({ onFinished }) => {
  const [count, setCount] = useState(3);
  const onFinishedRef = useRef(onFinished);
  onFinishedRef.current = onFinished;

  useEffect(() => {
    let mounted = true;
    const timers = [];

    // Evenly synchronized 3 -> 2 -> 1 timing (1000ms per step)
    setCount(3);
    timers.push(
      setTimeout(() => {
        if (mounted) setCount(2);
      }, STEP_DURATION_MS)
    );
    timers.push(
      setTimeout(() => {
        if (mounted) setCount(1);
      }, STEP_DURATION_MS * 2)
    );
    timers.push(
      setTimeout(() => {
        if (mounted && typeof onFinishedRef.current === 'function') {
          onFinishedRef.current();
        }
      }, STEP_DURATION_MS * 3)
    );

    return () => {
      mounted = false;
      timers.forEach((id) => clearTimeout(id));
    };
  }, []);

  return (
    <div className="countdown-overlay">
      <div
        key={count}
        className={`countdown-number animate count-${count}`}
      >
        {count}
      </div>
      <div className="countdown-blur-bg" />
    </div>
  );
};

export default CountdownOverlay;
