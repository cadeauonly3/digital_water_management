import React, { useEffect, useState, useRef } from 'react';
import { Animated, Easing } from 'react-native';

export function AnimatedCounter({
  value,
  suffix = '',
  duration = 1200,
  style,
}: {
  value: number;
  suffix?: string;
  duration?: number;
  style?: any;
}) {
  const [display, setDisplay] = useState(0);
  const anim = useRef(new Animated.Value(0)).current;
  const prev = useRef(0);

  useEffect(() => {
    anim.setValue(prev.current);
    const listener = anim.addListener(({ value: v }) => {
      const current = prev.current + (value - prev.current) * v;
      setDisplay(current);
    });
    Animated.timing(anim, {
      toValue: 1,
      duration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(() => {
      prev.current = value;
      setDisplay(value);
    });
    return () => anim.removeListener(listener);
  }, [value, anim, duration]);

  const formatted = value > 99 ? Math.round(display).toString() : display.toFixed(1);

  return <Animated.Text style={style}>{formatted}{suffix}</Animated.Text>;
}
