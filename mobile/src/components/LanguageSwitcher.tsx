import React from 'react';
import { TouchableOpacity, Text, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { languages, type Language, changeLanguage } from '../i18n';
import { colors, spacing, borderRadius } from '../constants/theme';

export function LanguageSwitcher() {
  const { i18n } = useTranslation();
  const current = i18n.language as Language;

  return (
    <View style={styles.row}>
      {languages.map((lang) => {
        const active = lang.code === current;
        return (
          <TouchableOpacity
            key={lang.code}
            style={[styles.btn, active && styles.btnActive]}
            onPress={() => changeLanguage(lang.code)}
            activeOpacity={0.7}
          >
            <Text style={[styles.btnText, active && styles.btnTextActive]}>
              {lang.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  btn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: borderRadius.md,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  btnActive: {
    backgroundColor: 'rgba(255,255,255,0.3)',
  },
  btnText: {
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.7)',
  },
  btnTextActive: {
    color: '#fff',
  },
});
