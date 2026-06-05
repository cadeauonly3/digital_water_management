import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { FadeInView } from '../../components/FadeInView';
import type { UserTabParamList } from '../../navigation/types';
import { getUserByCustomerId, getUserByUid, subscribeToUser, unlinkWaterTap } from '../../services/userService';
import { getDeviceById, sendDeviceCommand, updateDeviceSettings } from '../../services/deviceService';
import { borderRadius, colors, spacing, typography } from '../../constants/theme';
import { formatCurrency, formatLiters, litersToJerrycans as litersToJerrycansUtil, formatJerrycans } from '../../utils/format';
import { useTranslation } from 'react-i18next';
import type { DeviceStatus, WaterUser } from '../../types';

const LITERS_PER_JERRYCAN = 20;
const PRICE_PER_JERRYCAN = 50;
const DEFAULT_PRICE_PER_LITER = PRICE_PER_JERRYCAN / LITERS_PER_JERRYCAN;

interface TimelineEvent {
  id: string;
  time: Date;
  type: 'valve_open' | 'valve_close' | 'water_used' | 'allowance_set' | 'allowance_removed' | 'reset' | 'test_mode_on' | 'test_mode_off' | 'tap_deleted';
  label: string;
  amount?: number;
}

function formatTime(d: Date): string {
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function litersToJerrycans(liters: number, litersPerJerrycan: number = 20): string {
  return (liters / litersPerJerrycan).toFixed(1);
}

function eventIcon(type: TimelineEvent['type']): keyof typeof Ionicons.glyphMap {
  switch (type) {
    case 'valve_open': return 'lock-open';
    case 'valve_close': return 'lock-closed';
    case 'water_used': return 'water';
    case 'allowance_set': return 'pencil';
    case 'allowance_removed': return 'trash';
    case 'reset': return 'refresh';
    case 'test_mode_on': return 'flask';
    case 'test_mode_off': return 'hardware-chip';
    case 'tap_deleted': return 'remove-circle';
  }
}

function eventColor(type: TimelineEvent['type']): string {
  switch (type) {
    case 'valve_open': return colors.success;
    case 'valve_close': return colors.danger;
    case 'water_used': return colors.secondary;
    case 'allowance_set': return colors.primary;
    case 'allowance_removed': return colors.danger;
    case 'reset': return colors.warning;
    case 'test_mode_on': return colors.accent;
    case 'test_mode_off': return colors.textSecondary;
    case 'tap_deleted': return colors.danger;
  }
}

type Props = {
  navigation: BottomTabNavigationProp<UserTabParamList, 'Report'>;
};

export function WaterTrackerScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const { customerId: authCustomerId, waterUser: initial, user: sessionUser } = useAuth();
  const [user, setUser] = useState<WaterUser | null>(initial);
  const [customerId, setCustomerId] = useState<string | null>(authCustomerId);

  const [testMode, setTestMode] = useState(false);
  const [simulatedLiters, setSimulatedLiters] = useState(0);
  const [events, setEvents] = useState<TimelineEvent[]>([]);
  const [dailyAllowance, setDailyAllowance] = useState<number | null>(null);
  const [allowanceInput, setAllowanceInput] = useState('');
  const [editingAllowance, setEditingAllowance] = useState(false);

  const [realLiters, setRealLiters] = useState(0);
  const [realCost, setRealCost] = useState(0);
  const [deviceOnline, setDeviceOnline] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [deviceDetails, setDeviceDetails] = useState<Record<string, DeviceStatus>>({});
  const [busyDeviceId, setBusyDeviceId] = useState<string | null>(null);
  const [tapAllowanceDrafts, setTapAllowanceDrafts] = useState<Record<string, string>>({});
  const [allowanceMessage, setAllowanceMessage] = useState<string | null>(null);

  const todayLiters = testMode ? simulatedLiters : realLiters;
  const todayJerrycans = litersToJerrycans(todayLiters);
  const pricePerLiter = user?.pricePerLiter ?? DEFAULT_PRICE_PER_LITER;
  const todayCost = todayLiters * pricePerLiter;
  const allowancePct = dailyAllowance && dailyAllowance > 0 ? Math.min(100, (todayLiters / dailyAllowance) * 100) : 0;
  const allowanceReached = dailyAllowance !== null && dailyAllowance > 0 && todayLiters >= dailyAllowance;

  const tapIds = user?.tapIds && Array.isArray(user.tapIds) ? user.tapIds : [];

  const addEvent = useCallback((type: TimelineEvent['type'], label: string, amount?: number) => {
    const event: TimelineEvent = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      time: new Date(),
      type,
      label,
      amount,
    };
    setEvents((prev) => [event, ...prev]);
  }, []);

  const loadUser = useCallback(async (activeCustomerId: string) => {
    const refreshed = await getUserByCustomerId(activeCustomerId);
    if (refreshed) {
      setUser({
        ...refreshed,
        tapIds: Array.isArray(refreshed.tapIds) ? refreshed.tapIds : [],
      });
    }
  }, []);

  useEffect(() => {
    if (!customerId) {
      const getCid = async () => {
        if (authCustomerId) { setCustomerId(authCustomerId); return; }
        if (initial?.customerId) { setCustomerId(initial.customerId); return; }
        if (sessionUser?.uid) {
          const waterUserData = await getUserByUid(sessionUser.uid);
          if (waterUserData?.customerId) setCustomerId(waterUserData.customerId);
        }
      };
      void getCid();
      return;
    }
    const unsub = subscribeToUser(customerId, (u) => {
      if (u) {
        const normalized = { ...u, tapIds: Array.isArray(u.tapIds) ? u.tapIds : [] };
        setUser(normalized);
      }
    });
    return unsub;
  }, [customerId, initial?.customerId, authCustomerId, sessionUser?.uid]);

  const loadDevices = useCallback(async (ids: string[]) => {
    let total = 0;
    let cost = 0;
    let online = false;
    const results = await Promise.all(ids.map((id) => getDeviceById(id).catch((err: any) => {
      if (err?.response?.status === 403) {
        console.warn(`Device ${id} deleted - filtering from polling`);
        setUser((u) => u ? { ...u, tapIds: (u.tapIds ?? []).filter(tid => tid !== id) } : u);
      }
      return null;
    })));
    const nextDetails: Record<string, DeviceStatus> = {};
    const validIds: string[] = [];
    for (let i = 0; i < ids.length; i++) {
      const dev = results[i];
      if (!dev) continue;
      validIds.push(ids[i]);
      nextDetails[ids[i]] = dev;
      total += dev.dispensedLiters ?? 0;
      cost += dev.dispensedCost ?? 0;
      if (dev.online) online = true;
    }
    setDeviceDetails(nextDetails);
    setRealLiters(total);
    setRealCost(cost);
    setDeviceOnline(online);
    setTapAllowanceDrafts((prev) => {
      const next = { ...prev };
      validIds.forEach((id) => {
        const detail = nextDetails[id];
        if (detail && prev[id] === undefined) {
          next[id] = detail.allowedLiters === null || detail.allowedLiters === undefined ? '' : String(detail.allowedLiters);
        }
      });
      return next;
    });
  }, []);

  useEffect(() => {
    if (testMode || !tapIds.length) return;
    let active = true;
    const poll = async (backoff = 0) => {
      if (!active) return;
      try {
        await loadDevices(tapIds);
        await loadUser(customerId!);
        if (backoff > 0) { backoff = 0; }
      } catch (error) {
        const next = backoff < 60000 ? (backoff || 5000) * 2 : 60000;
        setTimeout(() => { if (active) void poll(next); }, next);
        return;
      }
      if (active) setTimeout(() => void poll(), 5000);
    };
    void poll();
    return () => { active = false; };
  }, [testMode, tapIds, loadDevices, loadUser, customerId]);

  useEffect(() => {
    if (!testMode) return;
    addEvent('test_mode_on', `${t('testMode')} activated`);
    return () => {
      addEvent('test_mode_off', `${t('testMode')} deactivated, switched to device`);
    };
  }, [testMode]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    if (!testMode && tapIds.length > 0) {
      void loadDevices(tapIds).finally(() => setRefreshing(false));
    } else {
      setTimeout(() => setRefreshing(false), 1000);
    }
  }, [testMode, tapIds, loadDevices]);

  const handleGlobalSetAllowance = async () => {
    const val = parseFloat(allowanceInput);
    if (isNaN(val) || val <= 0) {
      Alert.alert(t('invalid'), 'Enter a valid allowance in liters');
      return;
    }
    setDailyAllowance(val);
    setEditingAllowance(false);
    addEvent('allowance_set', `${t('allowanceSet', { liters: formatLiters(val) })} (${litersToJerrycans(val)} ${t('jerrycans')})`, val);

    if (!testMode && tapIds.length > 0) {
      let synced = 0;
      for (const id of tapIds) {
        try {
          await updateDeviceSettings(id, { allowedLiters: val });
          const updated = await getDeviceById(id);
          setDeviceDetails((prev) => ({ ...prev, [id]: updated }));
          setTapAllowanceDrafts((prev) => ({
            ...prev,
            [id]: String(updated.allowedLiters ?? ''),
          }));
          synced++;
        } catch { }
      }
      setAllowanceMessage(`${t('allowanceSet', { liters: formatLiters(val) })} on ${synced} tap(s)`);
    } else {
      setAllowanceMessage(t('allowanceSet', { liters: formatLiters(val) }));
    }
    setTimeout(() => setAllowanceMessage(null), 3000);
  };

  const handleGlobalRemoveAllowance = () => {
    Alert.alert(t('allowanceRemoved'), t('allowanceRemoved'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('remove'),
        style: 'destructive',
        onPress: async () => {
          setDailyAllowance(null);
          setAllowanceInput('');
          setEditingAllowance(false);
          addEvent('allowance_removed', t('allowanceRemoved'));
          if (!testMode && tapIds.length > 0) {
            let synced = 0;
            for (const id of tapIds) {
              try {
                await updateDeviceSettings(id, { allowedLiters: null });
                const updated = await getDeviceById(id);
                setDeviceDetails((prev) => ({ ...prev, [id]: updated }));
                setTapAllowanceDrafts((prev) => ({ ...prev, [id]: '' }));
                synced++;
              } catch { }
            }
            Alert.alert(t('allowanceRemoved'), `Cleared from ${synced} tap(s).`);
          }
        },
      },
    ]);
  };

  const handleTapValveAction = async (deviceId: string, valveCommand: 'OPEN' | 'CLOSE') => {
    setBusyDeviceId(deviceId);
    try {
      await sendDeviceCommand(deviceId, 'set_valve', { valveCommand });
      const updated = await getDeviceById(deviceId);
      setDeviceDetails((prev) => ({ ...prev, [deviceId]: updated }));
      const tapName = updated.tapName || deviceId;
      addEvent(
        valveCommand === 'OPEN' ? 'valve_open' : 'valve_close',
        `${tapName}: ${t('valve')} ${valveCommand === 'OPEN' ? 'opened' : 'closed'}`
      );
    } catch (error) {
      Alert.alert(t('error'), error instanceof Error ? error.message : 'Failed to update valve');
    } finally {
      setBusyDeviceId(null);
    }
  };

  const handleTapAllowanceSave = async (deviceId: string) => {
    setBusyDeviceId(deviceId);
    try {
      const allowedText = tapAllowanceDrafts[deviceId]?.trim() ?? '';
      const allowedLiters = allowedText ? Number(allowedText) : null;
      await updateDeviceSettings(deviceId, { allowedLiters });
      const updated = await getDeviceById(deviceId);
      setDeviceDetails((prev) => ({ ...prev, [deviceId]: updated }));
      setTapAllowanceDrafts((prev) => ({
        ...prev,
        [deviceId]: updated.allowedLiters === null || updated.allowedLiters === undefined ? '' : String(updated.allowedLiters),
      }));
      const tapName = updated.tapName || deviceId;
      if (allowedLiters !== null) {
        addEvent('allowance_set', `${tapName}: ${t('allowanceSet', { liters: formatLiters(allowedLiters) })} (${litersToJerrycans(allowedLiters)} ${t('jerrycans')})`, allowedLiters);
        Alert.alert(t('success'), `${tapName}: allowance set to ${formatLiters(allowedLiters)}`);
      } else {
        addEvent('allowance_removed', `${tapName}: ${t('allowanceRemoved')}`);
        Alert.alert(t('success'), `${tapName}: allowance cleared`);
      }
    } catch (error) {
      Alert.alert(t('error'), error instanceof Error ? error.message : 'Failed to update allowance');
    } finally {
      setBusyDeviceId(null);
    }
  };

  const handleTapDelete = (deviceId: string) => {
    if (!customerId) {
      Alert.alert(t('error'), 'Customer profile not loaded. Try again.');
      return;
    }
    const detail = deviceDetails[deviceId];
    const tapName = user?.tapDetails?.find(td => td.deviceId === deviceId)?.tapName || detail?.tapName || deviceId;
    Alert.alert(`Remove ${tapName}?`, t('removeTapMessage'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('remove'),
        style: 'destructive',
        onPress: async () => {
          try {
            await unlinkWaterTap(customerId, deviceId);
          } catch (error) {
            Alert.alert(t('error'), error instanceof Error ? error.message : 'Failed to remove tap');
            return;
          }
          setDeviceDetails((prev) => {
            const next = { ...prev };
            delete next[deviceId];
            return next;
          });
          setUser((prev) => prev ? { ...prev, tapIds: (prev.tapIds ?? []).filter((id) => id !== deviceId) } : prev);
          try {
            await loadUser(customerId);
          } catch { }
          addEvent('tap_deleted', `${tapName} removed from account`);
        },
      },
    ]);
  };

  const handleSimulateWater = (liters: number) => {
    setSimulatedLiters((prev) => {
      if (dailyAllowance !== null && dailyAllowance > 0 && prev >= dailyAllowance) {
        addEvent('valve_close', `${t('valve')} closed (${t('allowanceReached')})`);
        return prev;
      }
      const next = prev + liters;
      if (dailyAllowance !== null && dailyAllowance > 0 && next >= dailyAllowance) {
        const clamped = dailyAllowance - prev;
        const jerrycans = clamped / LITERS_PER_JERRYCAN;
        const label = jerrycans >= 1
          ? `${formatLiters(clamped)} used (${jerrycans.toFixed(1)} ${jerrycans !== 1 ? t('jerrycans') : t('jerrycan')})`
          : `${formatLiters(clamped)} used`;
        addEvent('water_used', label, clamped);
        addEvent('valve_close', `${t('valve')} closed (${t('allowanceReached')})`);
        return dailyAllowance;
      }
      const jerrycans = liters / LITERS_PER_JERRYCAN;
      const label = jerrycans >= 1
        ? `${formatLiters(liters)} used (${jerrycans.toFixed(1)} ${jerrycans !== 1 ? t('jerrycans') : t('jerrycan')})`
        : `${formatLiters(liters)} used`;
      addEvent('water_used', label, liters);
      return next;
    });
  };

  const handleSimulateValve = (action: 'OPEN' | 'CLOSE') => {
    if (action === 'OPEN' && dailyAllowance !== null && dailyAllowance > 0 && simulatedLiters >= dailyAllowance) {
      Alert.alert(t('allowanceReached'), t('allowanceReached'));
      return;
    }
    addEvent(action === 'OPEN' ? 'valve_open' : 'valve_close', `${t('valve')} ${action === 'OPEN' ? 'opened' : 'closed'}`);
  };

  const handleReset = () => {
    Alert.alert(t('resetToday'), t('resetToday'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: 'Reset',
        style: 'destructive',
        onPress: () => {
          setSimulatedLiters(0);
          setEvents([]);
          addEvent('reset', t('resetToday'));
        },
      },
    ]);
  };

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
        <View style={styles.headerRow}>
          <View style={styles.headerIcon}>
            <Ionicons name="speedometer" size={26} color="#fff" />
          </View>
          <View>
            <Text style={styles.headerTitle}>{t('waterTracker')}</Text>
            <Text style={styles.headerSub}>
              {testMode ? t('simulationMode') : (deviceOnline ? t('liveFromDevice') : t('noDeviceData'))}
            </Text>
          </View>
        </View>
        <View style={styles.headerAppRow}>
          <Ionicons name="water" size={10} color="rgba(255,255,255,0.5)" />
          <Text style={styles.headerAppName}>{t('appSubtitle')}</Text>
          <Text style={styles.headerDate}>{new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</Text>
        </View>
      </LinearGradient>

      <View style={styles.body}>
        <FadeInView delay={200}>
          <Card variant="elevated" style={styles.usageCard}>
            <View style={styles.usageHeader}>
              <Ionicons name="water" size={22} color={colors.primary} />
              <Text style={styles.sectionTitle}>{t('todayUsage')}</Text>
            </View>
            <View style={styles.usageDisplay}>
              <View style={styles.usageMain}>
                <Text style={styles.usageLiters}>{formatLiters(todayLiters)}</Text>
                <Text style={styles.usageJerrycans}>
                  {todayJerrycans} {parseFloat(todayJerrycans) !== 1 ? t('jerrycans') : t('jerrycan')}
                </Text>
              </View>
            </View>
            {dailyAllowance !== null && dailyAllowance > 0 && (
              <View style={styles.allowanceBarWrap}>
                <View style={styles.allowanceBarBg}>
                  <View
                    style={[
                      styles.allowanceBarFill,
                      {
                        width: `${Math.min(100, allowancePct)}%`,
                        backgroundColor: allowanceReached ? colors.danger : colors.primary,
                      },
                    ]}
                  />
                </View>
                <View style={styles.allowanceBarLabels}>
                  <Text style={[styles.allowanceBarText, allowanceReached && { color: colors.danger }]}>
                    {formatLiters(todayLiters)} / {formatLiters(dailyAllowance)}
                  </Text>
                  <Text style={styles.allowanceBarText}>{allowancePct.toFixed(0)}%</Text>
                </View>
                {allowanceReached && (
                  <View style={styles.allowanceReachedBadge}>
                    <Ionicons name="alert-circle" size={14} color="#fff" />
                    <Text style={styles.allowanceReachedText}>{t('allowanceReached')}</Text>
                  </View>
                )}
              </View>
            )}
          </Card>
        </FadeInView>

        <View style={styles.row}>
          <FadeInView delay={300} style={{ flex: 1 }}>
            <Card variant="elevated" style={styles.statCard}>
              <Ionicons name="water" size={20} color={colors.secondary} />
              <Text style={styles.statValue}>{todayJerrycans}</Text>
              <Text style={styles.statLabel}>{t('jerrycans')}</Text>
            </Card>
          </FadeInView>
          <FadeInView delay={350} style={{ flex: 1 }}>
            <Card variant="elevated" style={styles.statCard}>
              <Ionicons name="cash" size={20} color={colors.success} />
              <Text style={styles.statValue}>{formatCurrency(todayCost)}</Text>
              <Text style={styles.statLabel}>{t('todayCost')}</Text>
            </Card>
          </FadeInView>
        </View>

        <FadeInView delay={400}>
          <Card variant="elevated" style={styles.allowanceCard}>
            <View style={styles.cardHeader}>
              <Ionicons name="options" size={18} color={colors.primary} />
              <Text style={styles.sectionTitle}>{t('dailyAllowance')}</Text>
            </View>
            {allowanceMessage && (
              <Text style={styles.allowanceMessage}>{allowanceMessage}</Text>
            )}
            {!editingAllowance && dailyAllowance === null && (
              <TouchableOpacity
                style={styles.addAllowanceBtn}
                onPress={() => {
                  setEditingAllowance(true);
                  setAllowanceInput('');
                }}
              >
                <Ionicons name="add-circle-outline" size={20} color={colors.primary} />
                <Text style={styles.addAllowanceText}>{t('setDailyAllowance')}</Text>
              </TouchableOpacity>
            )}
            {!editingAllowance && dailyAllowance !== null && (
              <View>
                <View style={styles.allowanceDisplay}>
                  <View style={styles.allowanceInfo}>
                    <Text style={styles.allowanceValue}>{formatLiters(dailyAllowance)}</Text>
                    <Text style={styles.allowanceSub}>{litersToJerrycans(dailyAllowance)} {t('jerrycans')}</Text>
                  </View>
                  <View style={styles.allowanceActions}>
                    <TouchableOpacity
                      style={styles.allowanceActionBtn}
                      onPress={() => {
                        setEditingAllowance(true);
                        setAllowanceInput(String(dailyAllowance));
                      }}
                    >
                      <Ionicons name="pencil" size={16} color={colors.primary} />
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.allowanceActionBtn} onPress={handleGlobalRemoveAllowance}>
                      <Ionicons name="trash-outline" size={16} color={colors.danger} />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            )}
            {editingAllowance && (
              <View>
                <View style={styles.inputWrap}>
                  <Ionicons name="water" size={18} color={colors.textSecondary} style={styles.inputIcon} />
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. 100 (liters)"
                    placeholderTextColor={colors.textLight}
                    keyboardType="numeric"
                    value={allowanceInput}
                    onChangeText={(v) => setAllowanceInput(v.replace(/[^0-9.]/g, ''))}
                    autoFocus
                  />
                </View>
                {!!allowanceInput && !isNaN(parseFloat(allowanceInput)) && parseFloat(allowanceInput) > 0 && (
                  <Text style={styles.allowancePreview}>
                    {litersToJerrycans(parseFloat(allowanceInput))} {parseFloat(litersToJerrycans(parseFloat(allowanceInput))) !== 1 ? t('jerrycans') : t('jerrycan')} ·                     {formatCurrency(parseFloat(allowanceInput) * pricePerLiter)} {t('allowanceReached')}
                  </Text>
                )}
                <View style={styles.allowanceEditRow}>
                  <Button title={t('save')} onPress={handleGlobalSetAllowance} size="sm" icon="checkmark" />
                  <Button title={t('cancel')} variant="outline" onPress={() => setEditingAllowance(false)} size="sm" />
                </View>
              </View>
            )}
          </Card>
        </FadeInView>

        {!testMode && tapIds.length > 0 && (
          <FadeInView delay={430}>
            <Text style={styles.tapsSectionTitle}>{t('wateringTaps')} ({tapIds.length})</Text>
            {tapIds.map((id, index) => {
              const detail = deviceDetails[id];
              const limitReached = detail?.controlState?.limitReached;
              const tapName = user?.tapDetails?.find(td => td.deviceId === id)?.tapName || detail?.tapName || '';
              const valveState = detail?.controlState?.valveCommand || detail?.currentValveState || 'CLOSED';
              const isOpen = valveState === 'OPEN';
              const currentAllowance = detail?.allowedLiters;
              return (
                <FadeInView delay={460 + index * 60} key={id}>
                  <Card variant="elevated" style={styles.tapCard}>
                    <View style={styles.tapTopRow}>
                      <View style={styles.tapTitleWrap}>
                        <LinearGradient
                          colors={detail?.online ? [colors.success, '#22C55E'] : [colors.textLight, colors.textSecondary]}
                          style={styles.tapDot}
                        >
                          <Ionicons name={detail?.online ? 'radio' : 'cloud-offline'} size={12} color="#fff" />
                        </LinearGradient>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.tapTitle} numberOfLines={1}>{tapName || id}</Text>
                          {tapName && <Text style={styles.tapSubtitle}>ID: {id}</Text>}
                        </View>
                      </View>
                      <TouchableOpacity onPress={() => handleTapDelete(id)} style={styles.tapDeleteBtn}>
                        <Ionicons name="trash-outline" size={18} color={colors.danger} />
                      </TouchableOpacity>
                    </View>

                    <View style={styles.valveStatusRow}>
                      <View style={[styles.valveBadge, isOpen ? styles.valveOpen : styles.valveClosed]}>
                        <Ionicons name={isOpen ? 'lock-open' : 'lock-closed'} size={14} color="#fff" />
                        <Text style={styles.valveBadgeText}>{isOpen ? t('valveOpen') : t('valveClosed')}</Text>
                      </View>
                      <Text style={styles.tapMetric}>{t('flow')}: {Number(detail?.flowRateLpm ?? 0).toFixed(2)} L/min</Text>
                    </View>

                    <View style={styles.tapMetrics}>
                      <Text style={styles.tapMetric}>{t('used')}: {formatLiters(detail?.dispensedLiters ?? 0)}</Text>
                      <Text style={styles.tapMetric}>{t('cost')}: {formatCurrency(detail?.dispensedCost ?? 0)}</Text>
                    </View>

                    {currentAllowance !== undefined && currentAllowance !== null && (
                      <Text style={styles.tapAllowanceCurrent}>{t('allowance')}: {formatLiters(currentAllowance)}</Text>
                    )}

                    {limitReached && (
                      <View style={styles.warningBox}>
                        <Ionicons name="alert-circle" size={14} color={colors.danger} />
                        <Text style={styles.warningText}>{t('allowanceReached')}</Text>
                      </View>
                    )}

                    <View style={styles.tapInputRow}>
                      <View style={styles.tapInputWrap}>
                        <Ionicons name="water" size={16} color={colors.textSecondary} />
                        <TextInput
                          style={styles.tapInput}
                          placeholder={t('allowance')}
                          placeholderTextColor={colors.textLight}
                          keyboardType="numeric"
                          value={tapAllowanceDrafts[id] ?? ''}
                          onChangeText={(v) => setTapAllowanceDrafts((prev) => ({ ...prev, [id]: v.replace(/[^0-9.]/g, '') }))}
                        />
                      </View>
                      <TouchableOpacity style={styles.tapAllowanceSaveBtn} onPress={() => handleTapAllowanceSave(id)} disabled={busyDeviceId === id}>
                        <Ionicons name={busyDeviceId === id ? 'hourglass' : 'checkmark'} size={16} color={colors.primary} />
                      </TouchableOpacity>
                    </View>

                    <View style={styles.tapActionRow}>
                      <Button title={t('open')} size="sm" onPress={() => handleTapValveAction(id, 'OPEN')} loading={busyDeviceId === id} icon="lock-open" />
                      <Button title={t('close')} size="sm" variant="danger" onPress={() => handleTapValveAction(id, 'CLOSE')} loading={busyDeviceId === id} icon="lock-closed" />
                    </View>
                  </Card>
                </FadeInView>
              );
            })}
          </FadeInView>
        )}

        <FadeInView delay={480}>
          <Card variant="elevated" style={styles.eventsCard}>
            <View style={styles.cardHeader}>
              <Ionicons name="time" size={18} color={colors.primary} />
              <Text style={styles.sectionTitle}>{t('timeline')}</Text>
              <Text style={styles.eventCount}>{events.length} {t('events')}</Text>
            </View>
            {events.length === 0 ? (
              <View style={styles.emptyEvents}>
                <Ionicons name="hourglass-outline" size={28} color={colors.textLight} />
                <Text style={styles.emptyEventsText}>
                  {testMode ? 'Use the simulation controls below to add events' : t('noData')}
                </Text>
              </View>
            ) : (
              events.map((ev) => (
                <View key={ev.id} style={styles.eventRow}>
                  <View style={[styles.eventDot, { backgroundColor: eventColor(ev.type) }]}>
                    <Ionicons name={eventIcon(ev.type)} size={12} color="#fff" />
                  </View>
                  <View style={styles.eventContent}>
                    <Text style={styles.eventLabel}>{ev.label}</Text>
                    <Text style={styles.eventTime}>{formatTime(ev.time)}</Text>
                  </View>
                </View>
              ))
            )}
          </Card>
        </FadeInView>

        <FadeInView delay={500}>
          <Card variant="elevated" style={styles.testCard}>
            <View style={styles.testHeader}>
              <View style={styles.cardHeader}>
                <Ionicons name="flask" size={18} color={testMode ? colors.accent : colors.textSecondary} />
                <Text style={styles.sectionTitle}>{t('testMode')}</Text>
              </View>
              <View style={styles.testToggle}>
                <Text style={styles.testToggleLabel}>{testMode ? 'ON' : 'OFF'}</Text>
                <Switch
                  value={testMode}
                  onValueChange={setTestMode}
                  trackColor={{ false: colors.border, true: colors.primaryLight }}
                  thumbColor={testMode ? colors.primary : colors.textLight}
                />
              </View>
            </View>
            <Text style={styles.testDesc}>
              {testMode
                ? 'Simulating water usage. Real device data is ignored.'
                : 'Toggle ON to simulate water usage without a real device.'
              }
            </Text>
            {testMode && (
              <View style={styles.testControls}>
                <Text style={styles.testControlsTitle}>{t('simulationMode')}:</Text>
                <View style={styles.testBtnRow}>
                  <Button title="+1 L" size="sm" onPress={() => handleSimulateWater(1)} icon="add" />
                  <Button title="+5 L" size="sm" onPress={() => handleSimulateWater(5)} icon="add" />
                  <Button title="+20 L (1 Jerry)" size="sm" onPress={() => handleSimulateWater(LITERS_PER_JERRYCAN)} icon="add" />
                </View>
                <Text style={styles.testControlsTitle}>{t('valve')}:</Text>
                <View style={styles.testBtnRow}>
                  <Button title={t('openValve')} size="sm" onPress={() => handleSimulateValve('OPEN')} icon="lock-open" />
                  <Button title={t('closeValve')} size="sm" variant="danger" onPress={() => handleSimulateValve('CLOSE')} icon="lock-closed" />
                </View>
                <Button title={t('resetToday')} variant="outline" onPress={handleReset} fullWidth icon="refresh" style={styles.resetBtn} />
              </View>
            )}
          </Card>
        </FadeInView>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: spacing.xl },
  header: {
    paddingTop: 40,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
    borderBottomLeftRadius: borderRadius.xxl,
    borderBottomRightRadius: borderRadius.xxl,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  headerIcon: { width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center', marginRight: spacing.md, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  headerTitle: { ...typography.h2, color: '#fff' },
  headerSub: { fontSize: 13, color: 'rgba(255,255,255,0.7)', marginTop: 2 },
  headerAppRow: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)', gap: 4 },
  headerAppName: { fontSize: 10, color: 'rgba(255,255,255,0.5)', fontWeight: '500' },
  headerDate: { fontSize: 10, color: 'rgba(255,255,255,0.5)', fontWeight: '500', marginLeft: 'auto' },
  body: { padding: spacing.md, gap: spacing.sm },
  usageCard: { padding: spacing.lg },
  usageHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
  usageDisplay: { alignItems: 'center', paddingVertical: spacing.sm },
  usageMain: { alignItems: 'center' },
  usageLiters: { ...typography.display, color: colors.primary, fontSize: 44 },
  usageJerrycans: { ...typography.body, color: colors.textSecondary, marginTop: spacing.xs },
  allowanceBarWrap: { marginTop: spacing.md },
  allowanceBarBg: { height: 10, backgroundColor: colors.border, borderRadius: 5, overflow: 'hidden' },
  allowanceBarFill: { height: 10, borderRadius: 5 },
  allowanceBarLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.xs },
  allowanceBarText: { ...typography.small, color: colors.textSecondary },
  allowanceReachedBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: spacing.sm,
    backgroundColor: colors.danger, borderRadius: borderRadius.full, paddingHorizontal: spacing.sm, paddingVertical: 4, alignSelf: 'flex-start',
  },
  allowanceReachedText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  row: { flexDirection: 'row', gap: spacing.sm },
  statCard: { flex: 1, alignItems: 'center', paddingVertical: spacing.lg },
  statValue: { ...typography.h2, color: colors.text, marginTop: spacing.sm },
  statLabel: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  sectionTitle: { fontSize: 15, fontWeight: '600', color: colors.text, flex: 1 },
  allowanceCard: { padding: spacing.md },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  addAllowanceBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.md },
  addAllowanceText: { ...typography.body, color: colors.primary, fontWeight: '600' },
  allowanceMessage: { ...typography.small, color: colors.success, marginBottom: spacing.sm, textAlign: 'center' },
  allowanceDisplay: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  allowanceInfo: { flex: 1 },
  allowanceValue: { ...typography.h2, color: colors.primary },
  allowanceSub: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  allowanceActions: { flexDirection: 'row', gap: spacing.sm },
  allowanceActionBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceElevated, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  inputWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md, paddingHorizontal: spacing.md, marginBottom: spacing.sm },
  inputIcon: { marginRight: spacing.sm },
  input: { flex: 1, paddingVertical: 12, fontSize: 16, color: colors.text },
  allowancePreview: { ...typography.small, color: colors.textSecondary, marginBottom: spacing.sm },
  allowanceEditRow: { flexDirection: 'row', gap: spacing.sm },
  tapsSectionTitle: { ...typography.h3, color: colors.text, marginTop: spacing.sm, marginBottom: spacing.xs },
  tapCard: { padding: spacing.md },
  tapTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  tapTitleWrap: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  tapDot: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginRight: spacing.sm },
  tapTitle: { ...typography.bodyBold, color: colors.text, flex: 1 },
  tapSubtitle: { ...typography.small, color: colors.textSecondary, marginTop: 1 },
  tapDeleteBtn: { padding: spacing.xs },
  valveStatusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  valveBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: borderRadius.full },
  valveOpen: { backgroundColor: colors.success },
  valveClosed: { backgroundColor: colors.danger },
  valveBadgeText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  tapAllowanceCurrent: { ...typography.small, color: colors.textSecondary, marginBottom: spacing.xs },
  tapMetrics: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.sm },
  tapMetric: { ...typography.small, color: colors.textSecondary, backgroundColor: colors.surfaceElevated, paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: borderRadius.sm, overflow: 'hidden' },
  warningBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, padding: spacing.sm, backgroundColor: colors.dangerLight, borderRadius: borderRadius.md, marginBottom: spacing.sm },
  warningText: { ...typography.small, color: colors.danger, flex: 1 },
  tapInputRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: spacing.sm },
  tapInputWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md, paddingHorizontal: spacing.sm },
  tapInput: { flex: 1, paddingVertical: 8, fontSize: 14, color: colors.text, marginLeft: spacing.xs },
  tapAllowanceSaveBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceElevated, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.primary },
  tapActionRow: { flexDirection: 'row', gap: spacing.xs },
  eventsCard: { padding: spacing.md, maxHeight: 320 },
  eventCount: { ...typography.small, color: colors.textLight },
  emptyEvents: { alignItems: 'center', paddingVertical: spacing.lg },
  emptyEventsText: { ...typography.caption, color: colors.textLight, marginTop: spacing.sm, textAlign: 'center' },
  eventRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: spacing.md },
  eventDot: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginRight: spacing.sm, marginTop: 2 },
  eventContent: { flex: 1 },
  eventLabel: { ...typography.caption, color: colors.text, fontWeight: '500' },
  eventTime: { ...typography.small, color: colors.textLight, marginTop: 2 },
  testCard: { padding: spacing.md },
  testHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  testToggle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  testToggleLabel: { ...typography.bodyBold, color: colors.text, fontSize: 13 },
  testDesc: { ...typography.caption, color: colors.textSecondary, marginTop: spacing.xs, marginBottom: spacing.sm },
  testControls: { marginTop: spacing.sm },
  testControlsTitle: { ...typography.caption, color: colors.text, fontWeight: '600', marginBottom: spacing.xs },
  testBtnRow: { flexDirection: 'row', gap: spacing.xs, marginBottom: spacing.md },
  resetBtn: { marginTop: spacing.xs },
});
