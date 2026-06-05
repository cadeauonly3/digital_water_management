import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, borderRadius } from '../constants/theme';

const highlightConfig = {
  danger: { bg: colors.dangerLight, icon: 'alert-circle' as const, iconColor: colors.danger },
  success: { bg: colors.successLight, icon: 'checkmark-circle' as const, iconColor: colors.success },
  warning: { bg: colors.warningLight, icon: 'warning' as const, iconColor: colors.warning },
  default: { bg: colors.overlay, icon: 'information-circle' as const, iconColor: colors.primary },
};

export function StatBox({
  label,
  value,
  highlight,
  icon,
}: {
  label: string;
  value: string;
  highlight?: 'danger' | 'success' | 'warning';
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const config = highlight ? highlightConfig[highlight] : highlightConfig.default;
  const usedIcon = icon || config.icon;

  return (
    <View style={[styles.box, { backgroundColor: config.bg }]}>
      <Ionicons name={usedIcon} size={18} color={config.iconColor} style={styles.icon} />
      <Text style={styles.value}>{value}</Text>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flex: 1,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginHorizontal: 4,
    alignItems: 'center',
  },
  icon: {
    marginBottom: spacing.xs,
  },
  label: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
    textAlign: 'center',
  },
  value: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
  },
});
