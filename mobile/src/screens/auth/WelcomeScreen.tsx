import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useTranslation } from 'react-i18next';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { AuthStackParamList } from '../../navigation/types';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { FadeInView } from '../../components/FadeInView';
import { AnimatedWaterWave } from '../../components/AnimatedWaterWave';
import { LanguageSwitcher } from '../../components/LanguageSwitcher';
import { colors, spacing, typography, borderRadius } from '../../constants/theme';

type Props = {
  navigation: NativeStackNavigationProp<AuthStackParamList, 'Welcome'>;
};

export function WelcomeScreen({ navigation }: Props) {
  const { t } = useTranslation();

  const features = [
    { icon: 'water' as const, title: t('feature1Title'), desc: t('feature1Desc') },
    { icon: 'document-text' as const, title: t('feature2Title'), desc: t('feature2Desc') },
    { icon: 'flash' as const, title: t('feature3Title'), desc: t('feature3Desc') },
    { icon: 'notifications' as const, title: t('feature4Title'), desc: t('feature4Desc') },
  ];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} bounces={false}>
      <LinearGradient
        colors={[colors.primaryDeep, colors.primaryDark, colors.primary, colors.primaryLight]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1.2 }}
        style={styles.hero}
      >
        <AnimatedWaterWave color="rgba(255,255,255,0.06)" />
        <FadeInView delay={200}>
          <View style={styles.heroIconWrap}>
            <LinearGradient
              colors={['rgba(255,255,255,0.3)', 'rgba(255,255,255,0.1)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.heroIconGlow}
            >
              <Ionicons name="water" size={44} color="#fff" />
            </LinearGradient>
          </View>
        </FadeInView>
        <FadeInView delay={400}>
          <Text style={styles.heroTitle}>{t('welcomeTitle')}</Text>
          <Text style={styles.heroSubtitle}>{t('welcomeSubtitle')}</Text>
          <View style={styles.heroTagRow}>
            <View style={styles.heroTag}>
              <Ionicons name="water" size={10} color="rgba(255,255,255,0.9)" />
              <Text style={styles.heroTagText}>{t('heroTagBilling')}</Text>
            </View>
            <View style={styles.heroTag}>
              <Ionicons name="pulse" size={10} color="rgba(255,255,255,0.9)" />
              <Text style={styles.heroTagText}>{t('heroTagMonitoring')}</Text>
            </View>
            <View style={styles.heroTag}>
              <Ionicons name="flash" size={10} color="rgba(255,255,255,0.9)" />
              <Text style={styles.heroTagText}>{t('heroTagControl')}</Text>
            </View>
          </View>
        </FadeInView>
        <FadeInView delay={600}>
          <View style={styles.heroStats}>
            {[
              { value: '24/7', label: t('statMonitoring') },
              { value: 'IoT', label: t('statEsp32') },
              { value: 'Auto', label: t('statValve') },
            ].map((stat, i) => (
              <React.Fragment key={stat.label}>
                {i > 0 && <View style={styles.heroStatDivider} />}
                <View style={styles.heroStat}>
                  <Text style={styles.heroStatValue}>{stat.value}</Text>
                  <Text style={styles.heroStatLabel}>{stat.label}</Text>
                </View>
              </React.Fragment>
            ))}
          </View>
        </FadeInView>
        <FadeInView delay={800}>
          <LanguageSwitcher />
        </FadeInView>
      </LinearGradient>

      <View style={styles.body}>
        <FadeInView delay={800}>
          <Card variant="elevated" style={styles.featureCard}>
            <View style={styles.featureCardHeader}>
              <LinearGradient
                colors={[colors.primary, colors.primaryLight]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.featureCardIcon}
              >
                <Ionicons name="sparkles" size={20} color="#fff" />
              </LinearGradient>
              <Text style={styles.cardTitle}>{t('featureCardTitle')}</Text>
            </View>
            <View style={styles.featuresGrid}>
              {features.map((f) => (
                <View key={f.title} style={styles.featureItem}>
                  <View style={styles.featureIconWrap}>
                    <Ionicons name={f.icon} size={20} color={colors.primary} />
                  </View>
                  <View style={styles.featureTextWrap}>
                    <Text style={styles.featureTitle}>{f.title}</Text>
                    <Text style={styles.featureDesc}>{f.desc}</Text>
                  </View>
                </View>
              ))}
            </View>
          </Card>
        </FadeInView>

        <FadeInView delay={1000}>
          <Text style={styles.prompt}>
            {t('promptText')}
          </Text>
        </FadeInView>

        <FadeInView delay={1100}>
          <Button
            title={t('signIn')}
            onPress={() => navigation.navigate('Login')}
            fullWidth
            icon="log-in"
            size="lg"
          />
        </FadeInView>
        <FadeInView delay={1200}>
          <Button
            title={t('createAccount')}
            variant="outline"
            onPress={() => navigation.navigate('Register')}
            fullWidth
            icon="person-add"
            size="lg"
          />
        </FadeInView>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: spacing.xxl },
  hero: {
    paddingTop: 70,
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    borderBottomLeftRadius: borderRadius.xxl,
    borderBottomRightRadius: borderRadius.xxl,
    overflow: 'hidden',
  },
  heroIconWrap: { marginBottom: spacing.md },
  heroIconGlow: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  heroTitle: {
    ...typography.h1,
    color: '#fff',
    letterSpacing: 1,
  },
  heroSubtitle: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.85)',
  },
  heroTagRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
    marginBottom: spacing.lg,
  },
  heroTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  heroTagText: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 11,
    fontWeight: '600',
  },
  heroStats: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  heroStat: { flex: 1, alignItems: 'center' },
  heroStatDivider: { width: 1, height: 30, backgroundColor: 'rgba(255,255,255,0.2)' },
  heroStatValue: { ...typography.h3, color: '#fff' },
  heroStatLabel: { fontSize: 11, color: 'rgba(255,255,255,0.7)', marginTop: 2 },
  body: { padding: spacing.lg, gap: spacing.xs },
  featureCard: { padding: spacing.lg },
  featureCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  featureCardIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  cardTitle: { ...typography.h3, color: colors.text, flex: 1 },
  featuresGrid: { gap: spacing.md },
  featureItem: { flexDirection: 'row', alignItems: 'center' },
  featureIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  featureTextWrap: { flex: 1 },
  featureTitle: { ...typography.bodyBold, color: colors.text },
  featureDesc: { ...typography.caption, color: colors.textSecondary, marginTop: 1 },
  prompt: {
    textAlign: 'center',
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    marginVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
});
