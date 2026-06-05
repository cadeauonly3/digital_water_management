import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, Dimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../../context/AuthContext';
import { Card } from '../../components/Card';
import { FadeInView } from '../../components/FadeInView';
import { getDailyStats, getWeeklyStats, getMonthlyStats, getYearlyStats, getUsageComparison, getPredictions } from '../../services/statisticsService';
import { colors, spacing, typography, borderRadius } from '../../constants/theme';
import { formatLiters, formatCurrency } from '../../utils/format';
import { useTranslation } from 'react-i18next';
import type { UsageStat, UsageComparison, WaterPredictions } from '../../types';

type Period = 'daily' | 'weekly' | 'monthly' | 'yearly';

export function WaterStatisticsScreen() {
  const { t } = useTranslation();
  const { customerId } = useAuth();
  const [activePeriod, setActivePeriod] = useState<Period>('daily');
  const [stats, setStats] = useState<UsageStat[]>([]);
  const [comparison, setComparison] = useState<UsageComparison | null>(null);
  const [predictions, setPredictions] = useState<WaterPredictions | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadStats = async (period: Period) => {
    try {
      let result: UsageStat[];
      switch (period) {
        case 'daily':
          result = await getDailyStats();
          break;
        case 'weekly':
          result = await getWeeklyStats();
          break;
        case 'monthly':
          result = await getMonthlyStats();
          break;
        case 'yearly':
          result = await getYearlyStats();
          break;
        default:
          result = [];
      }
      setStats(result);
    } catch (error) {
      console.error('Failed to load stats:', error);
      setStats([]);
    }
  };

  const loadAll = async () => {
    try {
      const [cmp, pred] = await Promise.all([
        getUsageComparison(),
        getPredictions(),
      ]);
      setComparison(cmp);
      setPredictions(pred);
    } catch (error) {
      console.error('Failed to load comparisons/predictions:', error);
    }
  };

  useEffect(() => {
    if (!customerId) return;
    void loadStats(activePeriod);
    void loadAll();
  }, [customerId]);

  useEffect(() => {
    if (!customerId) return;
    void loadStats(activePeriod);
  }, [activePeriod]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadStats(activePeriod);
    await loadAll();
    setRefreshing(false);
  };

  const periods: { key: Period; label: string }[] = [
    { key: 'daily', label: t('daily') },
    { key: 'weekly', label: t('weekly') },
    { key: 'monthly', label: t('monthly') },
    { key: 'yearly', label: t('yearly') },
  ];

  const maxLiters = stats.length > 0 ? Math.max(...stats.map(s => s.liters || s.totalLiters || 0)) : 0;

  const renderChangeBadge = (change: number) => {
    const isUp = change > 0;
    const isDown = change < 0;
    const color = isUp ? colors.danger : isDown ? colors.success : colors.textSecondary;
    const icon = isUp ? 'trending-up' : isDown ? 'trending-down' : 'remove';
    return (
      <View style={[styles.changeBadge, { backgroundColor: color + '20' }]}>
        <Ionicons name={icon} size={14} color={color} />
        <Text style={[styles.changeText, { color }]}>
          {isUp ? '+' : ''}{change.toFixed(1)}%
        </Text>
      </View>
    );
  };

  const getComparisonData = () => {
    if (!comparison) return null;
    switch (activePeriod) {
      case 'daily': return comparison.daily;
      case 'weekly': return comparison.weekly;
      case 'monthly': return comparison.monthly;
      case 'yearly': return comparison.yearly;
      default: return comparison.monthly;
    }
  };

  const compData = getComparisonData();

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
    >
      <LinearGradient colors={[colors.primaryDeep, colors.primaryDark, colors.primary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.header}>
        <View style={styles.headerRow}>
          <View style={styles.headerIcon}>
            <Ionicons name="stats-chart" size={26} color="#fff" />
          </View>
          <View>
            <Text style={styles.headerTitle}>{t('waterStatistics')}</Text>
            <Text style={styles.headerSub}>{t('usageAnalysis')}</Text>
          </View>
        </View>
      </LinearGradient>

      <View style={styles.periodRow}>
        {periods.map(p => (
          <FadeInView key={p.key} delay={100 + periods.indexOf(p) * 50}>
            <LinearGradient
              colors={activePeriod === p.key ? [colors.primary, colors.primaryLight] : [colors.surface, colors.surface]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.periodBtn, activePeriod !== p.key && styles.periodBtnInactive]}
            >
              <Text
                style={[styles.periodText, { color: activePeriod === p.key ? '#fff' : colors.textSecondary }]}
                onPress={() => setActivePeriod(p.key)}
              >
                {p.label}
              </Text>
            </LinearGradient>
          </FadeInView>
        ))}
      </View>

      {compData && (
        <FadeInView delay={200}>
          <Card variant="elevated" style={styles.compareCard}>
            <View style={styles.compareHeader}>
              <Ionicons name="git-compare" size={18} color={colors.primary} />
              <Text style={styles.compareTitle}>{t('comparison')}</Text>
            </View>
            <View style={styles.compareRow}>
              <View style={styles.compareItem}>
                <Text style={styles.compareLabel}>{t('current')}</Text>
                <Text style={styles.compareValue}>{formatLiters(compData.current)}</Text>
              </View>
              <Ionicons name="arrow-forward" size={20} color={colors.textLight} />
              <View style={styles.compareItem}>
                <Text style={styles.compareLabel}>{t('previous')}</Text>
                <Text style={styles.compareValue}>{formatLiters(compData.previous)}</Text>
              </View>
              <View style={styles.compareDivider} />
              <View style={styles.compareItem}>
                <Text style={styles.compareLabel}>{t('change')}</Text>
                {renderChangeBadge(compData.change)}
              </View>
            </View>
          </Card>
        </FadeInView>
      )}

      <FadeInView delay={300}>
        <Card variant="elevated" style={styles.chartCard}>
          <Text style={styles.sectionTitle}>
            {activePeriod.charAt(0).toUpperCase() + activePeriod.slice(1)} Usage
          </Text>
          {stats.length === 0 ? (
            <View style={styles.noData}>
              <Ionicons name="bar-chart-outline" size={40} color={colors.textLight} />
              <Text style={styles.noDataText}>{t('noDataForPeriod')}</Text>
            </View>
          ) : (
            stats.map((s, i) => {
              const val = s.liters || s.totalLiters || 0;
              const pct = maxLiters > 0 ? (val / maxLiters) * 100 : 0;
              const label = s.day || s.week || s.month || s.year || '';
              return (
                <View key={label || i} style={styles.barRow}>
                  <Text style={styles.barLabel}>
                    {label.replace('day', 'Day ').replace('Week ', 'W')}
                  </Text>
                  <View style={styles.barBg}>
                    <LinearGradient
                      colors={[colors.primary, colors.primaryLight]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={[styles.barFill, { width: `${Math.min(100, pct)}%` }]}
                    />
                  </View>
                  <Text style={styles.barValue}>{formatLiters(val)}</Text>
                </View>
              );
            })
          )}
        </Card>
      </FadeInView>

      {predictions && (
        <FadeInView delay={400}>
          <Card variant="elevated" style={styles.predictionCard}>
            <View style={styles.predictionHeader}>
              <Ionicons name="analytics" size={18} color={colors.secondary} />
              <Text style={styles.sectionTitle}>{t('predictions')}</Text>
            </View>
            {predictions.basedOnMonths > 0 ? (
              <View style={styles.predictionGrid}>
                <View style={styles.predictionItem}>
                  <LinearGradient colors={[colors.secondary, colors.secondaryLight]} style={styles.predictionIcon}>
                    <Ionicons name="today" size={18} color="#fff" />
                  </LinearGradient>
                  <Text style={styles.predictionValue}>{formatLiters(predictions.predictedNextDay)}</Text>
                  <Text style={styles.predictionLabel}>{t('nextDay')}</Text>
                </View>
                <View style={styles.predictionItem}>
                  <LinearGradient colors={[colors.primary, colors.primaryLight]} style={styles.predictionIcon}>
                    <Ionicons name="calendar" size={18} color="#fff" />
                  </LinearGradient>
                  <Text style={styles.predictionValue}>{formatLiters(predictions.predictedNextMonth)}</Text>
                  <Text style={styles.predictionLabel}>{t('nextMonth')}</Text>
                </View>
                <View style={styles.predictionItem}>
                  <LinearGradient colors={[colors.accent, colors.accentLight]} style={styles.predictionIcon}>
                    <Ionicons name="calendar-outline" size={18} color="#fff" />
                  </LinearGradient>
                  <Text style={styles.predictionValue}>{formatLiters(predictions.predictedNextYear)}</Text>
                  <Text style={styles.predictionLabel}>{t('nextYear')}</Text>
                </View>
              </View>
            ) : (
              <Text style={styles.noDataText}>{t('needMoreData')}</Text>
            )}
          </Card>
        </FadeInView>
      )}

      {comparison && (
        <FadeInView delay={500}>
          <Card variant="elevated" style={styles.allComparisons}>
            <View style={styles.compHeader}>
              <Ionicons name="analytics" size={18} color={colors.primary} />
              <Text style={styles.sectionTitle}>{t('allComparisons')}</Text>
            </View>
            {(['daily', 'weekly', 'monthly', 'yearly'] as Period[]).map(period => {
              const data = comparison[period as keyof UsageComparison] as { current: number; previous: number; change: number };
              return (
                <View key={period} style={styles.compRow}>
                  <Text style={styles.compLabel}>{period.charAt(0).toUpperCase() + period.slice(1)}</Text>
                  <Text style={styles.compCurrent}>{formatLiters(data.current)}</Text>
                  <Text style={styles.compArrow}>vs</Text>
                  <Text style={styles.compPrev}>{formatLiters(data.previous)}</Text>
                  {renderChangeBadge(data.change)}
                </View>
              );
            })}
          </Card>
        </FadeInView>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: spacing.xl },
  header: { paddingTop: 40, paddingBottom: spacing.lg, paddingHorizontal: spacing.lg, borderBottomLeftRadius: borderRadius.xxl, borderBottomRightRadius: borderRadius.xxl },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  headerIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  headerTitle: { ...typography.h2, color: '#fff' },
  headerSub: { fontSize: 14, color: 'rgba(255,255,255,0.8)', marginTop: 2 },
  periodRow: { flexDirection: 'row', padding: spacing.md, gap: spacing.sm },
  periodBtn: { flex: 1, paddingVertical: 10, borderRadius: borderRadius.md, alignItems: 'center' },
  periodBtnInactive: { borderWidth: 1, borderColor: colors.border },
  periodText: { fontSize: 13, fontWeight: '700' },
  compareCard: { marginHorizontal: spacing.md, padding: spacing.md, marginBottom: spacing.sm },
  compareHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
  compareTitle: { ...typography.bodyBold, color: colors.text, flex: 1 },
  compareRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  compareItem: { alignItems: 'center' },
  compareLabel: { ...typography.small, color: colors.textSecondary },
  compareValue: { ...typography.bodyBold, color: colors.text, marginTop: 2 },
  compareDivider: { width: 1, height: 40, backgroundColor: colors.border, marginHorizontal: spacing.sm },
  changeBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: borderRadius.full, marginTop: 4 },
  changeText: { fontSize: 12, fontWeight: '700' },
  chartCard: { marginHorizontal: spacing.md, padding: spacing.md, marginBottom: spacing.sm },
  sectionTitle: { ...typography.h3, color: colors.text, marginBottom: spacing.md },
  noData: { alignItems: 'center', paddingVertical: spacing.xl },
  noDataText: { ...typography.body, color: colors.textLight, marginTop: spacing.sm },
  barRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  barLabel: { width: 44, fontSize: 11, color: colors.textSecondary, fontWeight: '600' },
  barBg: { flex: 1, height: 16, backgroundColor: colors.border, borderRadius: 8, marginHorizontal: spacing.sm, overflow: 'hidden' },
  barFill: { height: 16, borderRadius: 8 },
  barValue: { width: 60, fontSize: 11, textAlign: 'right', color: colors.text, fontWeight: '600' },
  predictionCard: { marginHorizontal: spacing.md, padding: spacing.md, marginBottom: spacing.sm },
  predictionHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  predictionGrid: { flexDirection: 'row', gap: spacing.sm },
  predictionItem: { flex: 1, alignItems: 'center', backgroundColor: colors.surfaceElevated, borderRadius: borderRadius.md, padding: spacing.md },
  predictionIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  predictionValue: { ...typography.bodyBold, color: colors.text },
  predictionLabel: { ...typography.small, color: colors.textSecondary, marginTop: 2 },
  allComparisons: { marginHorizontal: spacing.md, padding: spacing.md, marginBottom: spacing.sm },
  compHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
  compRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm, gap: spacing.sm },
  compLabel: { width: 60, ...typography.caption, color: colors.textSecondary },
  compCurrent: { ...typography.caption, color: colors.text, fontWeight: '600', flex: 1, textAlign: 'right' },
  compArrow: { ...typography.small, color: colors.textLight, marginHorizontal: 4 },
  compPrev: { ...typography.caption, color: colors.textSecondary, flex: 1 },
});
