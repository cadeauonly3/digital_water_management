import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, Text, StyleSheet, ScrollView, Alert, TextInput, RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { FadeInView } from '../../components/FadeInView';
import { createShare, getSentShares, getSharedTaps, stopShare, getShareRequests, approveShare, declineShare } from '../../services/shareService';
import { colors, spacing, typography, borderRadius } from '../../constants/theme';
import { formatLiters, formatCurrency } from '../../utils/format';
import type { SharedTap, WaterShare, ShareRequest } from '../../types';

export function ShareWaterScreen() {
  const { customerId: authCustomerId } = useAuth();
  const { t } = useTranslation();
  const [sentShares, setSentShares] = useState<WaterShare[]>([]);
  const [sharedTaps, setSharedTaps] = useState<SharedTap[]>([]);
  const [requests, setRequests] = useState<ShareRequest[]>([]);
  const [activeTab, setActiveTab] = useState<'share' | 'sent' | 'received' | 'requests'>('received');

  const [targetTapId, setTargetTapId] = useState('');
  const [customerIdInput, setCustomerIdInput] = useState('');
  const [allocatedLiters, setAllocatedLiters] = useState('');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [busyShareId, setBusyShareId] = useState<number | null>(null);
  const [errorType, setErrorType] = useState<'unregistered' | 'unassigned' | 'account' | 'duplicate' | 'generic' | null>(null);

  const loadData = async () => {
    try {
      const [sent, shared, reqs] = await Promise.all([
        getSentShares(),
        getSharedTaps(),
        getShareRequests(),
      ]);
      setSentShares(sent);
      setSharedTaps(shared);
      setRequests(reqs);
    } catch (error) {
      console.error('Failed to load shares:', error);
    }
  };

  useEffect(() => {
    if (!authCustomerId) return;
    void loadData();
  }, [authCustomerId]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const clearError = () => { setShareError(null); setErrorType(null); };

  const handleCreateShare = async () => {
    clearError();
    if (!targetTapId.trim()) {
      setShareError(t('targetTapId'));
      setErrorType('generic');
      return;
    }
    if (!authCustomerId) {
      setShareError('Your account does not have a customer ID. Please contact support.');
      setErrorType('account');
      return;
    }
    setLoading(true);
    try {
      const liters = parseFloat(allocatedLiters) || 0;
      const result = await createShare(
        targetTapId.trim().toUpperCase(),
        liters || undefined,
        customerIdInput.trim() || undefined
      );
      Alert.alert(t('success'), result.message);
      setTargetTapId('');
      setCustomerIdInput('');
      setAllocatedLiters('');
      clearError();
      await loadData();
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to create share';
      console.error('Share error:', msg);
      const lower = msg.toLowerCase();
      if (lower.includes('tap not found')) {
        setShareError(`The tap "${targetTapId.trim().toUpperCase()}" is not registered in the system. Please check the tap ID and try again.`);
        setErrorType('unregistered');
      } else if (lower.includes('customer id not found') || lower.includes('your customer')) {
        setShareError('Your account does not have a customer ID. Please contact support.');
        setErrorType('account');
      } else if (lower.includes('not assigned to any user')) {
        setShareError(`The tap "${targetTapId.trim().toUpperCase()}" exists but has no owner. Please provide the recipient customer ID or contact the tap owner.`);
        setErrorType('unassigned');
      } else if (lower.includes('already exists')) {
        setShareError('You already have an active or pending share for this tap.');
        setErrorType('duplicate');
      } else {
        setShareError(`${msg}\n\nCheck that you entered the correct Tap ID and try again.`);
        setErrorType('generic');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleStopShare = async (shareId: number) => {
    Alert.alert(t('stopSharing'), 'Are you sure you want to stop sharing water?', [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('close'),
        style: 'destructive',
        onPress: async () => {
          setBusyShareId(shareId);
          try {
            await stopShare(shareId);
            await loadData();
          } catch (error) {
            Alert.alert(t('error'), error instanceof Error ? error.message : t('error'));
          } finally {
            setBusyShareId(null);
          }
        },
      },
    ]);
  };

  const handleApprove = async (shareId: number) => {
    setBusyShareId(shareId);
    try {
      await approveShare(shareId);
      await loadData();
    } catch (error) {
      Alert.alert(t('error'), error instanceof Error ? error.message : t('error'));
    } finally {
      setBusyShareId(null);
    }
  };

  const handleDecline = async (shareId: number) => {
    setBusyShareId(shareId);
    try {
      await declineShare(shareId);
      await loadData();
    } catch (error) {
      Alert.alert(t('error'), error instanceof Error ? error.message : t('error'));
    } finally {
      setBusyShareId(null);
    }
  };

  const tabs = [
    { key: 'share', label: t('shareWater'), icon: 'add-circle' as const },
    { key: 'sent', label: t('sent'), icon: 'arrow-up-circle' as const },
    { key: 'received', label: t('received'), icon: 'arrow-down-circle' as const },
    { key: 'requests', label: `${t('requests')}${requests.length > 0 ? ` (${requests.length})` : ''}`, icon: 'notifications' as const },
  ];

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
    >
      <LinearGradient colors={[colors.secondaryDark, colors.secondary, colors.secondaryLight]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1.2 }} style={styles.header}>
        <View style={styles.headerRow}>
          <View style={styles.headerIcon}>
            <Ionicons name="share" size={26} color="#fff" />
          </View>
          <View>
            <Text style={styles.headerTitle}>{t('shareWater')}</Text>
            <Text style={styles.headerSub}>{t('shareWaterWithTaps')}</Text>
          </View>
        </View>
      </LinearGradient>

      <View style={styles.tabRow}>
        {tabs.map(tab => (
          <FadeInView key={tab.key} delay={100 + tabs.indexOf(tab) * 60}>
            <Button
              title={tab.label}
              size="sm"
              variant={activeTab === tab.key ? 'primary' : 'outline'}
              onPress={() => setActiveTab(tab.key as any)}
              icon={tab.icon}
              style={styles.tabBtn}
            />
          </FadeInView>
        ))}
      </View>

      {activeTab === 'share' && (
        <View style={styles.body}>
          <FadeInView delay={200}>
            <Card variant="elevated" style={styles.shareCard}>
              <Text style={styles.sectionTitle}>{t('shareWaterToTap')}</Text>
              <Text style={styles.helpText}>
                {t('shareHelp')}
              </Text>

                  <View style={styles.inputWrap}>
                    <Ionicons name="hardware-chip" size={18} color={colors.textSecondary} style={styles.inputIcon} />
                    <TextInput
                      style={styles.input}
                      placeholder={t('targetTapId')}
                      placeholderTextColor={colors.textLight}
                      value={targetTapId}
                      onChangeText={(v) => { clearError(); setTargetTapId(v); }}
                      autoCapitalize="characters"
                    />
                  </View>

                  <View style={styles.inputWrap}>
                    <Ionicons name="person" size={18} color={colors.textSecondary} style={styles.inputIcon} />
                    <TextInput
                      style={styles.input}
                      placeholder={t('recipientCustomerId')}
                      placeholderTextColor={colors.textLight}
                      value={customerIdInput}
                      onChangeText={(v) => { clearError(); setCustomerIdInput(v); }}
                    />
                  </View>

              <View style={styles.inputWrap}>
                <Ionicons name="water" size={18} color={colors.textSecondary} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder={t('allocatedLiters')}
                  placeholderTextColor={colors.textLight}
                  keyboardType="numeric"
                  value={allocatedLiters}
                  onChangeText={(v) => setAllocatedLiters(v.replace(/[^0-9.]/g, ''))}
                />
              </View>

              {shareError && errorType && (
                <View style={[
                  styles.errorBox,
                  errorType === 'unassigned' && { borderColor: colors.warning, backgroundColor: '#FEF3C7' },
                ]}>
                  <Ionicons
                    name={
                      errorType === 'unregistered' ? 'warning' :
                      errorType === 'unassigned' ? 'information-circle' :
                      'alert-circle'
                    }
                    size={18}
                    color={errorType === 'unassigned' ? colors.warning : colors.danger}
                    style={{ marginRight: spacing.sm }}
                  />
                  <Text style={[
                    styles.errorText,
                    errorType === 'unassigned' && { color: colors.warning },
                  ]}>{shareError}</Text>
                </View>
              )}
              <Button title={t('shareWater')} onPress={handleCreateShare} loading={loading} icon="share" fullWidth />
            </Card>
          </FadeInView>
        </View>
      )}

      {activeTab === 'sent' && (
        <View style={styles.body}>
          <FadeInView delay={200}>
            <Text style={styles.sectionTitle}>{t('sharesSent')} ({sentShares.length})</Text>
            {sentShares.length === 0 ? (
              <Card variant="outlined" style={styles.emptyCard}>
                <Ionicons name="arrow-up-circle-outline" size={32} color={colors.textLight} />
                <Text style={styles.emptyText}>{t('noSharesSentYet')}</Text>
              </Card>
            ) : (
              sentShares.map((s, i) => (
                <FadeInView key={s.id} delay={250 + i * 60}>
                  <Card variant="elevated" style={styles.shareItemCard}>
                    <View style={styles.shareTopRow}>
                      <LinearGradient
                        colors={s.status === 'active' ? [colors.success, '#22C55E'] : s.status === 'pending' ? [colors.warning, '#FBBF24'] : [colors.textLight, colors.textSecondary]}
                        style={styles.statusDot}
                      >
                        <Ionicons
                          name={s.status === 'active' ? 'checkmark' : s.status === 'pending' ? 'time' : 'close'}
                          size={12} color="#fff"
                        />
                      </LinearGradient>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.shareToName}>{s.toDeviceName} ({s.toDeviceId})</Text>
                        <Text style={styles.shareStatus}>{s.status.charAt(0).toUpperCase() + s.status.slice(1)}</Text>
                      </View>
                    </View>
                    <Text style={styles.shareAllocated}>{formatLiters(s.allocatedLiters)} allocated</Text>
                    {s.status === 'active' && (
                      <Button
                        title={t('stopSharing')}
                        variant="danger"
                        size="sm"
                        onPress={() => handleStopShare(s.id)}
                        loading={busyShareId === s.id}
                        icon="close-circle"
                      />
                    )}
                  </Card>
                </FadeInView>
              ))
            )}
          </FadeInView>
        </View>
      )}

      {activeTab === 'received' && (
        <View style={styles.body}>
          <FadeInView delay={200}>
            <Text style={styles.sectionTitle}>{t('tapsSharedWithYou')} ({sharedTaps.length})</Text>
            {sharedTaps.length === 0 ? (
              <Card variant="outlined" style={styles.emptyCard}>
                <Ionicons name="arrow-down-circle-outline" size={32} color={colors.textLight} />
                <Text style={styles.emptyText}>{t('noTapsSharedWithYou')}</Text>
              </Card>
            ) : (
              sharedTaps.map((st, i) => (
                <FadeInView key={st.shareId} delay={250 + i * 60}>
                  <Card variant="elevated" style={styles.tapCard}>
                    <View style={styles.tapHeader}>
                      <View>
                        <Text style={styles.tapTitle}>{st.deviceName}</Text>
                        <Text style={styles.tapSubtitle}>{t('sharedBy')}: {st.fromName}</Text>
                      </View>
                      <View style={[styles.valveBadge, { backgroundColor: st.currentValveState === 'OPEN' ? colors.successLight : colors.dangerLight }]}>
                        <Text style={{ color: st.currentValveState === 'OPEN' ? colors.success : colors.danger, fontSize: 12, fontWeight: '700' }}>
                          {st.currentValveState === 'OPEN' ? t('valveOpen') : t('valveClosed')}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.tapMetrics}>
                      <Text style={styles.metricText}>{t('used')}: {formatLiters(st.dispensedLiters)}</Text>
                      <Text style={styles.metricText}>{t('cost')}: {formatCurrency(st.dispensedCost)}</Text>
                      <Text style={styles.metricText}>{t('flow')}: {st.flowRateLpm?.toFixed(2) ?? '0'} L/min</Text>
                    </View>

                    {st.allowedLiters !== null && (
                      <Text style={styles.metaText}>{t('limit')}: {formatLiters(st.allowedLiters)}</Text>
                    )}

                    <View style={styles.tapActions}>
                      <Button
                        title={t('stopSharing')}
                        size="sm"
                        variant="danger"
                        onPress={() => handleStopShare(st.shareId)}
                        loading={busyShareId === st.shareId}
                        icon="close-circle"
                      />
                    </View>
                  </Card>
                </FadeInView>
              ))
            )}
          </FadeInView>
        </View>
      )}

      {activeTab === 'requests' && (
        <View style={styles.body}>
          <FadeInView delay={200}>
            <Text style={styles.sectionTitle}>{t('pendingRequests')} ({requests.length})</Text>
            {requests.length === 0 ? (
              <Card variant="outlined" style={styles.emptyCard}>
                <Ionicons name="notifications-off-outline" size={32} color={colors.textLight} />
                <Text style={styles.emptyText}>{t('noPendingRequests')}</Text>
              </Card>
            ) : (
              requests.map((r, i) => (
                <FadeInView key={r.id} delay={250 + i * 60}>
                  <Card variant="elevated" style={styles.requestCard}>
                    <View style={styles.requestRow}>
                      <LinearGradient colors={[colors.warning, colors.accentLight]} style={styles.requestIcon}>
                        <Ionicons name="share" size={16} color="#fff" />
                      </LinearGradient>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.requestFrom}>{r.fromName} {t('wantsToShareWater')}</Text>
                        <Text style={styles.requestDetail}>
                          {t('to')}: {r.toDeviceName} ({r.toDeviceId})
                        </Text>
                        {r.allocatedLiters > 0 && (
                          <Text style={styles.requestDetail}>{t('limit')}: {formatLiters(r.allocatedLiters)}</Text>
                        )}
                      </View>
                    </View>
                    <View style={styles.requestActions}>
                      <Button
                        title={t('approve')}
                        size="sm"
                        onPress={() => handleApprove(r.id)}
                        loading={busyShareId === r.id}
                        icon="checkmark-circle"
                      />
                      <Button
                        title={t('decline')}
                        size="sm"
                        variant="danger"
                        onPress={() => handleDecline(r.id)}
                        loading={busyShareId === r.id}
                        icon="close-circle"
                      />
                    </View>
                  </Card>
                </FadeInView>
              ))
            )}
          </FadeInView>
        </View>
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
  tabRow: { flexDirection: 'row', flexWrap: 'wrap', padding: spacing.md, gap: spacing.xs },
  tabBtn: { flexShrink: 0 },
  body: { padding: spacing.md, gap: spacing.sm },
  shareCard: { padding: spacing.md },
  sectionTitle: { ...typography.h3, color: colors.text, marginBottom: spacing.sm },
  helpText: { ...typography.caption, color: colors.textSecondary, marginBottom: spacing.md },
  inputWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md, paddingHorizontal: spacing.md, marginBottom: spacing.md },
  inputIcon: { marginRight: spacing.sm },
  input: { flex: 1, paddingVertical: 14, fontSize: 16, color: colors.text },
  errorBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.dangerLight, borderWidth: 1, borderColor: colors.danger, borderRadius: borderRadius.md, padding: spacing.md, marginBottom: spacing.md },
  errorText: { flex: 1, fontSize: 14, color: colors.danger, lineHeight: 20 },
  emptyCard: { padding: spacing.xl, alignItems: 'center' },
  emptyText: { ...typography.body, color: colors.textLight, marginTop: spacing.sm },
  shareItemCard: { padding: spacing.md },
  shareTopRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  statusDot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: spacing.sm },
  shareToName: { ...typography.bodyBold, color: colors.text },
  shareStatus: { ...typography.small, color: colors.textSecondary, marginTop: 2 },
  shareAllocated: { ...typography.caption, color: colors.textSecondary, marginBottom: spacing.sm },
  tapCard: { padding: spacing.md },
  tapHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.sm },
  tapTitle: { ...typography.bodyBold, color: colors.text },
  tapSubtitle: { ...typography.small, color: colors.textSecondary, marginTop: 2 },
  valveBadge: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: borderRadius.full },
  tapMetrics: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  metricText: { ...typography.small, color: colors.textSecondary, backgroundColor: colors.surfaceElevated, paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: borderRadius.sm },
  tapActions: { flexDirection: 'row', gap: spacing.xs },
  requestCard: { padding: spacing.md },
  requestRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: spacing.md },
  requestIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  requestFrom: { ...typography.bodyBold, color: colors.text },
  requestDetail: { ...typography.small, color: colors.textSecondary, marginTop: 2 },
  requestActions: { flexDirection: 'row', gap: spacing.sm },
  metaText: { ...typography.small, color: colors.textSecondary, marginBottom: spacing.sm },
});
