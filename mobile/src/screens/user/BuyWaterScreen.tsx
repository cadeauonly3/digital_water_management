import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, Alert, TextInput, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { FadeInView } from '../../components/FadeInView';
import { getPrepaidPrice, getWaterBalance, getPurchaseHistory, purchaseWater } from '../../services/prepaidService';
import { getDeviceById } from '../../services/deviceService';
import { getUserByCustomerId } from '../../services/userService';
import { colors, spacing, typography, borderRadius } from '../../constants/theme';
import { formatLiters, formatCurrency, formatRate, safeFormatDate } from '../../utils/format';
import type { DeviceStatus, WaterBalance, WaterPurchase } from '../../types';
import type { UserTabParamList } from '../../navigation/types';

type BuyWaterNavProp = BottomTabNavigationProp<UserTabParamList, 'BuyWater'>;

export function BuyWaterScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<BuyWaterNavProp>();
  const { customerId: authCustomerId, waterUser: initial } = useAuth();

  const [customerId, setCustomerId] = useState<string | null>(authCustomerId);
  const [tapIds, setTapIds] = useState<string[]>([]);
  const [deviceDetails, setDeviceDetails] = useState<Record<string, DeviceStatus>>({});
  const [selectedTap, setSelectedTap] = useState<string | null>(null);
  const [pricePerLiter, setPricePerLiter] = useState(0);
  const [amountInput, setAmountInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [purchasing, setPurchasing] = useState(false);
  const [balance, setBalance] = useState<WaterBalance | null>(null);
  const [purchases, setPurchases] = useState<WaterPurchase[]>([]);

  const amount = parseFloat(amountInput) || 0;
  const calculatedLiters = pricePerLiter > 0 ? amount / pricePerLiter : 0;

  const loadCustomer = useCallback(async () => {
    if (authCustomerId) {
      setCustomerId(authCustomerId);
      return authCustomerId;
    }
    if (initial?.customerId) {
      setCustomerId(initial.customerId);
      return initial.customerId;
    }
    return null;
  }, [authCustomerId, initial?.customerId]);

  const loadTaps = useCallback(async (cid: string) => {
    try {
      const user = await getUserByCustomerId(cid);
      const ids = user?.tapIds && Array.isArray(user.tapIds) ? user.tapIds : [];
      setTapIds(ids);
      return ids;
    } catch {
      setTapIds([]);
      return [];
    }
  }, []);

  const loadDeviceDetails = useCallback(async (ids: string[]) => {
    const next: Record<string, DeviceStatus> = {};
    for (const id of ids) {
      try {
        next[id] = await getDeviceById(id);
      } catch {
        // skip failed
      }
    }
    setDeviceDetails(next);
  }, []);

  const loadPrice = useCallback(async () => {
    try {
      const p = await getPrepaidPrice();
      setPricePerLiter(p.pricePerLiter);
    } catch {
      // keep existing
    }
  }, []);

  const loadBalanceAndHistory = useCallback(async () => {
    try {
      const [bal, hist] = await Promise.all([
        getWaterBalance(),
        getPurchaseHistory(),
      ]);
      setBalance(bal);
      setPurchases(hist);
    } catch {
      // keep existing
    }
  }, []);

  const loadData = useCallback(async () => {
    const cid = await loadCustomer();
    if (!cid) return;
    const ids = await loadTaps(cid);
    await Promise.all([
      loadDeviceDetails(ids),
      loadPrice(),
      loadBalanceAndHistory(),
    ]);
  }, [loadCustomer, loadTaps, loadDeviceDetails, loadPrice, loadBalanceAndHistory]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const handleSelectTap = async (deviceId: string) => {
    setSelectedTap(deviceId);
    setAmountInput('');
    if (!deviceDetails[deviceId]) {
      setLoading(true);
      try {
        const detail = await getDeviceById(deviceId);
        setDeviceDetails((prev) => ({ ...prev, [deviceId]: detail }));
      } catch {
        // keep
      } finally {
        setLoading(false);
      }
    }
  };

  const handlePurchase = async () => {
    if (!selectedTap) {
      Alert.alert(t('invalid'), t('selectTapFirst'));
      return;
    }
    if (amount <= 0) {
      Alert.alert(t('invalid'), t('enterValidAmount'));
      return;
    }
    if (calculatedLiters <= 0) {
      Alert.alert(t('invalid'), t('enterValidAmount'));
      return;
    }

    setPurchasing(true);
    try {
      const liters = amount / pricePerLiter;
      const result = await purchaseWater(liters, amount);
      Alert.alert(
        t('success'),
        `${result.message}\n${formatLiters(result.liters)} ${t('purchasedFor')} ${formatCurrency(amount)}`
      );
      setAmountInput('');
      const [detail, bal, hist] = await Promise.all([
        getDeviceById(selectedTap),
        getWaterBalance(),
        getPurchaseHistory(),
      ]);
      setDeviceDetails((prev) => ({ ...prev, [selectedTap]: detail }));
      setBalance(bal);
      setPurchases(hist);
    } catch (error) {
      Alert.alert(t('error'), error instanceof Error ? error.message : t('purchaseFailed'));
    } finally {
      setPurchasing(false);
    }
  };

  const selectedDetail = selectedTap ? deviceDetails[selectedTap] : null;
  const hasTaps = tapIds.length > 0;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
    >
      <LinearGradient colors={[colors.primaryDeep, colors.primaryDark, colors.primary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.header}>
        <View style={styles.headerRow}>
          <View style={styles.headerIcon}>
            <Ionicons name="water" size={26} color="#fff" />
          </View>
          <View>
            <Text style={styles.headerTitle}>{t('buyPrepaidWater')}</Text>
            <Text style={styles.headerSub}>{t('purchaseWaterInAdvance')}</Text>
          </View>
        </View>
      </LinearGradient>

      <View style={styles.body}>
        <FadeInView delay={150}>
          <Card variant="elevated" style={styles.balanceCard}>
            <View style={styles.balanceRow}>
              <View style={styles.balanceIconWrap}>
                <Ionicons name="water" size={28} color={colors.primary} />
              </View>
              <View style={styles.balanceInfo}>
                <Text style={styles.balanceLabel}>{t('yourWaterBalance')}</Text>
                <Text style={styles.balanceValue}>{formatLiters(balance?.balanceLiters ?? 0)}</Text>
                <Text style={styles.balanceSub}>{t('totalPurchased')}: {formatLiters(balance?.totalPurchasedLiters ?? 0)}</Text>
              </View>
            </View>
          </Card>
        </FadeInView>

        {!hasTaps ? (
          <FadeInView delay={200}>
            <Card variant="elevated" style={styles.noTapCard}>
              <View style={styles.noTapIconWrap}>
                <Ionicons name="alert-circle" size={48} color={colors.warning} />
              </View>
              <Text style={styles.noTapTitle}>{t('noTapRegisteredTitle')}</Text>
              <Text style={styles.noTapDesc}>{t('noTapRegisteredDesc')}</Text>
              <Button
                title={t('goToMyTaps')}
                onPress={() => navigation.navigate('MyTaps')}
                icon="hardware-chip"
                fullWidth
                size="lg"
              />
            </Card>
          </FadeInView>
        ) : (
          <>
            <FadeInView delay={200}>
              <Card variant="elevated" style={styles.tapListCard}>
                <Text style={styles.sectionTitle}>{t('selectTap')}</Text>
                {tapIds.map((id) => {
                  const detail = deviceDetails[id];
                  const isSelected = selectedTap === id;
                  return (
                    <TouchableOpacity
                      key={id}
                      style={[styles.tapOption, isSelected && styles.tapOptionSelected]}
                      onPress={() => handleSelectTap(id)}
                      activeOpacity={0.7}
                    >
                      <View style={[styles.tapOptionDot, isSelected && styles.tapOptionDotSelected]}>
                        <Ionicons
                          name={detail?.online ? 'radio' : 'cloud-offline'}
                          size={14}
                          color="#fff"
                        />
                      </View>
                      <View style={styles.tapOptionInfo}>
                        <Text style={[styles.tapOptionName, isSelected && styles.tapOptionNameSelected]}>
                          {detail?.tapName || id}
                        </Text>
                        <Text style={styles.tapOptionId}>{id}</Text>
                      </View>
                      {isSelected && (
                        <Ionicons name="checkmark-circle" size={22} color={colors.primary} />
                      )}
                    </TouchableOpacity>
                  );
                })}
              </Card>
            </FadeInView>

            {selectedTap && selectedDetail && (
              <FadeInView delay={300}>
                <Card variant="elevated" style={styles.infoCard}>
                  <Text style={styles.sectionTitle}>{t('tapInformation')}</Text>
                  <View style={styles.infoGrid}>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>{t('tapName')}</Text>
                      <Text style={styles.infoValue}>{selectedDetail.tapName || selectedTap}</Text>
                    </View>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>{t('tapId')}</Text>
                      <Text style={styles.infoValue}>{selectedTap}</Text>
                    </View>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>{t('status')}</Text>
                      <View style={[styles.statusBadge, { backgroundColor: selectedDetail.online ? colors.successLight : colors.dangerLight }]}>
                        <Text style={{ color: selectedDetail.online ? colors.success : colors.danger, fontSize: 12, fontWeight: '700' }}>
                          {selectedDetail.online ? t('deviceOnline') : t('offline')}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>{t('valve')}</Text>
                      <View style={[styles.statusBadge, { backgroundColor: selectedDetail.currentValveState === 'OPEN' ? colors.successLight : colors.dangerLight }]}>
                        <Text style={{ color: selectedDetail.currentValveState === 'OPEN' ? colors.success : colors.danger, fontSize: 12, fontWeight: '700' }}>
                          {selectedDetail.currentValveState === 'OPEN' ? t('valveOpen') : t('valveClosed')}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>{t('dispensed')}</Text>
                      <Text style={styles.infoValue}>{formatLiters(selectedDetail.dispensedLiters ?? 0)}</Text>
                    </View>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>{t('cost')}</Text>
                      <Text style={styles.infoValue}>{formatCurrency(selectedDetail.dispensedCost ?? 0)}</Text>
                    </View>
                  </View>
                </Card>
              </FadeInView>
            )}

            {selectedTap && (
              <FadeInView delay={400}>
                <Card variant="elevated" style={styles.buyCard}>
                  <Text style={styles.sectionTitle}>{t('buyWaterForTap')}</Text>
                  {pricePerLiter > 0 && (
                    <Text style={styles.priceText}>
                      {t('price')}: {formatRate(pricePerLiter)}
                    </Text>
                  )}

                  <View style={styles.inputWrap}>
                    <Ionicons name="cash" size={18} color={colors.textSecondary} style={styles.inputIcon} />
                    <TextInput
                      style={styles.input}
                      placeholder={t('enterAmount')}
                      placeholderTextColor={colors.textLight}
                      keyboardType="numeric"
                      value={amountInput}
                      onChangeText={(v) => setAmountInput(v.replace(/[^0-9.]/g, ''))}
                    />
                  </View>

                  {amount > 0 && pricePerLiter > 0 && (
                    <View style={styles.calcPreview}>
                      <View style={styles.calcRow}>
                        <Text style={styles.calcLabel}>{t('youPay')}</Text>
                        <Text style={styles.calcValue}>{formatCurrency(amount)}</Text>
                      </View>
                      <View style={styles.calcDivider} />
                      <View style={styles.calcRow}>
                        <Text style={styles.calcLabel}>{t('youReceive')}</Text>
                        <Text style={[styles.calcValue, styles.calcValueHighlight]}>{formatLiters(calculatedLiters)}</Text>
                      </View>
                      <Text style={styles.calcSub}>
                        {t('atRate')} {formatRate(pricePerLiter)}
                      </Text>
                    </View>
                  )}

                  <Button
                    title={amount > 0 ? `${t('pay')} ${formatCurrency(amount)}` : t('buyWater')}
                    onPress={handlePurchase}
                    loading={purchasing}
                    disabled={purchasing || amount <= 0 || calculatedLiters <= 0}
                    icon="cart"
                    fullWidth
                    size="lg"
                  />
                </Card>
              </FadeInView>
            )}
          </>
        )}

        <FadeInView delay={500}>
          <Text style={styles.sectionTitle}>{t('purchaseHistory')}</Text>
          {purchases.length === 0 ? (
            <Card variant="outlined" style={styles.emptyCard}>
              <Ionicons name="receipt-outline" size={32} color={colors.textLight} />
              <Text style={styles.emptyText}>{t('noPurchasesYet')}</Text>
            </Card>
          ) : (
            purchases.slice(0, 10).map((p, i) => (
              <FadeInView key={p.id} delay={550 + i * 50}>
                <Card variant="elevated" style={styles.purchaseCard}>
                  <View style={styles.purchaseRow}>
                    <LinearGradient colors={[colors.secondary, colors.secondaryLight]} style={styles.purchaseIcon}>
                      <Ionicons name="checkmark-circle" size={16} color="#fff" />
                    </LinearGradient>
                    <View style={styles.purchaseInfo}>
                      <Text style={styles.purchaseLiters}>{formatLiters(p.liters)}</Text>
                      <Text style={styles.purchaseDate}>{safeFormatDate(p.createdAt)}</Text>
                    </View>
                    <Text style={styles.purchaseAmount}>{formatCurrency(p.amount)}</Text>
                  </View>
                </Card>
              </FadeInView>
            ))
          )}
        </FadeInView>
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
  body: { padding: spacing.md, gap: spacing.sm },

  noTapCard: { padding: spacing.xl, alignItems: 'center' },
  noTapIconWrap: { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.warningLight, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  noTapTitle: { ...typography.h3, color: colors.text, marginBottom: spacing.sm },
  noTapDesc: { ...typography.body, color: colors.textSecondary, textAlign: 'center', marginBottom: spacing.lg },

  tapListCard: { padding: spacing.md },
  sectionTitle: { ...typography.h3, color: colors.text, marginBottom: spacing.md },
  tapOption: { flexDirection: 'row', alignItems: 'center', padding: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md, marginBottom: spacing.sm },
  tapOptionSelected: { borderColor: colors.primary, backgroundColor: colors.primaryLight + '10' },
  tapOptionDot: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.textLight, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  tapOptionDotSelected: { backgroundColor: colors.primary },
  tapOptionInfo: { flex: 1 },
  tapOptionName: { ...typography.bodyBold, color: colors.text },
  tapOptionNameSelected: { color: colors.primary },
  tapOptionId: { ...typography.small, color: colors.textSecondary, marginTop: 2 },

  infoCard: { padding: spacing.md },
  infoGrid: { gap: spacing.sm },
  infoRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.xs },
  infoLabel: { ...typography.body, color: colors.textSecondary, flex: 1 },
  infoValue: { ...typography.bodyBold, color: colors.text, flex: 1, textAlign: 'right' },
  statusBadge: { paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: borderRadius.full },

  balanceCard: { padding: spacing.lg },
  balanceRow: { flexDirection: 'row', alignItems: 'center' },
  balanceIconWrap: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primaryLight + '20', alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  balanceInfo: { flex: 1 },
  balanceLabel: { ...typography.caption, color: colors.textSecondary },
  balanceValue: { ...typography.h1, color: colors.primary },
  balanceSub: { ...typography.small, color: colors.textSecondary, marginTop: 2 },
  buyCard: { padding: spacing.md },
  priceText: { ...typography.body, color: colors.textSecondary, marginBottom: spacing.md },
  inputWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md, paddingHorizontal: spacing.md, marginBottom: spacing.md },
  inputIcon: { marginRight: spacing.sm },
  input: { flex: 1, paddingVertical: 14, fontSize: 16, color: colors.text },

  calcPreview: { backgroundColor: colors.surfaceElevated, borderRadius: borderRadius.md, padding: spacing.md, marginBottom: spacing.md, borderWidth: 1, borderColor: colors.border },
  calcRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  calcLabel: { ...typography.body, color: colors.textSecondary },
  calcValue: { ...typography.bodyBold, color: colors.text },
  calcValueHighlight: { color: colors.primary, fontSize: 20 },
  calcDivider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.sm },
  calcSub: { ...typography.small, color: colors.textLight, marginTop: spacing.xs, textAlign: 'right' },
  emptyCard: { padding: spacing.xl, alignItems: 'center' },
  emptyText: { ...typography.body, color: colors.textLight, marginTop: spacing.sm },
  purchaseCard: { padding: spacing.md },
  purchaseRow: { flexDirection: 'row', alignItems: 'center' },
  purchaseIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  purchaseInfo: { flex: 1 },
  purchaseLiters: { ...typography.bodyBold, color: colors.text },
  purchaseDate: { ...typography.small, color: colors.textSecondary, marginTop: 2 },
  purchaseAmount: { ...typography.bodyBold, color: colors.primary },
});
