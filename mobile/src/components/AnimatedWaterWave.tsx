import React, { useEffect, useRef } from 'react';
import { Animated, Easing, View, StyleSheet } from 'react-native';

export function AnimatedWaterWave({ color = 'rgba(255,255,255,0.15)' }: { color?: string }) {
  const translateX = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(translateX, {
          toValue: -100,
          duration: 3000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
        Animated.timing(translateX, {
          toValue: 0,
          duration: 3000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [translateX]);

  return (
    <View style={styles.container}>
      <Animated.View
        style={[
          styles.wave,
          {
            backgroundColor: color,
            transform: [{ translateX }],
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 60,
    overflow: 'hidden',
  },
  wave: {
    position: 'absolute',
    left: -50,
    right: -50,
    top: 0,
    bottom: 0,
    borderRadius: 400,
  },
});
