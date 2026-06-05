import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../../context/AuthContext';
import { subscribeToUser } from '../../services/userService';
import type { WaterUser } from '../../types';
import { Card } from '../../components/Card';
import { FadeInView } from '../../components/FadeInView';
import { colors, spacing, typography, borderRadius } from '../../constants/theme';
import { formatCurrency, formatLiters, formatMonthKey, getCurrentMonthKey, litersToJerrycans, formatJerrycans } from '../../utils/format';
import { buildMonthlyReport } from '../../utils/reports';

export function ReportScreen() {
  const { customerId } = useAuth();
  const [user, setUser] = useState<WaterUser | null>(null);
  const [loading, setLoading] = useState(true);
  const month = getCurrentMonthKey();
  const monthLabel = formatMonthKey(month);
  const { t } = useTranslation();

  useEffect(() => {
    if (!customerId) return;
    setLoading(true);
    const unsub = subscribeToUser(customerId, (u) => {
      setUser(u);
      setLoading(false);
    });
    return unsub;
  }, [customerId]);

  const report = user ? buildMonthlyReport(user, month) : null;

  if (loading) {
    return (
      <View style={styles.center}>
        <Ionicons name="water" size={32} color={colors.primary} />
      </View>
    );
  }

  if (!report) {
    return (
      <View style={styles.center}>
        <LinearGradient colors={[colors.primary, colors.primaryLight]} style={styles.emptyIcon}>
          <Ionicons name="bar-chart" size={32} color="#fff" />
        </LinearGradient>
        <Text style={styles.emptyTitle}>{t('noDataYet')}</Text>
        <Text style={styles.emptyText}>{t('usageDataWillAppear', { month })}</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <FadeInView delay={200}>
        <LinearGradient colors={[colors.primaryDark, colors.primary]} style={styles.header}>
          <View style={styles.headerRow}>
            <View style={styles.headerIcon}>
              <Ionicons name="bar-chart" size={24} color="#fff" />
            </View>
            <View>
              <Text style={styles.headerTitle}>{t('monthlyReport')}</Text>
              <Text style={styles.headerSub}>{monthLabel}</Text>
            </View>
          </View>
          <View style={styles.headerAppRow}>
            <Ionicons name="water" size={10} color="rgba(255,255,255,0.5)" />
            <Text style={styles.headerAppName}>Smart Water Monitoring Application</Text>
          </View>
        </LinearGradient>
      </FadeInView>

      <View style={styles.summaryRow}>
        <FadeInView delay={300} style={{ flex: 1 }}>
          <Card variant="elevated" style={styles.summaryCard}>
            <LinearGradient colors={[colors.primary, colors.primaryLight]} style={styles.summaryIcon}>
              <Ionicons name="water" size={20} color="#fff" />
            </LinearGradient>
            <Text style={styles.summaryValue}>{formatJerrycans(litersToJerrycans(report.totalLiters))}</Text>
            <Text style={styles.summaryLabel}>{t('totalUsage')}</Text>
          </Card>
        </FadeInView>
        <FadeInView delay={400} style={{ flex: 1 }}>
          <Card variant="elevated" style={styles.summaryCard}>
            <LinearGradient colors={[colors.secondary, colors.secondaryLight]} style={styles.summaryIcon}>
              <Ionicons name="cash" size={20} color="#fff" />
            </LinearGradient>
            <Text style={styles.summaryValue}>{formatCurrency(report.totalCost)}</Text>
            <Text style={styles.summaryLabel}>{t('totalCost')}</Text>
          </Card>
        </FadeInView>
      </View>

      <FadeInView delay={500}>
        <View style={styles.statsRow}>
          <View style={styles.statItem}>
            <Ionicons name="trending-up" size={18} color={colors.success} />
            <Text style={styles.statLabel}>{t('highest')}</Text>
            <Text style={styles.statValue}>{formatJerrycans(litersToJerrycans(report.highestDay.liters))}</Text>
            <Text style={styles.statDay}>{report.highestDay.day}</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Ionicons name="trending-down" size={18} color={colors.warning} />
            <Text style={styles.statLabel}>{t('lowest')}</Text>
            <Text style={styles.statValue}>{formatJerrycans(litersToJerrycans(report.lowestDay.liters))}</Text>
            <Text style={styles.statDay}>{report.lowestDay.day}</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Ionicons name="pulse" size={18} color={colors.primary} />
            <Text style={styles.statLabel}>{t('average')}</Text>
            <Text style={styles.statValue}>{formatJerrycans(litersToJerrycans(report.averageLiters))}</Text>
            <Text style={styles.statDay}>{t('perDay')}</Text>
          </View>
        </View>
      </FadeInView>

      <FadeInView delay={560}>
        <Card variant="flat" style={styles.summaryStrip}>
          <View style={styles.summaryStripItem}>
            <Ionicons name="flash" size={18} color={colors.warning} />
            <View>
              <Text style={styles.summaryStripLabel}>{t('peakUsageDay')}</Text>
              <Text style={styles.summaryStripValue}>{report.highestDay.day} at {formatJerrycans(litersToJerrycans(report.highestDay.liters))}</Text>
            </View>
          </View>
          <View style={styles.summaryStripDivider} />
          <View style={styles.summaryStripItem}>
            <Ionicons name="wallet" size={18} color={colors.primary} />
            <View>
              <Text style={styles.summaryStripLabel}>{t('rateApplied')}</Text>
              <Text style={styles.summaryStripValue}>
                {formatCurrency(report.totalCost / Math.max(report.totalLiters, 1))} / L
              </Text>
            </View>
          </View>
        </Card>
      </FadeInView>

      <FadeInView delay={600}>
        <Text style={styles.sectionTitle}>{t('dailyBreakdown')}</Text>
      </FadeInView>

      {report.dailyBreakdown.map((d, idx) => {
        const pct = report.highestDay.liters > 0 ? (d.liters / report.highestDay.liters) * 100 : 0;
        return (
          <FadeInView key={d.day} delay={700 + idx * 40}>
            <View style={styles.dayRow}>
              <Text style={styles.dayLabel}>{d.day}</Text>
              <View style={styles.barBg}>
                <LinearGradient
                  colors={[colors.primary, colors.primaryLight]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[styles.barFill, { width: `${Math.min(100, pct)}%` }]}
                />
              </View>
              <Text style={styles.dayVal}>{formatJerrycans(litersToJerrycans(d.liters))}</Text>
            </View>
          </FadeInView>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: spacing.xl },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  emptyTitle: { ...typography.h3, color: colors.text },
  emptyText: { ...typography.body, color: colors.textSecondary, marginTop: spacing.xs },
  header: { marginHorizontal: spacing.md, marginTop: spacing.md, padding: spacing.lg, borderRadius: borderRadius.lg, marginBottom: spacing.md },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  headerIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  headerTitle: { ...typography.h2, color: '#fff' },
  headerSub: { fontSize: 14, color: 'rgba(255,255,255,0.8)' },
  headerAppRow: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)', gap: 4 },
  headerAppName: { fontSize: 10, color: 'rgba(255,255,255,0.5)', fontWeight: '500' },
  summaryRow: { flexDirection: 'row', gap: spacing.sm, marginHorizontal: spacing.md, marginBottom: spacing.md },
  summaryCard: { flex: 1, alignItems: 'center', paddingVertical: spacing.lg },
  summaryIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  summaryValue: { ...typography.h2, color: colors.primary },
  summaryLabel: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  statsRow: {
    flexDirection: 'row', backgroundColor: colors.surface, borderRadius: borderRadius.lg,
    padding: spacing.md, marginHorizontal: spacing.md, marginBottom: spacing.lg,
    borderWidth: 1, borderColor: colors.border,
  },
  statItem: { flex: 1, alignItems: 'center' },
  statDivider: { width: 1, backgroundColor: colors.border },
  statLabel: { ...typography.small, color: colors.textSecondary, marginTop: 4 },
  statValue: { ...typography.bodyBold, color: colors.text, marginTop: 2 },
  statDay: { ...typography.small, color: colors.textLight },
  summaryStrip: { marginHorizontal: spacing.md, marginBottom: spacing.md, flexDirection: 'row', alignItems: 'center' },
  summaryStripItem: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  summaryStripDivider: { width: 1, backgroundColor: colors.border, alignSelf: 'stretch', marginHorizontal: spacing.sm },
  summaryStripLabel: { ...typography.small, color: colors.textSecondary },
  summaryStripValue: { ...typography.caption, color: colors.text, fontWeight: '700', marginTop: 2, maxWidth: 120 },
  sectionTitle: { ...typography.h3, color: colors.text, marginBottom: spacing.md, marginHorizontal: spacing.md },
  dayRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10, marginHorizontal: spacing.md },
  dayLabel: { width: 44, fontSize: 11, color: colors.textSecondary, fontWeight: '600' },
  barBg: { flex: 1, height: 12, backgroundColor: colors.border, borderRadius: 6, marginHorizontal: spacing.sm, overflow: 'hidden' },
  barFill: { height: 12, borderRadius: 6 },
  dayVal: { width: 64, fontSize: 12, textAlign: 'right', color: colors.text, fontWeight: '600' },
});
