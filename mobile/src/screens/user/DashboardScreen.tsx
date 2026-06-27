import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { Card } from '../../components/Card';
import { CircularGauge } from '../../components/CircularGauge';
import { FadeInView } from '../../components/FadeInView';
import { StatBox } from '../../components/StatBox';
import type { UserTabParamList } from '../../navigation/types';
import { getUnreadCount, subscribeToNotifications } from '../../services/notificationService';
import { subscribeToUser } from '../../services/userService';
import { getDeviceById } from '../../services/deviceService';
import { getWaterBalance } from '../../services/prepaidService';
import { getDailyStats } from '../../services/statisticsService';
import { borderRadius, colors, spacing, typography } from '../../constants/theme';
import { formatCurrency, formatLiters, formatMonthKey, getCurrentMonthKey, litersToJerrycans, formatJerrycans, safeFormatTime } from '../../utils/format';
import { buildMonthlyReport } from '../../utils/reports';
import type { NotificationItem, WaterUser, DeviceStatus, UsageStat, WaterBalance } from '../../types';

type Props = {
  navigation: BottomTabNavigationProp<UserTabParamList, 'Home'>;
};

export function DashboardScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const { authWarning, customerId, waterUser: initial } = useAuth();
  const [user, setUser] = useState<WaterUser | null>(initial);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [deviceDetails, setDeviceDetails] = useState<Record<string, DeviceStatus>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [waterBalance, setWaterBalance] = useState<WaterBalance | null>(null);
  const [dailyStats, setDailyStats] = useState<UsageStat[]>([]);
  const prevDispensedLiters = useRef<Record<string, number>>({});

  const loadDeviceDetails = async (tapIds: string[]) => {
    const details: Record<string, DeviceStatus> = {};
    for (const id of tapIds) {
      try {
        details[id] = await getDeviceById(id);
      } catch (error) {
        console.error(`Failed to load device ${id}:`, error);
      }
    }
    setDeviceDetails(details);
  };

  useEffect(() => {
    if (!customerId) return;
    const unsubUser = subscribeToUser(customerId, (updatedUser) => {
      setUser(updatedUser);
      if (updatedUser?.tapIds) {
        void loadDeviceDetails(updatedUser.tapIds);
      }
    });
    const unsubNotif = subscribeToNotifications(customerId, setNotifications);
    const balInterval = setInterval(async () => {
      try { setWaterBalance(await getWaterBalance()); } catch {}
    }, 15000);
    const statsInterval = setInterval(async () => {
      try { setDailyStats(await getDailyStats()); } catch {}
    }, 30000);
    void getWaterBalance().then(setWaterBalance).catch(() => {});
    void getDailyStats().then(setDailyStats).catch(() => {});
    return () => {
      unsubUser();
      unsubNotif();
      clearInterval(balInterval);
      clearInterval(statsInterval);
    };
  }, [customerId]);

  useEffect(() => {
    for (const [id, detail] of Object.entries(deviceDetails)) {
      const prev = prevDispensedLiters.current[id];
      const curr = detail.dispensedLiters ?? 0;
      if (prev !== undefined && curr > prev && curr - prev >= 20) {
        Alert.alert('Water dispensed', `1 jerrycan (20L) has been fetched from ${detail.tapName || id}.`);
      }
      prevDispensedLiters.current[id] = curr;
    }
  }, [deviceDetails]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 1000);
  }, []);

  const month = getCurrentMonthKey();
  const monthLabel = formatMonthKey(month);
  const report = user ? buildMonthlyReport(user, month) : null;
  const bill = user?.monthlyBill ?? report?.totalCost ?? 0;
  const unread = getUnreadCount(notifications);
  const usagePct = Math.min(100, ((user?.totalLiters ?? 0) / 5000) * 100);
  const highestDay = report?.highestDay.liters
    ? `${report.highestDay.day} • ${formatLiters(report.highestDay.liters)}`
    : 'No peak day yet';
  const tapIds = user?.tapIds ?? [];
  const firstDevice = tapIds.length > 0 ? deviceDetails[tapIds[0]] : null;
  const cs = firstDevice?.controlState;
  const realValve = cs?.valveStatus ?? user?.valveStatus;
  const valveReason = cs?.reason ?? '';
  const valveClosed = realValve === 'CLOSED' || valveReason === 'payment_required' || valveReason === 'allowance_reached';

  const bonusLiters = waterBalance?.balanceLiters ?? 0;
  const bonusJerrycans = litersToJerrycans(bonusLiters);
  const totalPurchased = waterBalance?.totalPurchasedLiters ?? 0;
  const consumedBonus = Math.max(0, totalPurchased - bonusLiters);
  const dailyAvg = dailyStats.length > 0
    ? dailyStats.reduce((s, d) => s + (d.liters || d.totalLiters || 0), 0) / dailyStats.length
    : (report?.averageLiters ?? 0);
  const daysRemaining = dailyAvg > 0 ? Math.floor(bonusLiters / dailyAvg) : 0;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
    >
      <LinearGradient
        colors={[colors.primaryDeep, colors.primaryDark, colors.primary]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.header}
      >
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.greeting}>{t('hello')}, {user?.name ?? t('customer')}</Text>
            <View style={styles.idRow}>
              <Ionicons name="finger-print" size={12} color="rgba(255,255,255,0.7)" />
              <Text style={styles.id}>{customerId}</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.bellWrap} onPress={() => navigation.navigate('Notifications')}>
            <Ionicons name="notifications" size={22} color="#fff" />
            {unread > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{unread > 9 ? '9+' : unread}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
        <View style={styles.headerBottom}>
          <View style={styles.headerAppBadge}>
            <Ionicons name="water" size={10} color="rgba(255,255,255,0.8)" />
            <Text style={styles.headerAppName}>{t('appName')}</Text>
          </View>
          <Text style={styles.headerMonth}>{monthLabel}</Text>
        </View>
      </LinearGradient>

      <View style={styles.body}>
        {authWarning && (
          <FadeInView delay={120}>
            <Card variant="flat" style={styles.warningBanner}>
              <Ionicons name="cloud-offline" size={18} color={colors.warning} />
              <Text style={styles.warningBannerText}>{authWarning}</Text>
            </Card>
          </FadeInView>
        )}

        <FadeInView delay={200}>
          <Card variant="elevated" style={styles.usageCard}>
            <View style={styles.gaugeRow}>
              <CircularGauge percentage={usagePct} size={140} strokeWidth={12} color={colors.primary}>
                <Ionicons name="water" size={32} color={colors.primary} />
                <Text style={styles.gaugeValue}>{formatJerrycans(litersToJerrycans(user?.totalLiters ?? 0))}</Text>
              </CircularGauge>
              <View style={styles.usageMeta}>
                <Text style={styles.section}>{t('liveUsage')}</Text>
                <Text style={styles.usageTotal}>{formatJerrycans(litersToJerrycans(user?.totalLiters ?? 0))}</Text>
                <Text style={styles.muted}>{t('totalThisPeriod')}</Text>
                <View style={styles.usageBar}>
                  <View style={[styles.usageFill, { width: `${usagePct}%` }]} />
                </View>
                <Text style={styles.usageTarget}>{t('target')}: 250 {t('jerrycans')}</Text>
              </View>
            </View>
          </Card>
        </FadeInView>

        <View style={styles.row}>
          <FadeInView delay={350} style={{ flex: 1 }}>
            <StatBox
              label={t('currentBill')}
              value={formatCurrency(bill)}
              highlight={user?.paymentStatus === 'UNPAID' ? 'danger' : 'success'}
              icon={user?.paymentStatus === 'UNPAID' ? 'alert-circle' : 'checkmark-circle'}
            />
          </FadeInView>
          <FadeInView delay={450} style={{ flex: 1 }}>
            <StatBox
              label={t('payment')}
              value={user?.paymentStatus ?? '-'}
              highlight={user?.paymentStatus === 'PAID' ? 'success' : 'danger'}
            />
          </FadeInView>
        </View>

        <View style={styles.row}>
          <FadeInView delay={550} style={{ flex: 1 }}>
            <StatBox
              label={t('valve')}
              value={user?.valveStatus ?? '-'}
              icon={user?.valveStatus === 'OPEN' ? 'lock-open' : 'lock-closed'}
              highlight={user?.valveStatus === 'OPEN' ? 'success' : 'warning'}
            />
          </FadeInView>
          <FadeInView delay={650} style={{ flex: 1 }}>
            <StatBox label={t('rate')} value={`FRW ${user?.pricePerLiter ?? 50} / L`} icon="pricetag" />
          </FadeInView>
        </View>

        {waterBalance && (
          <FadeInView delay={680}>
            <Card variant="elevated" style={styles.bonusCard}>
              <View style={styles.bonusHeader}>
                <View style={styles.bonusIconWrap}>
                  <Ionicons name="gift" size={20} color={colors.primary} />
                </View>
                <Text style={styles.section}>Water Bonus</Text>
              </View>
              <View style={styles.bonusGrid}>
                <View style={styles.bonusMetric}>
                  <Text style={styles.bonusValue}>{formatLiters(bonusLiters)}</Text>
                  <Text style={styles.bonusLabel}>Remaining</Text>
                </View>
                <View style={styles.bonusMetric}>
                  <Text style={styles.bonusValue}>{formatLiters(consumedBonus)}</Text>
                  <Text style={styles.bonusLabel}>Consumed</Text>
                </View>
                <View style={styles.bonusMetric}>
                  <Text style={styles.bonusValue}>{formatJerrycans(bonusJerrycans)}</Text>
                  <Text style={styles.bonusLabel}>Jerrycans left</Text>
                </View>
              </View>
              {dailyAvg > 0 && daysRemaining > 0 && (
                <View style={styles.bonusPrediction}>
                  <Ionicons name="analytics" size={16} color={colors.secondary} />
                  <Text style={styles.bonusPredictionText}>
                    ~{daysRemaining} day{daysRemaining !== 1 ? 's' : ''} remaining at current usage
                  </Text>
                </View>
              )}
              {dailyAvg > 0 && daysRemaining <= 0 && bonusLiters > 0 && (
                <View style={styles.bonusPrediction}>
                  <Ionicons name="alert-circle" size={16} color={colors.warning} />
                  <Text style={styles.bonusPredictionText}>
                    Bonus will run out today at current usage
                  </Text>
                </View>
              )}
              {bonusLiters > 0 && bonusLiters <= 100 && (
                <View style={styles.bonusLowWarning}>
                  <Ionicons name="warning" size={16} color={colors.warning} />
                  <Text style={styles.bonusLowText}>Low bonus — only {formatJerrycans(bonusJerrycans)} remaining</Text>
                </View>
              )}
            </Card>
          </FadeInView>
        )}

        <FadeInView delay={700}>
          <Card variant="elevated" style={styles.profileCard}>
            <View style={styles.profileHeader}>
              <View>
                <Text style={styles.section}>{t('serviceLocation')}</Text>
                <Text style={styles.profileTitle}>{user?.location || t('locationPending')}</Text>
                <Text style={styles.profileSub}>{t('house')}: {user?.houseNumber || t('notAssigned')}</Text>
              </View>
              <View style={[styles.devicePill, { backgroundColor: user?.deviceOnline ? colors.successLight : colors.warningLight }]}>
                <Ionicons
                  name={user?.deviceOnline ? 'radio' : 'cloud-offline'}
                  size={14}
                  color={user?.deviceOnline ? colors.successDark : colors.warning}
                />
                <Text style={[styles.devicePillText, { color: user?.deviceOnline ? colors.successDark : colors.warning }]}>
                  {user?.deviceOnline ? t('deviceOnline') : t('awaitingSync')}
                </Text>
              </View>
            </View>
            <View style={styles.profileGrid}>
              <View style={styles.profileMetric}>
                <Text style={styles.profileMetricValue}>{tapIds.length}</Text>
                <Text style={styles.profileMetricLabel}>{t('linkedTaps')}</Text>
              </View>
              <View style={styles.profileMetric}>
                <Text style={styles.profileMetricValue}>
                  {safeFormatTime(user?.lastDeviceSyncAt)}
                </Text>
                <Text style={styles.profileMetricLabel}>{t('lastSync')}</Text>
              </View>
              <View style={styles.profileMetric}>
                <Text style={styles.profileMetricValue}>{formatCurrency(user?.balance ?? 0)}</Text>
                <Text style={styles.profileMetricLabel}>{t('outstanding')}</Text>
              </View>
            </View>
          </Card>
        </FadeInView>

        <FadeInView delay={740}>
          <Card variant="elevated" style={styles.tapCard}>
            <View style={styles.tapHeader}>
              <LinearGradient colors={[colors.secondary, colors.secondaryLight]} style={styles.tapIconWrap}>
                <Ionicons name="hardware-chip" size={18} color="#fff" />
              </LinearGradient>
              <View style={{ flex: 1 }}>
                <Text style={styles.section}>{t('wateringTaps')}</Text>
                <Text style={styles.tapText}>
                  {tapIds.length} {tapIds.length !== 1 ? t('taps') : t('tap')} {t('linked')}{tapIds.length > 0 ? ` · ${t('primary')}: ${tapIds[0]}` : ''}
                </Text>
              </View>
              <TouchableOpacity onPress={() => navigation.navigate('MyTaps')}>
                <View style={styles.manageBtn}>
                  <Ionicons name="settings-outline" size={16} color={colors.primary} />
                  <Text style={styles.manageBtnText}>{t('manage')}</Text>
                </View>
              </TouchableOpacity>
            </View>
            {tapIds.length > 0 && (
              <View style={styles.tapList}>
                {tapIds.map((id, index) => {
                  const device = deviceDetails[id];
                  const isOpen = device?.controlState?.valveStatus === 'OPEN' || device?.currentValveState === 'OPEN';
                  const isPrimary = index === 0;
                  return (
                    <View key={id} style={[styles.tapChip, { backgroundColor: isOpen ? colors.successLight : colors.dangerLight }]}>
                      <Ionicons 
                        name={isOpen ? 'lock-open' : 'lock-closed'} 
                        size={14} 
                        color={isOpen ? colors.success : colors.danger} 
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.tapChipText}>{device?.tapName || id}</Text>
                        <Text style={styles.tapChipSubtext}>{isOpen ? t('valveOpen') : t('valveClosed')}</Text>
                      </View>
                      {isPrimary && <Text style={styles.tapPrimary}>Primary</Text>}
                    </View>
                  );
                })}
              </View>
            )}
          </Card>
        </FadeInView>

        {report && (
          <FadeInView delay={800}>
            <Card variant="outlined" style={styles.reportCard}>
              <View style={styles.reportHeader}>
                <Ionicons name="calendar" size={18} color={colors.primary} />
                <Text style={styles.section}>This month ({monthLabel})</Text>
              </View>
              <View style={styles.reportStats}>
                {[
                  { label: 'Total', value: formatJerrycans(litersToJerrycans(report.totalLiters)) },
                  { label: 'Daily avg', value: formatJerrycans(litersToJerrycans(report.averageLiters)) },
                  { label: 'Peak', value: formatJerrycans(litersToJerrycans(report.highestDay.liters)) },
                ].map((stat) => (
                  <View key={stat.label} style={styles.reportStat}>
                    <Text style={styles.reportStatValue}>{stat.value}</Text>
                    <Text style={styles.reportStatLabel}>{stat.label}</Text>
                  </View>
                ))}
              </View>
              <View style={styles.highlightPanel}>
                <Ionicons name="flash" size={16} color={colors.warning} />
                <Text style={styles.highlightText}>Highest usage day: {highestDay}</Text>
              </View>
              <TouchableOpacity style={styles.reportLink} onPress={() => navigation.navigate('Report')}>
                <Text style={styles.reportLinkText}>View full report</Text>
                <Ionicons name="arrow-forward" size={16} color={colors.primary} />
              </TouchableOpacity>
            </Card>
          </FadeInView>
        )}

        {user?.paymentStatus === 'UNPAID' && (
          <FadeInView delay={900}>
            <Card variant="flat" style={styles.warningCard}>
              <View style={styles.warningRow}>
                <Ionicons name="alert-circle" size={24} color={colors.danger} />
                <View style={styles.warningText}>
                  <Text style={styles.warningTitle}>Water cut-off warning</Text>
                  <Text style={styles.warningDesc}>
                    {valveClosed
                      ? 'Your valve is CLOSED. Pay your bill to restore supply.'
                      : 'Payment overdue — your supply may be cut off soon. Pay your bill to avoid interruption.'}
                  </Text>
                </View>
              </View>
            </Card>
          </FadeInView>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: spacing.xl },
  header: {
    paddingTop: 20,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.md,
    borderBottomLeftRadius: borderRadius.xxl,
    borderBottomRightRadius: borderRadius.xxl,
  },
  headerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  greeting: { ...typography.h3, color: '#fff' },
  idRow: { flexDirection: 'row', alignItems: 'center', marginTop: 2, gap: 4 },
  id: { fontSize: 12, color: 'rgba(255,255,255,0.7)' },
  headerBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  headerAppBadge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  headerAppName: { fontSize: 10, color: 'rgba(255,255,255,0.6)', fontWeight: '500' },
  headerMonth: { fontSize: 10, color: 'rgba(255,255,255,0.6)', fontWeight: '500' },
  bellWrap: { position: 'relative', padding: spacing.sm, backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: borderRadius.md },
  badge: { position: 'absolute', top: 2, right: 2, backgroundColor: colors.danger, borderRadius: 10, width: 18, height: 18, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '700' },
  body: { padding: spacing.md, gap: spacing.sm },
  warningBanner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 0, backgroundColor: colors.warningLight },
  warningBannerText: { ...typography.caption, color: colors.text, flex: 1 },
  usageCard: { padding: spacing.lg },
  gaugeRow: { flexDirection: 'row', alignItems: 'center' },
  gaugeValue: { ...typography.small, color: colors.text, marginTop: 2 },
  usageMeta: { flex: 1, marginLeft: spacing.lg },
  section: { fontSize: 14, fontWeight: '600', color: colors.textSecondary, marginBottom: spacing.xs },
  usageTotal: { ...typography.h1, color: colors.primary },
  muted: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  usageBar: { height: 6, backgroundColor: colors.border, borderRadius: 3, marginTop: spacing.sm, overflow: 'hidden' },
  usageFill: { height: 6, backgroundColor: colors.primary, borderRadius: 3 },
  usageTarget: { ...typography.small, color: colors.textLight, marginTop: 4 },
  row: { flexDirection: 'row', gap: spacing.sm },
  profileCard: { padding: spacing.md },
  profileHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm },
  profileTitle: { ...typography.bodyBold, color: colors.text, maxWidth: 180 },
  profileSub: { ...typography.caption, color: colors.textSecondary, marginTop: 3 },
  devicePill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.sm, paddingVertical: 8, borderRadius: borderRadius.full },
  devicePillText: { fontSize: 12, fontWeight: '700' },
  profileGrid: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  profileMetric: { flex: 1, backgroundColor: colors.surfaceElevated, borderRadius: borderRadius.md, padding: spacing.sm },
  profileMetricValue: { ...typography.caption, color: colors.text, fontWeight: '700' },
  profileMetricLabel: { ...typography.small, color: colors.textSecondary, marginTop: 4 },
  tapCard: { padding: spacing.md },
  tapHeader: { flexDirection: 'row', alignItems: 'center' },
  tapIconWrap: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  tapText: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  manageBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: borderRadius.full, borderWidth: 1, borderColor: colors.primary },
  manageBtnText: { fontSize: 12, fontWeight: '600', color: colors.primary },
  tapList: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.md, gap: spacing.xs },
  tapChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surfaceElevated,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    marginBottom: spacing.xs,
    width: '100%',
  },
  tapChipText: { ...typography.caption, color: colors.text },
  tapChipSubtext: { ...typography.small, color: colors.textSecondary, marginTop: 2, fontWeight: '600' },
  tapPrimary: { ...typography.small, color: colors.secondary, fontWeight: '700' },
  tapMore: { ...typography.caption, color: colors.textSecondary, alignSelf: 'center' },
  reportCard: { padding: spacing.md },
  reportHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  reportStats: { flexDirection: 'row', justifyContent: 'space-around', marginVertical: spacing.sm },
  reportStat: { alignItems: 'center' },
  reportStatValue: { ...typography.bodyBold, color: colors.primary },
  reportStatLabel: { ...typography.small, color: colors.textSecondary, marginTop: 2 },
  highlightPanel: { marginTop: spacing.sm, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, padding: spacing.sm, borderRadius: borderRadius.md, backgroundColor: colors.warningLight },
  highlightText: { ...typography.caption, color: colors.text, flex: 1 },
  reportLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  reportLinkText: { ...typography.bodyBold, color: colors.primary, marginRight: spacing.xs },
  warningCard: { backgroundColor: colors.dangerLight, borderWidth: 0, padding: spacing.md },
  warningRow: { flexDirection: 'row', alignItems: 'center' },
  warningText: { flex: 1, marginLeft: spacing.md },
  warningTitle: { ...typography.bodyBold, color: colors.danger },
  warningDesc: { ...typography.caption, color: colors.danger, marginTop: 2 },
  bonusCard: { padding: spacing.md },
  bonusHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
  bonusIconWrap: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primaryLight + '20', alignItems: 'center', justifyContent: 'center' },
  bonusGrid: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
  bonusMetric: { flex: 1, backgroundColor: colors.surfaceElevated, borderRadius: borderRadius.md, padding: spacing.sm, alignItems: 'center' },
  bonusValue: { ...typography.bodyBold, color: colors.text },
  bonusLabel: { ...typography.small, color: colors.textSecondary, marginTop: 2 },
  bonusPrediction: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, padding: spacing.sm, borderRadius: borderRadius.md, backgroundColor: colors.secondaryLight + '20', marginTop: spacing.sm },
  bonusPredictionText: { ...typography.caption, color: colors.text, flex: 1 },
  bonusLowWarning: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, padding: spacing.sm, borderRadius: borderRadius.md, backgroundColor: colors.warningLight, marginTop: spacing.xs },
  bonusLowText: { ...typography.caption, color: colors.warning, flex: 1, fontWeight: '600' },
});
