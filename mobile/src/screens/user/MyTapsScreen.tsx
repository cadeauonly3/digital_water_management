import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, Modal } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { FadeInView } from '../../components/FadeInView';
import type { UserTabParamList } from '../../navigation/types';
import { linkWaterTapToCustomer, subscribeToUser, unlinkWaterTap, getUserByCustomerId, getUserByUid, updateWaterTapProfile } from '../../services/userService';
import { getDeviceById, sendDeviceCommand, updateDeviceSettings } from '../../services/deviceService';
import { getSentShares, getReceivedShares } from '../../services/shareService';
import { borderRadius, colors, spacing, typography } from '../../constants/theme';
import { formatCurrency, formatLiters, litersToJerrycans, formatJerrycans, jerrycansToLiters, safeFormatTime } from '../../utils/format';
import type { DeviceStatus, WaterUser, SharedTap, WaterShare } from '../../types';
import { getSharedTaps, stopShare } from '../../services/shareService';

type Props = {
  navigation: BottomTabNavigationProp<UserTabParamList, 'MyTaps'>;
};

export function MyTapsScreen({ navigation }: Props) {
  const { customerId: authCustomerId, waterUser: initial, loading: authLoading, user: sessionUser } = useAuth();
  const { t } = useTranslation();
  const [user, setUser] = useState<WaterUser | null>(initial);
  const [customerId, setCustomerId] = useState<string | null>(authCustomerId);
  const [deviceDetails, setDeviceDetails] = useState<Record<string, DeviceStatus>>({});
  const [loading, setLoading] = useState(false);
  const [tapId, setTapId] = useState('');
  const [tapName, setTapName] = useState('');
  const [personalPin, setPersonalPin] = useState('');
  const [linking, setLinking] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busyDeviceId, setBusyDeviceId] = useState<string | null>(null);
  const [nameDrafts, setNameDrafts] = useState<Record<string, string>>({});
  const [pinDrafts, setPinDrafts] = useState<Record<string, string>>({});
  const [allowanceDrafts, setAllowanceDrafts] = useState<Record<string, string>>({});
  const [linkingStatus, setLinkingStatus] = useState<{ type: 'success' | 'error' | null; message: string }>({ type: null, message: '' });
  const [deletingTapId, setDeletingTapId] = useState<string | null>(null);
  const [sharedTaps, setSharedTaps] = useState<SharedTap[]>([]);
  const [sentShares, setSentShares] = useState<WaterShare[]>([]);
  const [busyShareId, setBusyShareId] = useState<number | null>(null);
  const [removeModal, setRemoveModal] = useState<{ visible: boolean; id: string; isPrimary: boolean }>({ visible: false, id: '', isPrimary: false });
  const [pinModal, setPinModal] = useState<{ visible: boolean; deviceId: string; resolve?: (pin: string) => void }>({ visible: false, deviceId: '' });
  const [saveFeedback, setSaveFeedback] = useState<Record<string, { type: 'success' | 'error'; message: string }>>({});

  const loadUser = async (activeCustomerId: string) => {
    const refreshed = await getUserByCustomerId(activeCustomerId);
    if (refreshed) {
      setUser({
        ...refreshed,
        tapIds: Array.isArray(refreshed.tapIds) ? refreshed.tapIds : [],
      });
    }
  };

  const loadSharedTaps = async () => {
    try {
      const taps = await getSharedTaps();
      setSharedTaps(taps);
    } catch {
      // ignore
    }
  };

  const loadShares = async () => {
    try {
      const [sent, received] = await Promise.all([getSentShares(), getReceivedShares()]);
      setSentShares(sent);
    } catch {
      // ignore
    }
  };

  const loadDevices = async (ids: string[]) => {
    const nextDetails: Record<string, DeviceStatus> = {};
    for (const id of ids) {
      try {
        nextDetails[id] = await getDeviceById(id);
      } catch {
        // Ignore individual failures to keep the screen usable.
      }
    }
    setDeviceDetails(nextDetails);
    setNameDrafts((prev) => {
      const next = { ...prev };
      ids.forEach((id) => {
        next[id] = prev[id] ?? nextDetails[id]?.tapName ?? '';
      });
      return next;
    });
    setPinDrafts((prev) => {
      const next = { ...prev };
      ids.forEach((id) => {
        next[id] = prev[id] ?? '';
      });
      return next;
    });
    setAllowanceDrafts((prev) => {
      const next = { ...prev };
      ids.forEach((id) => {
        const allowed = nextDetails[id]?.allowedLiters;
        next[id] = prev[id] ?? (allowed === null || allowed === undefined ? '' : String(litersToJerrycans(allowed)));
      });
      return next;
    });
  };

  useEffect(() => {
    const getCustomerId = async () => {
      if (authCustomerId) return setCustomerId(authCustomerId);
      if (initial?.customerId) return setCustomerId(initial.customerId);
      if (sessionUser?.uid) {
        const waterUserData = await getUserByUid(sessionUser.uid);
        if (waterUserData?.customerId) setCustomerId(waterUserData.customerId);
      }
    };
    void getCustomerId();
  }, [authCustomerId, initial?.customerId, sessionUser?.uid]);

  useEffect(() => {
    if (!customerId) return;
    void loadSharedTaps();
    void loadShares();
    const unsub = subscribeToUser(customerId, (u) => {
      if (u) {
        const normalized = { ...u, tapIds: Array.isArray(u.tapIds) ? u.tapIds : [] };
        setUser(normalized);
        void loadDevices(normalized.tapIds ?? []);
      } else {
        setUser(null);
        setDeviceDetails({});
      }
    });
    const sharedInterval = setInterval(() => { void loadSharedTaps(); void loadShares(); }, 10000);
    return () => { unsub(); clearInterval(sharedInterval); };
  }, [customerId]);

  useEffect(() => {
    if (!linkingStatus.type) return;
    const timeout = setTimeout(() => setLinkingStatus({ type: null, message: '' }), 4000);
    return () => clearTimeout(timeout);
  }, [linkingStatus.type]);

  const onRefresh = async () => {
    if (!customerId) return;
    setRefreshing(true);
    try {
      await loadUser(customerId);
      await loadDevices(user?.tapIds ?? []);
      await loadSharedTaps();
      await loadShares();
    } finally {
      setRefreshing(false);
    }
  };

  const handleAddTap = async () => {
    if (authLoading) {
      setLinkingStatus({ type: 'error', message: t('loading') });
      return;
    }
    if (!tapId.trim()) {
      setLinkingStatus({ type: 'error', message: t('tapId') });
      return;
    }

    setLinking(true);
    try {
      let activeCustomerId = customerId || user?.customerId || initial?.customerId;
      if (!activeCustomerId && sessionUser?.uid) {
        const waterUserData = await getUserByUid(sessionUser.uid);
        activeCustomerId = waterUserData?.customerId;
      }
      if (!activeCustomerId) throw new Error('Unable to find your customer profile.');

      const normalizedTapId = tapId.trim().toUpperCase();
      await linkWaterTapToCustomer(activeCustomerId, normalizedTapId, tapName.trim() || normalizedTapId, personalPin.trim() || undefined);
      await loadUser(activeCustomerId);
      try {
        const newDevice = await getDeviceById(normalizedTapId);
        setDeviceDetails((prev) => ({ ...prev, [normalizedTapId]: newDevice }));
      } catch {
        // Ignore if device details not immediately available
      }
      setCustomerId(activeCustomerId);
      setTapId('');
      setTapName('');
      setPersonalPin('');
      setLinkingStatus({ type: 'success', message: `Tap ${normalizedTapId} linked successfully.` });
    } catch (error) {
      setLinkingStatus({ type: 'error', message: error instanceof Error ? error.message : 'Failed to add tap' });
    } finally {
      setLinking(false);
    }
  };

  const handleSaveSettings = async (deviceId: string) => {
    if (!customerId) return;
    setBusyDeviceId(deviceId);
    try {
      const allowedText = allowanceDrafts[deviceId]?.trim() ?? '';
      const allowedLiters = allowedText ? jerrycansToLiters(Number(allowedText)) : null;
      await updateDeviceSettings(deviceId, {
        tapName: nameDrafts[deviceId]?.trim() || deviceId,
        allowedLiters,
        autoCloseEnabled: allowedLiters !== null && allowedLiters > 0,
      });
      await updateWaterTapProfile(customerId, deviceId, {
        tapName: nameDrafts[deviceId]?.trim() || deviceId,
        personalPin: pinDrafts[deviceId]?.trim() || '',
      });
      const updated = await getDeviceById(deviceId);
      setDeviceDetails((prev) => ({ ...prev, [deviceId]: updated }));
      setSaveFeedback((prev) => ({ ...prev, [deviceId]: { type: 'success', message: `Saved` } }));
      setTimeout(() => setSaveFeedback((prev) => { const n = { ...prev }; delete n[deviceId]; return n; }), 3000);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to update tap';
      setSaveFeedback((prev) => ({ ...prev, [deviceId]: { type: 'error', message: msg } }));
      setTimeout(() => setSaveFeedback((prev) => { const n = { ...prev }; delete n[deviceId]; return n; }), 4000);
    } finally {
      setBusyDeviceId(null);
    }
  };

  const handleValveAction = async (deviceId: string, valveCommand: 'OPEN' | 'CLOSE') => {
    if (valveCommand === 'OPEN') {
      const detail = deviceDetails[deviceId];
      if (detail?.manualClosed && detail?.pinProtected) {
        setPinModal({ visible: true, deviceId, resolve: undefined });
        return;
      }
    }
    await executeValveAction(deviceId, valveCommand);
  };

  const executeValveAction = async (deviceId: string, valveCommand: 'OPEN' | 'CLOSE', pin?: string) => {
    setBusyDeviceId(deviceId);
    try {
      await sendDeviceCommand(deviceId, 'set_valve', { valveCommand, ...(pin ? { pin } : {}) });
      const updated = await getDeviceById(deviceId);
      setDeviceDetails((prev) => ({ ...prev, [deviceId]: updated }));
      setLinkingStatus({
        type: 'success',
        message: `${updated.tapName || deviceId} set to ${valveCommand}.`,
      });
    } catch (error) {
      Alert.alert(t('error'), error instanceof Error ? error.message : 'Failed to update valve');
    } finally {
      setBusyDeviceId(null);
    }
  };

  const handlePinSubmit = async (deviceId: string, pin: string) => {
    setPinModal({ visible: false, deviceId: '' });
    await executeValveAction(deviceId, 'OPEN', pin);
  };

  const handleResetUsage = async (deviceId: string) => {
    setBusyDeviceId(deviceId);
    try {
      await updateDeviceSettings(deviceId, { resetUsage: true });
      const updated = await getDeviceById(deviceId);
      setDeviceDetails((prev) => ({ ...prev, [deviceId]: updated }));
      setAllowanceDrafts((prev) => ({
        ...prev,
        [deviceId]:
          updated.allowedLiters === null || updated.allowedLiters === undefined ? '' : String(litersToJerrycans(updated.allowedLiters)),
      }));
      setLinkingStatus({ type: 'success', message: `${updated.tapName || deviceId} usage reset.` });
    } catch (error) {
      Alert.alert(t('error'), error instanceof Error ? error.message : 'Failed to reset usage');
    } finally {
      setBusyDeviceId(null);
    }
  };

  const handleRemoveTap = (id: string, isPrimary: boolean) => {
    setRemoveModal({ visible: true, id, isPrimary });
  };

  const confirmRemoveTap = async () => {
    const { id } = removeModal;
    if (!customerId) {
      Alert.alert(t('error'), 'Customer ID not found. Please refresh and try again.');
      setRemoveModal({ visible: false, id: '', isPrimary: false });
      return;
    }
    setRemoveModal({ visible: false, id: '', isPrimary: false });
    await performDelete(id);
  };

  const cancelRemoveTap = () => {
    setRemoveModal({ visible: false, id: '', isPrimary: false });
  };

  const handleStopSharedTap = (shareId: number) => {
    Alert.alert(t('stopSharing'), t('stopSharingConfirm'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('close'),
        style: 'destructive',
        onPress: async () => {
          setBusyShareId(shareId);
          try {
            await stopShare(shareId);
            setSharedTaps((prev) => prev.filter((s) => s.shareId !== shareId));
          } catch (error) {
            Alert.alert(t('error'), error instanceof Error ? error.message : t('error'));
          } finally {
            setBusyShareId(null);
          }
        },
      },
    ]);
  };

  const performDelete = async (id: string) => {
    setDeletingTapId(id);
    try {
      await unlinkWaterTap(customerId!, id);
      await loadUser(customerId!);
      
      setDeviceDetails((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      
      Alert.alert(t('success'), t('tapRemoved'));
      setLinkingStatus({ 
        type: 'success', 
        message: `${id} has been removed successfully.` 
      });
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : t('error');
      Alert.alert(t('error'), errorMsg);
      setLinkingStatus({ 
        type: 'error', 
        message: errorMsg
      });
    } finally {
      setDeletingTapId(null);
    }
  };

  const tapIds = user?.tapIds && Array.isArray(user.tapIds) ? user.tapIds : [];
  const tapCount = tapIds.length;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
    >
      <LinearGradient colors={[colors.secondaryDark, colors.secondary, colors.secondaryLight]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1.2 }} style={styles.header}>
        <View style={styles.headerRow}>
          <View style={styles.headerIcon}>
            <Ionicons name="hardware-chip" size={28} color="#fff" />
          </View>
          <View>
            <Text style={styles.headerTitle}>{t('myWateringTaps')}</Text>
            <Text style={styles.headerSub}>{tapCount} {tapCount !== 1 ? t('tapsLinked') : t('tapLinked')}</Text>
          </View>
        </View>
        <View style={styles.headerAppRow}>
          <Ionicons name="water" size={10} color="rgba(255,255,255,0.5)" />
          <Text style={styles.headerAppName}>{t('appSubtitle')}</Text>
        </View>
      </LinearGradient>

      <View style={styles.body}>
        <FadeInView delay={200}>
          <Card variant="elevated" style={styles.addCard}>
            <Text style={styles.sectionTitle}>{t('addNewTap')}</Text>
            <View style={styles.inputWrap}>
              <Ionicons name="pricetag" size={18} color={colors.textSecondary} style={styles.inputIcon} />
              <TextInput style={styles.input} placeholder={t('tapId')} placeholderTextColor={colors.textLight} value={tapId} onChangeText={setTapId} autoCapitalize="characters" />
            </View>
            <View style={styles.inputWrap}>
              <Ionicons name="bookmark" size={18} color={colors.textSecondary} style={styles.inputIcon} />
              <TextInput style={styles.input} placeholder={t('tapName')} placeholderTextColor={colors.textLight} value={tapName} onChangeText={setTapName} />
            </View>
            <View style={styles.inputWrap}>
              <Ionicons name="lock-closed" size={18} color={colors.textSecondary} style={styles.inputIcon} />
              <TextInput style={styles.input} placeholder={t('personalPin')} placeholderTextColor={colors.textLight} value={personalPin} onChangeText={setPersonalPin} maxLength={10} secureTextEntry />
            </View>
            <Button title={authLoading ? t('loading') : t('linkWateringTap')} onPress={handleAddTap} loading={linking || authLoading} fullWidth icon="add-circle" disabled={authLoading} />
            {linkingStatus.type && (
              <View style={[styles.feedbackMessage, linkingStatus.type === 'success' ? styles.successFeedback : styles.errorFeedback]}>
                <Text style={[styles.feedbackText, { color: linkingStatus.type === 'success' ? colors.success : colors.danger }]}>{linkingStatus.message}</Text>
              </View>
            )}
          </Card>
        </FadeInView>

        {tapCount > 0 && tapIds.map((id, index) => {
          const detail = deviceDetails[id];
          const isPrimary = !user?.deviceId ? index === 0 : id === user.deviceId;
          return (
            <FadeInView delay={260 + index * 80} key={id}>
              <Card variant="elevated" style={styles.tapCard}>
                <View style={styles.tapTopRow}>
                  <View style={styles.tapTitleWrap}>
                    <LinearGradient colors={detail?.online ? [colors.success, '#22C55E'] : [colors.textLight, colors.textSecondary]} style={styles.tapDot}>
                      <Ionicons name={detail?.online ? 'radio' : 'cloud-offline'} size={12} color="#fff" />
                    </LinearGradient>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.tapTitle}>{detail?.tapName || id}</Text>
                      <Text style={styles.tapSubtitle}>{id}{isPrimary ? ` | ${t('primary')}` : ''}</Text>
                    </View>
                  </View>
                  <TouchableOpacity onPress={() => handleRemoveTap(id, isPrimary)} disabled={loading}>
                    <Ionicons name="trash-outline" size={18} color={colors.danger} />
                  </TouchableOpacity>
                </View>

                <View style={styles.metricsRow}>
                  <View style={styles.metricCard}>
                    <Text style={styles.metricLabel}>{t('used')}</Text>
                    <Text style={styles.metricValue}>{formatJerrycans(litersToJerrycans(detail?.dispensedLiters ?? 0, detail?.litersPerJerrycan ?? 20))}</Text>
                  </View>
                  <View style={styles.metricCard}>
                    <Text style={styles.metricLabel}>{t('cost')}</Text>
                    <Text style={styles.metricValue}>{formatCurrency(detail?.dispensedCost ?? 0)}</Text>
                  </View>
                  <View style={styles.metricCard}>
                    <Text style={styles.metricLabel}>{t('flow')}</Text>
                    <Text style={styles.metricValue}>{Number(detail?.flowRateLpm ?? 0).toFixed(2)} L/min</Text>
                  </View>
                </View>

                <View style={styles.metaGrid}>
                  <Text style={styles.metaText}>{t('price')}: FRW {Number(detail?.pricePerJerrycan ?? detail?.controlState?.pricePerJerrycan ?? 50).toFixed(0)} per {Number(detail?.litersPerJerrycan ?? detail?.controlState?.litersPerJerrycan ?? 20).toFixed(0)} L</Text>
                  <ValveStatusDisplay detail={detail} />
                  <Text style={styles.metaText}>{t('assignedTo')}: {detail?.customerName || detail?.customerId || '--'}</Text>
                  {detail?.controlState?.autoCloseEnabled && detail?.controlState?.allowedLiters != null && (
                    <Text style={styles.metaText}>{t('limit')}: {formatJerrycans(litersToJerrycans(detail.controlState.allowedLiters, detail?.litersPerJerrycan ?? 20))}</Text>
                  )}
                  {detail?.controlState?.limitReached && (
                    <Text style={[styles.metaText, { color: colors.danger, fontWeight: '700' }]}>
                      Allowance reached — tap auto-closed
                    </Text>
                  )}
                  {sentShares.filter(s => s.toDeviceId === id).length > 0 && (
                    <Text style={styles.metaText}>Shares: {sentShares.filter(s => s.toDeviceId === id).length} active</Text>
                  )}
                  <Text style={styles.metaText}>Wi-Fi: {detail?.wifiRssi ?? detail?.controlState ? `${detail.wifiRssi ?? '--'}` : '--'} dBm</Text>
                  <Text style={styles.metaText}>{t('lastSync')}: {safeFormatTime(detail?.lastTelemetryAt)}</Text>
                </View>

                <View style={styles.inputWrap}>
                  <Ionicons name="bookmark" size={18} color={colors.textSecondary} style={styles.inputIcon} />
                  <TextInput
                    style={styles.input}
                    placeholder={t('tapName')}
                    placeholderTextColor={colors.textLight}
                    value={nameDrafts[id] ?? detail?.tapName ?? ''}
                    onChangeText={(value) => setNameDrafts((prev) => ({ ...prev, [id]: value }))}
                  />
                </View>
                <View style={styles.inputWrap}>
                  <Ionicons name="water" size={18} color={colors.textSecondary} style={styles.inputIcon} />
                  <TextInput
                    style={styles.input}
                    placeholder={t('setDailyAllowanceJerrycans')}
                    placeholderTextColor={colors.textLight}
                    keyboardType="numeric"
                    value={allowanceDrafts[id] ?? ''}
                    onChangeText={(value) => setAllowanceDrafts((prev) => ({ ...prev, [id]: value.replace(/[^0-9.]/g, '') }))}
                  />
                </View>
                <View style={styles.inputWrap}>
                  <Ionicons name="lock-closed" size={18} color={colors.textSecondary} style={styles.inputIcon} />
                  <TextInput
                    style={styles.input}
                    placeholder={t('personalPin')}
                    placeholderTextColor={colors.textLight}
                    keyboardType="number-pad"
                    secureTextEntry
                    maxLength={10}
                    value={pinDrafts[id] ?? ''}
                    onChangeText={(value) => setPinDrafts((prev) => ({ ...prev, [id]: value.replace(/[^0-9]/g, '') }))}
                  />
                </View>

                <View style={styles.actionRow}>
                  <Button title={t('saveSettings')} size="sm" onPress={() => handleSaveSettings(id)} loading={busyDeviceId === id} icon="save" />
                  <Button title={t('open')} size="sm" onPress={() => handleValveAction(id, 'OPEN')} loading={busyDeviceId === id} icon="lock-open" />
                  <Button title={t('close')} size="sm" variant="danger" onPress={() => handleValveAction(id, 'CLOSE')} loading={busyDeviceId === id} icon="lock-closed" />
                </View>
                {saveFeedback[id] && (
                  <View style={[styles.feedbackMessage, saveFeedback[id].type === 'success' ? styles.successFeedback : styles.errorFeedback]}>
                    <Text style={[styles.feedbackText, { color: saveFeedback[id].type === 'success' ? colors.success : colors.danger }]}>{saveFeedback[id].message}</Text>
                  </View>
                )}
                <Button title={t('resetFetchedWater')} variant="outline" onPress={() => handleResetUsage(id)} loading={busyDeviceId === id} fullWidth icon="refresh" />
                <Text style={styles.tapHelpText}>
                  {t('tapHelp')}
                </Text>
              </Card>
            </FadeInView>
          );
        })}

        {tapCount === 0 && (
          <FadeInView delay={300}>
            <Card variant="outlined" style={styles.emptyCard}>
              <View style={styles.emptyIcon}>
                <Ionicons name="water-outline" size={40} color={colors.textLight} />
              </View>
              <Text style={styles.emptyTitle}>{t('noData')}</Text>
              <Text style={styles.emptyText}>{t('tapHelp')}</Text>
            </Card>
          </FadeInView>
        )}

        {/* Shared taps section */}
        {sharedTaps.length > 0 && (
          <>
            <View style={styles.sectionDivider}>
              <LinearGradient colors={[colors.secondaryDark, colors.secondary]} style={styles.sectionDividerDot}>
                <Ionicons name="people" size={14} color="#fff" />
              </LinearGradient>
              <Text style={styles.sectionDividerText}>{t('tapsSharedWithYou')} ({sharedTaps.length})</Text>
            </View>
            {sharedTaps.map((st, i) => (
              <FadeInView key={`shared-${st.shareId}`} delay={260 + i * 80}>
                <Card variant="elevated" style={styles.tapCard}>
                  <View style={styles.tapTopRow}>
                    <View style={styles.tapTitleWrap}>
                      <LinearGradient colors={[colors.primary, colors.primaryLight]} style={styles.tapDot}>
                        <Ionicons name="share" size={12} color="#fff" />
                      </LinearGradient>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.tapTitle}>{st.deviceName}</Text>
                        <Text style={styles.tapSubtitle}>{t('sharedBy')}: {st.fromName}</Text>
                      </View>
                    </View>
                    <View style={[styles.valveBadgeMini, { backgroundColor: st.currentValveState === 'OPEN' ? colors.successLight : colors.dangerLight }]}>
                      <Text style={{ color: st.currentValveState === 'OPEN' ? colors.success : colors.danger, fontSize: 11, fontWeight: '700' }}>
                        {st.currentValveState === 'OPEN' ? t('valveOpen') : t('valveClosed')}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.metricsRow}>
                    <View style={styles.metricCard}>
                      <Text style={styles.metricLabel}>{t('used')}</Text>
                      <Text style={styles.metricValue}>{formatJerrycans(litersToJerrycans(st.dispensedLiters))}</Text>
                    </View>
                    <View style={styles.metricCard}>
                      <Text style={styles.metricLabel}>{t('flow')}</Text>
                      <Text style={styles.metricValue}>{st.flowRateLpm?.toFixed(2) ?? '0'} L/min</Text>
                    </View>
                  </View>
                  {st.allowedLiters != null && (
                    <Text style={styles.metaText}>
                      {t('limit')}: {formatJerrycans(litersToJerrycans(st.allowedLiters))}
                    </Text>
                  )}
                  {st.allowedLiters != null && st.allowedLiters > 0 && st.dispensedLiters >= st.allowedLiters && (
                    <Text style={[styles.metaText, { color: colors.danger, fontWeight: '700' }]}>
                      Allowance reached — tap closed
                    </Text>
                  )}
                  <Button
                    title={t('stopSharing')}
                    variant="danger"
                    size="sm"
                    onPress={() => handleStopSharedTap(st.shareId)}
                    loading={busyShareId === st.shareId}
                    icon="close-circle"
                    fullWidth
                  />
                </Card>
              </FadeInView>
            ))}
          </>
        )}
      </View>

      <Modal visible={pinModal.visible} transparent animationType="fade" onRequestClose={() => setPinModal({ visible: false, deviceId: '' })}>
        <PinEntryModal
          deviceId={pinModal.deviceId}
          onSubmit={(pin) => handlePinSubmit(pinModal.deviceId, pin)}
          onCancel={() => setPinModal({ visible: false, deviceId: '' })}
        />
      </Modal>

      <Modal visible={removeModal.visible} transparent animationType="fade" onRequestClose={cancelRemoveTap}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>{removeModal.isPrimary ? `${t('removeTap')} ${t('primary')}` : `${t('removeTap')} ${removeModal.id}`}</Text>
            <Text style={styles.modalMessage}>{t('removeTapMessage')}</Text>
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={cancelRemoveTap}>
                <Text style={styles.modalCancelText}>{t('cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalRemoveBtn} onPress={confirmRemoveTap}>
                <Text style={styles.modalRemoveText}>{t('remove')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: spacing.xl },
  header: { paddingTop: 40, paddingBottom: spacing.xl, paddingHorizontal: spacing.lg, borderBottomLeftRadius: borderRadius.xxl, borderBottomRightRadius: borderRadius.xxl },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  headerIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center', marginRight: spacing.md, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  headerTitle: { ...typography.h2, color: '#fff' },
  headerSub: { fontSize: 14, color: 'rgba(255,255,255,0.8)' },
  headerAppRow: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)', gap: 4 },
  headerAppName: { fontSize: 10, color: 'rgba(255,255,255,0.5)', fontWeight: '500' },
  body: { padding: spacing.md, gap: spacing.sm },
  addCard: { padding: spacing.md },
  sectionTitle: { fontSize: 15, fontWeight: '600', color: colors.text, marginBottom: spacing.md },
  tapCard: { padding: spacing.md },
  tapTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  tapTitleWrap: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  tapDot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginRight: spacing.sm },
  tapTitle: { ...typography.bodyBold, color: colors.text },
  tapSubtitle: { ...typography.small, color: colors.textSecondary },
  metricsRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  metricCard: { flex: 1, backgroundColor: colors.surfaceElevated, borderRadius: borderRadius.md, padding: spacing.sm },
  metricLabel: { ...typography.small, color: colors.textSecondary },
  metricValue: { ...typography.caption, color: colors.text, fontWeight: '700', marginTop: 4 },
  metaGrid: { marginBottom: spacing.md, gap: 4 },
  metaText: { ...typography.small, color: colors.textSecondary },
  inputWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md, paddingHorizontal: spacing.md, marginBottom: spacing.md },
  inputIcon: { marginRight: spacing.sm },
  input: { flex: 1, paddingVertical: 14, fontSize: 16, color: colors.text },
  actionRow: { flexDirection: 'row', gap: spacing.xs, marginBottom: spacing.sm },
  feedbackMessage: { padding: spacing.md, marginTop: spacing.md, borderRadius: borderRadius.md, borderWidth: 1 },
  successFeedback: { backgroundColor: 'rgba(34, 197, 94, 0.1)', borderColor: colors.success },
  errorFeedback: { backgroundColor: 'rgba(239, 68, 68, 0.1)', borderColor: colors.danger },
  feedbackText: { fontSize: 14, fontWeight: '500' },
  warningBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, padding: spacing.sm, backgroundColor: colors.dangerLight, borderRadius: borderRadius.md, marginBottom: spacing.md },
  warningText: { ...typography.small, color: colors.danger, flex: 1 },
  tapHelpText: { ...typography.small, color: colors.textSecondary, marginTop: spacing.xs },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: spacing.lg },
  modalContent: { backgroundColor: colors.background, borderRadius: borderRadius.xl, padding: spacing.lg, width: '100%', maxWidth: 340 },
  modalTitle: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: spacing.sm },
  modalMessage: { fontSize: 14, color: colors.textSecondary, marginBottom: spacing.lg },
  modalActions: { flexDirection: 'row', gap: spacing.sm },
  modalCancelBtn: { flex: 1, paddingVertical: 12, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, alignItems: 'center' },
  modalCancelText: { fontSize: 15, fontWeight: '600', color: colors.textSecondary },
  modalRemoveBtn: { flex: 1, paddingVertical: 12, borderRadius: borderRadius.md, backgroundColor: colors.danger, alignItems: 'center' },
  modalRemoveText: { fontSize: 15, fontWeight: '600', color: '#fff' },
  emptyCard: { padding: spacing.xl, alignItems: 'center' },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.surfaceElevated, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  emptyTitle: { ...typography.h3, color: colors.text },
  emptyText: { ...typography.body, color: colors.textSecondary, marginTop: spacing.xs, textAlign: 'center' },
  sectionDivider: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md, marginBottom: spacing.sm, paddingHorizontal: spacing.xs },
  sectionDividerDot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  sectionDividerText: { ...typography.bodyBold, color: colors.text },
  valveBadgeMini: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: borderRadius.full },

  pinOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: spacing.lg },
  pinContent: { backgroundColor: colors.background, borderRadius: borderRadius.xl, padding: spacing.lg, width: '100%', maxWidth: 340 },
  pinTitle: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: spacing.xs },
  pinMessage: { fontSize: 14, color: colors.textSecondary, marginBottom: spacing.lg },
  pinInput: { fontSize: 24, fontWeight: '700', color: colors.text, textAlign: 'center', letterSpacing: 8, paddingVertical: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md, marginBottom: spacing.md },
  pinActions: { flexDirection: 'row', gap: spacing.sm },
  pinCancelBtn: { flex: 1, paddingVertical: 12, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, alignItems: 'center' },
  pinCancelText: { fontSize: 15, fontWeight: '600', color: colors.textSecondary },
  pinSubmitBtn: { flex: 1, paddingVertical: 12, borderRadius: borderRadius.md, backgroundColor: colors.primary, alignItems: 'center' },
  pinSubmitText: { fontSize: 15, fontWeight: '600', color: '#fff' },
});

function PinEntryModal({ deviceId, onSubmit, onCancel }: { deviceId: string; onSubmit: (pin: string) => void; onCancel: () => void }) {
  const { t } = useTranslation();
  const [pin, setPin] = useState('');

  return (
    <View style={styles.pinOverlay}>
      <View style={styles.pinContent}>
        <Text style={styles.pinTitle}>{t('tapPinRequired')}</Text>
        <Text style={styles.pinMessage}>{t('tapPinMessage')}</Text>
        <TextInput
          style={styles.pinInput}
          value={pin}
          onChangeText={(text) => setPin(text.replace(/[^0-9]/g, ''))}
          placeholder={t('enterPin')}
          placeholderTextColor="#94a3b8"
          keyboardType="number-pad"
          maxLength={10}
          autoFocus
        />
        <View style={styles.pinActions}>
          <TouchableOpacity style={styles.pinCancelBtn} onPress={onCancel}>
            <Text style={styles.pinCancelText}>{t('cancel')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.pinSubmitBtn} onPress={() => onSubmit(pin)}>
            <Text style={styles.pinSubmitText}>{t('openTap')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

function ValveStatusDisplay({ detail }: { detail: DeviceStatus | undefined }) {
  const { t } = useTranslation();
  const cs = detail?.controlState;
  const isOpen = cs?.valveCommand === 'OPEN' || detail?.currentValveState === 'OPEN';
  const reason = cs?.reason || 'ready';
  const getReasonInfo = (r: string) => {
    const labels: Record<string, { label: string; color: string; bg: string }> = {
      payment_required: { label: 'Payment overdue — pay bill to restore', color: '#DC2626', bg: '#FEE2E2' },
      manual_closed: { label: 'Closed by administration — PIN required to open', color: '#D97706', bg: '#FEF3C7' },
      allowance_reached: { label: 'Usage limit reached — tap closed automatically', color: '#D97706', bg: '#FEF3C7' },
      ready: { label: t('open'), color: '#16A34A', bg: '#DCFCE7' },
    };
    return labels[r] || labels.ready;
  };
  const info = getReasonInfo(reason);

  if (isOpen) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Text style={styles.metaText}>{t('valve')}: </Text>
        <View style={{ backgroundColor: '#DCFCE7', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 }}>
          <Text style={{ color: '#16A34A', fontSize: 12, fontWeight: '700' }}>{t('valveOpen')}</Text>
        </View>
      </View>
    );
  }

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Text style={styles.metaText}>{t('valve')}: </Text>
        <View style={{ backgroundColor: '#FEE2E2', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 }}>
          <Text style={{ color: '#DC2626', fontSize: 12, fontWeight: '700' }}>{t('valveClosed')}</Text>
        </View>
      </View>
      <View style={{ backgroundColor: info.bg, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, marginTop: 4 }}>
        <Text style={{ color: info.color, fontSize: 11, fontWeight: '600' }}>{info.label}</Text>
      </View>
    </View>
  );
}
