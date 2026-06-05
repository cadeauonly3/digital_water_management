import React from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ActivityIndicator,
  ViewStyle,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, borderRadius } from '../constants/theme';

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  icon,
  iconPosition = 'left',
  fullWidth,
  size = 'md',
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'outline' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  iconPosition?: 'left' | 'right';
  fullWidth?: boolean;
  size?: 'sm' | 'md' | 'lg';
  style?: ViewStyle;
}) {
  const isOutline = variant === 'outline' || variant === 'ghost';

  const bgMap = {
    primary: colors.primary,
    secondary: colors.secondary,
    danger: colors.danger,
    outline: 'transparent',
    ghost: 'transparent',
  };

  const textColorMap = {
    primary: '#fff',
    secondary: '#fff',
    danger: '#fff',
    outline: colors.primary,
    ghost: colors.primary,
  };

  const sizeMap = {
    sm: { py: spacing.sm, px: spacing.md, fontSize: 14, iconSize: 16 },
    md: { py: spacing.md, px: spacing.lg, fontSize: 16, iconSize: 20 },
    lg: { py: 18, px: spacing.xl, fontSize: 18, iconSize: 22 },
  };

  const s = sizeMap[size];

  return (
    <TouchableOpacity
      style={[
        styles.btn,
        {
          backgroundColor: bgMap[variant],
          paddingVertical: s.py,
          paddingHorizontal: s.px,
          borderWidth: isOutline ? 1.5 : 0,
          width: fullWidth ? '100%' : undefined,
        },
        variant === 'outline' && styles.outlineBorder,
        (disabled || loading) && styles.disabled,
        style,
      ]}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.8}
    >
      {loading ? (
        <ActivityIndicator color={textColorMap[variant]} size="small" />
      ) : (
        <View style={[styles.content, iconPosition === 'right' && styles.contentRight]}>
          {icon && iconPosition === 'left' && (
            <Ionicons
              name={icon}
              size={s.iconSize}
              color={textColorMap[variant]}
              style={styles.iconLeft}
            />
          )}
          <Text
            style={[
              styles.text,
              { color: textColorMap[variant], fontSize: s.fontSize },
            ]}
          >
            {title}
          </Text>
          {icon && iconPosition === 'right' && (
            <Ionicons
              name={icon}
              size={s.iconSize}
              color={textColorMap[variant]}
              style={styles.iconRight}
            />
          )}
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    borderRadius: borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: spacing.xs,
  },
  outlineBorder: {
    borderColor: colors.primary,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contentRight: {
    flexDirection: 'row-reverse',
  },
  iconLeft: {
    marginRight: spacing.sm,
  },
  iconRight: {
    marginLeft: spacing.sm,
  },
  text: {
    fontWeight: '600',
  },
  disabled: {
    opacity: 0.5,
  },
});
