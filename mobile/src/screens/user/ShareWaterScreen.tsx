import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, Text, StyleSheet, ScrollView, Alert, TextInput, RefreshControl, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { FadeInView } from '../../components/FadeInView';
import { createShare, getSentShares, getSharedTaps, stopShare, getShareRequests, approveShare, declineShare, getTapInfo, updateShareAllowance, setSharedTapValve } from '../../services/shareService';
import { getWaterBalance } from '../../services/prepaidService';
import { colors, spacing, typography, borderRadius } from '../../constants/theme';
import { formatLiters, formatJerrycans, litersToJerrycans, jerrycansToLiters } from '../../utils/format';
import type { SharedTap, WaterShare, ShareRequest, TapInfo, WaterBalance } from '../../types';

export function ShareWaterScreen() {
  const { customerId: authCustomerId } = useAuth();
  const { t } = useTranslation();
  const [sentShares, setSentShares] = useState<WaterShare[]>([]);
  const [sharedTaps, setSharedTaps] = useState<SharedTap[]>([]);
  const [requests, setRequests] = useState<ShareRequest[]>([]);

  const [targetTapId, setTargetTapId] = useState('');
  const [allocatedLiters, setAllocatedLiters] = useState('');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [busyShareId, setBusyShareId] = useState<number | null>(null);
  const [errorType, setErrorType] = useState<'unregistered' | 'unassigned' | 'account' | 'duplicate' | 'generic' | 'has_balance' | null>(null);
  const [tapInfo, setTapInfo] = useState<TapInfo | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookedUp, setLookedUp] = useState(false);
  const [allowanceDrafts, setAllowanceDrafts] = useState<Record<number, string>>({});
  const [waterBalance, setWaterBalance] = useState<WaterBalance | null>(null);

  const loadData = async () => {
    try {
      const [sent, shared, reqs, bal] = await Promise.all([
        getSentShares(),
        getSharedTaps(),
        getShareRequests(),
        getWaterBalance(),
      ]);
      setSentShares(sent);
      setSharedTaps(shared);
      setRequests(reqs);
      setWaterBalance(bal);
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

  const handleLookupTap = async () => {
    clearError();
    if (!targetTapId.trim()) {
      setShareError(t('targetTapId'));
      setErrorType('generic');
      return;
    }
    if (!waterBalance || waterBalance.balanceLiters <= 0) {
      setShareError(t('noWaterBonus'));
      setErrorType('generic');
      return;
    }
    setLookupLoading(true);
    setTapInfo(null);
    setLookedUp(false);
    try {
      const info = await getTapInfo(targetTapId.trim().toUpperCase());
      setTapInfo(info);
      setLookedUp(true);
      if (info.balance > 0) {
        setShareError(`This tap has an existing balance (${formatLiters(info.balance)}). Water cannot be shared to a tap with a balance. The balance must be zero.`);
        setErrorType('has_balance');
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to look up tap';
      if (msg.toLowerCase().includes('not found')) {
        setShareError(`Tap "${targetTapId.trim().toUpperCase()}" not found. Check the ID and try again.`);
        setErrorType('unregistered');
      } else {
        setShareError(msg);
        setErrorType('generic');
      }
    } finally {
      setLookupLoading(false);
    }
  };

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
    if (!waterBalance || waterBalance.balanceLiters <= 0) {
      setShareError(t('noWaterBonus'));
      setErrorType('generic');
      return;
    }
    setLoading(true);
    try {
      const jerrycans = parseFloat(allocatedLiters) || 0;
      const liters = jerrycansToLiters(jerrycans);
      const isOwnTap = tapInfo?.ownerCustomerId === authCustomerId;
      const result = await createShare(
        targetTapId.trim().toUpperCase(),
        liters || undefined,
        undefined
      );
      const message = isOwnTap ? t('waterSharedToOwnTap') : result.message;
      Alert.alert(t('success'), message);
      setTargetTapId('');
      setAllocatedLiters('');
      setTapInfo(null);
      setLookedUp(false);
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
      } else if (lower.includes('balance') || lower.includes('has balance')) {
        setShareError('This tap has an existing balance. Water cannot be shared to a tap with a balance.');
        setErrorType('has_balance');
      } else {
        setShareError(`${msg}\n\nCheck that you entered the correct Tap ID and try again.`);
        setErrorType('generic');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateAllowance = async (shareId: number) => {
    const val = allowanceDrafts[shareId];
    if (!val || isNaN(Number(val)) || Number(val) <= 0) {
      Alert.alert(t('error'), t('enterValidAmount'));
      return;
    }
    setBusyShareId(shareId);
    try {
      await updateShareAllowance(shareId, jerrycansToLiters(Number(val)));
      await loadData();
      Alert.alert(t('success'), `Allowance set to ${formatJerrycans(Number(val))}`);
    } catch (error) {
      Alert.alert(t('error'), error instanceof Error ? error.message : t('error'));
    } finally {
      setBusyShareId(null);
    }
  };

  const handleCloseSharedValve = async (shareId: number) => {
    Alert.alert('Stop Water', 'Are you sure you want to close the valve on this shared tap?', [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('close'),
        style: 'destructive',
        onPress: async () => {
          setBusyShareId(shareId);
          try {
            await setSharedTapValve(shareId, 'CLOSE');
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
            Alert.alert(t('success'), t('sharingStopped'));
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
      setRequests((prev) => prev.filter((r) => r.id !== shareId));
      await loadData();
      Alert.alert(t('success'), t('shareApprovedNotification'));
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
      setRequests((prev) => prev.filter((r) => r.id !== shareId));
      await loadData();
      Alert.alert(t('success'), t('shareDeclinedNotification'));
    } catch (error) {
      Alert.alert(t('error'), error instanceof Error ? error.message : t('error'));
    } finally {
      setBusyShareId(null);
    }
  };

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

      <View style={styles.body}>
        {/* Water Bonus */}
        {waterBalance && (
          <FadeInView delay={100}>
            <Card variant="elevated" style={styles.shareCard}>
              <View style={styles.bonusInfoBox}>
                <View style={styles.bonusInfoRow}>
                  <Ionicons name="water" size={18} color={waterBalance.balanceLiters > 0 ? colors.primary : colors.danger} />
                  <Text style={styles.bonusInfoText}>
                    {t('waterBonus')}: {formatLiters(waterBalance.balanceLiters)}
                  </Text>
                </View>
                <View style={styles.bonusInfoRow}>
                  <Ionicons name="information-circle" size={16} color={colors.textSecondary} />
                  <Text style={styles.bonusInfoSub}>{t('bonusEndsBoth')}</Text>
                </View>
              </View>

              {waterBalance.balanceLiters <= 0 && (
                <View style={styles.noBonusWarning}>
                  <Ionicons name="alert-circle" size={18} color={colors.danger} />
                  <Text style={styles.noBonusWarningText}>{t('noWaterBonus')}</Text>
                </View>
              )}
            </Card>
          </FadeInView>
        )}

        {/* Add New Share */}
        <FadeInView delay={150}>
          <Card variant="elevated" style={styles.shareCard}>
            <Text style={styles.sectionTitle}>{t('shareWaterToTap')}</Text>
            <Text style={styles.helpText}>{t('shareHelp')}</Text>

            <View style={styles.inputWrap}>
              <Ionicons name="hardware-chip" size={18} color={colors.textSecondary} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder={t('targetTapId')}
                placeholderTextColor={colors.textLight}
                value={targetTapId}
                onChangeText={(v) => { clearError(); setTargetTapId(v); setLookedUp(false); setTapInfo(null); }}
                autoCapitalize="characters"
              />
            </View>

            {!lookedUp && (
              <Button
                title={t('lookupTap')}
                onPress={handleLookupTap}
                loading={lookupLoading}
                icon="search"
                fullWidth
              />
            )}

            {lookupLoading && (
              <View style={styles.lookupLoading}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.lookupLoadingText}>{t('lookingUpTap')}</Text>
              </View>
            )}

            {tapInfo && lookedUp && (
              <View style={styles.tapInfoBox}>
                {tapInfo.ownerCustomerId === authCustomerId && (
                  <View style={styles.ownTapBadge}>
                    <Ionicons name="checkmark-circle" size={16} color={colors.success} />
                    <Text style={styles.ownTapBadgeText}>{t('yourOwnTap')}</Text>
                  </View>
                )}
                <View style={styles.tapInfoRow}>
                  <Ionicons name="hardware-chip" size={16} color={colors.textSecondary} />
                  <Text style={styles.tapInfoLabel}>{t('tapName')}:</Text>
                  <Text style={styles.tapInfoValue}>{tapInfo.deviceName}</Text>
                </View>
                <View style={styles.tapInfoRow}>
                  <Ionicons name="pricetag" size={16} color={colors.textSecondary} />
                  <Text style={styles.tapInfoLabel}>ID:</Text>
                  <Text style={styles.tapInfoValue}>{tapInfo.deviceId}</Text>
                </View>
                <View style={styles.tapInfoRow}>
                  <Ionicons name="person" size={16} color={colors.textSecondary} />
                  <Text style={styles.tapInfoLabel}>{t('owner')}:</Text>
                  <Text style={styles.tapInfoValue}>{tapInfo.ownerName}</Text>
                </View>
                {tapInfo.location && (
                  <View style={styles.tapInfoRow}>
                    <Ionicons name="location" size={16} color={colors.textSecondary} />
                    <Text style={styles.tapInfoLabel}>{t('location')}:</Text>
                    <Text style={styles.tapInfoValue}>{tapInfo.location}</Text>
                  </View>
                )}
                <View style={styles.tapInfoRow}>
                  <Ionicons name="water" size={16} color={tapInfo.balance > 0 ? colors.danger : colors.success} />
                  <Text style={styles.tapInfoLabel}>{t('balance')}:</Text>
                  <Text style={[styles.tapInfoValue, { color: tapInfo.balance > 0 ? colors.danger : colors.success }]}>
                    {formatLiters(tapInfo.balance)}
                  </Text>
                </View>
                {tapInfo.balance > 0 && (
                  <View style={styles.balanceWarningBox}>
                    <Ionicons name="alert-circle" size={16} color={colors.danger} />
                    <Text style={styles.balanceWarningText}>{t('tapHasBalance')}</Text>
                  </View>
                )}
                {tapInfo.balance === 0 && tapInfo.ownerCustomerId === authCustomerId && (
                  <View style={styles.ownTapNotice}>
                    <Ionicons name="information-circle" size={16} color={colors.primary} />
                    <Text style={styles.ownTapNoticeText}>{t('ownTapSharingStarts')}</Text>
                  </View>
                )}
                {tapInfo.balance === 0 && tapInfo.ownerCustomerId !== authCustomerId && (
                  <View style={styles.billingNotice}>
                    <Ionicons name="card" size={16} color={colors.warning} />
                    <Text style={styles.billingNoticeText}>{t('usageChargedToYou')}</Text>
                  </View>
                )}
              </View>
            )}

            {tapInfo && tapInfo.balance === 0 && lookedUp && (
              <>
                <View style={styles.inputWrap}>
                  <Ionicons name="water" size={18} color={colors.textSecondary} style={styles.inputIcon} />
                  <TextInput
                    style={styles.input}
                    placeholder={t('allocatedJerrycans')}
                    placeholderTextColor={colors.textLight}
                    keyboardType="numeric"
                    value={allocatedLiters}
                    onChangeText={(v) => setAllocatedLiters(v.replace(/[^0-9.]/g, ''))}
                  />
                </View>
                <Button title={t('confirmShare')} onPress={handleCreateShare} loading={loading} icon="share" fullWidth />
              </>
            )}

            {shareError && errorType && errorType !== 'has_balance' && (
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

            {!lookedUp && shareError && errorType === 'unregistered' && (
              <View style={styles.errorBox}>
                <Ionicons name="warning" size={18} color={colors.danger} style={{ marginRight: spacing.sm }} />
                <Text style={styles.errorText}>{shareError}</Text>
              </View>
            )}
          </Card>
        </FadeInView>

        {/* My Shares (Sent) */}
        <FadeInView delay={200}>
          <View style={styles.sectionDivider}>
            <LinearGradient colors={[colors.primaryDark, colors.primary]} style={styles.sectionDividerDot}>
              <Ionicons name="arrow-up-circle" size={14} color="#fff" />
            </LinearGradient>
            <Text style={styles.sectionDividerText}>{t('sharesSent')} ({sentShares.length})</Text>
          </View>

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
                  <Text style={styles.shareAllocated}>{t('limit')}: {formatJerrycans(litersToJerrycans(s.allocatedLiters))}</Text>
                  {s.status === 'active' && (
                    <View style={styles.sentControls}>
                      <View style={styles.inputWrap}>
                        <Ionicons name="water" size={16} color={colors.textSecondary} style={styles.inputIcon} />
                          <TextInput
                            style={styles.smallInput}
                            placeholder={t('setLimitJerrycans')}
                            placeholderTextColor={colors.textLight}
                            keyboardType="numeric"
                            value={allowanceDrafts[s.id] ?? ''}
                            onChangeText={(v) => setAllowanceDrafts((prev) => ({ ...prev, [s.id]: v.replace(/[^0-9.]/g, '') }))}
                          />
                      </View>
                      <View style={styles.sentActions}>
                        <Button
                          title={t('setLimit')}
                          size="sm"
                          onPress={() => handleUpdateAllowance(s.id)}
                          loading={busyShareId === s.id}
                          icon="water"
                        />
                        <Button
                          title={t('close')}
                          size="sm"
                          variant="outline"
                          onPress={() => handleCloseSharedValve(s.id)}
                          loading={busyShareId === s.id}
                          icon="lock-closed"
                        />
                        <Button
                          title={t('stopSharing')}
                          size="sm"
                          variant="danger"
                          onPress={() => handleStopShare(s.id)}
                          loading={busyShareId === s.id}
                          icon="close-circle"
                        />
                      </View>
                    </View>
                  )}
                </Card>
              </FadeInView>
            ))
          )}
        </FadeInView>

        {/* Received Shared Taps */}
        <FadeInView delay={250}>
          <View style={styles.sectionDivider}>
            <LinearGradient colors={[colors.secondaryDark, colors.secondary]} style={styles.sectionDividerDot}>
              <Ionicons name="arrow-down-circle" size={14} color="#fff" />
            </LinearGradient>
            <Text style={styles.sectionDividerText}>{t('tapsSharedWithYou')} ({sharedTaps.length})</Text>
          </View>

          {sharedTaps.length === 0 ? (
            <Card variant="outlined" style={styles.emptyCard}>
              <Ionicons name="arrow-down-circle-outline" size={32} color={colors.textLight} />
              <Text style={styles.emptyText}>{t('noTapsSharedWithYou')}</Text>
            </Card>
          ) : (
            sharedTaps.map((st, i) => (
              <FadeInView key={st.shareId} delay={300 + i * 60}>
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
                    <Text style={styles.metricText}>{t('used')}: {formatJerrycans(litersToJerrycans(st.dispensedLiters))}</Text>
                    <Text style={styles.metricText}>{t('flow')}: {st.flowRateLpm?.toFixed(2) ?? '0'} L/min</Text>
                  </View>

                  {st.allowedLiters !== null && (
                    <Text style={styles.metaText}>{t('limit')}: {formatJerrycans(litersToJerrycans(st.allowedLiters))}</Text>
                  )}

                  <Button
                    title={t('stopSharing')}
                    size="sm"
                    variant="danger"
                    onPress={() => handleStopShare(st.shareId)}
                    loading={busyShareId === st.shareId}
                    icon="close-circle"
                  />
                </Card>
              </FadeInView>
            ))
          )}
        </FadeInView>

        {/* Pending Requests */}
        {requests.length > 0 && (
          <FadeInView delay={300}>
            <View style={styles.sectionDivider}>
              <LinearGradient colors={[colors.warning, colors.accentLight]} style={styles.sectionDividerDot}>
                <Ionicons name="notifications" size={14} color="#fff" />
              </LinearGradient>
              <Text style={styles.sectionDividerText}>{t('pendingRequests')} ({requests.length})</Text>
            </View>

            {requests.map((r, i) => (
              <FadeInView key={r.id} delay={350 + i * 60}>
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
                        <Text style={styles.requestDetail}>{t('limit')}: {formatJerrycans(litersToJerrycans(r.allocatedLiters))}</Text>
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
            ))}
          </FadeInView>
        )}
      </View>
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
  sectionDivider: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md, marginBottom: spacing.sm, paddingHorizontal: spacing.xs },
  sectionDividerDot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  sectionDividerText: { ...typography.bodyBold, color: colors.text },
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
  lookupLoading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: spacing.md, gap: spacing.sm },
  lookupLoadingText: { ...typography.caption, color: colors.textSecondary },
  tapInfoBox: { backgroundColor: colors.surfaceElevated, borderRadius: borderRadius.md, padding: spacing.md, marginBottom: spacing.md, borderWidth: 1, borderColor: colors.border },
  tapInfoRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.xs, gap: spacing.xs },
  tapInfoLabel: { ...typography.caption, color: colors.textSecondary, fontWeight: '600', width: 60 },
  tapInfoValue: { ...typography.caption, color: colors.text, fontWeight: '600', flex: 1 },
  balanceWarningBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, padding: spacing.sm, backgroundColor: colors.dangerLight, borderRadius: borderRadius.md, marginTop: spacing.sm },
  balanceWarningText: { ...typography.small, color: colors.danger, flex: 1 },
  ownTapBadge: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, padding: spacing.sm, backgroundColor: colors.successLight, borderRadius: borderRadius.md, marginBottom: spacing.sm },
  ownTapBadgeText: { ...typography.small, color: colors.success, fontWeight: '700' },
  ownTapNotice: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, padding: spacing.sm, backgroundColor: colors.primaryLight, borderRadius: borderRadius.md, marginTop: spacing.sm },
  ownTapNoticeText: { ...typography.small, color: colors.primary, flex: 1 },
  billingNotice: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, padding: spacing.sm, backgroundColor: '#FEF3C7', borderRadius: borderRadius.md, marginTop: spacing.sm },
  billingNoticeText: { ...typography.small, color: colors.warning, flex: 1 },
  sentControls: { gap: spacing.sm, marginTop: spacing.sm },
  sentActions: { flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' },
  smallInput: { flex: 1, paddingVertical: 8, fontSize: 14, color: colors.text },
  sharedAccessNote: { ...typography.small, color: colors.textLight, marginTop: spacing.sm, fontStyle: 'italic' },
  bonusInfoBox: { backgroundColor: colors.surfaceElevated, borderRadius: borderRadius.md, padding: spacing.md, marginBottom: spacing.md, borderWidth: 1, borderColor: colors.border },
  bonusInfoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: spacing.xs },
  bonusInfoText: { ...typography.caption, color: colors.text, fontWeight: '600' },
  bonusInfoSub: { ...typography.small, color: colors.textSecondary, flex: 1 },
  noBonusWarning: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, backgroundColor: colors.dangerLight, borderRadius: borderRadius.md, marginBottom: spacing.md },
  noBonusWarningText: { ...typography.caption, color: colors.danger, flex: 1 },
});
