import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, Alert, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { FadeInView } from '../../components/FadeInView';
import { getWaterBalance, purchaseWater, getPurchaseHistory, getPrepaidPrice } from '../../services/prepaidService';
import { colors, spacing, typography, borderRadius } from '../../constants/theme';
import { formatLiters, formatCurrency } from '../../utils/format';
import type { WaterBalance, WaterPurchase } from '../../types';

export function BuyWaterScreen() {
  const { customerId } = useAuth();
  const [balance, setBalance] = useState<WaterBalance | null>(null);
  const [purchases, setPurchases] = useState<WaterPurchase[]>([]);
  const [pricePerLiter, setPricePerLiter] = useState(2.5);
  const [litersInput, setLitersInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = async () => {
    try {
      const [bal, hist, price] = await Promise.all([
        getWaterBalance(),
        getPurchaseHistory(),
        getPrepaidPrice(),
      ]);
      setBalance(bal);
      setPurchases(hist);
      setPricePerLiter(price.pricePerLiter);
    } catch (error) {
      console.error('Failed to load data:', error);
    }
  };

  useEffect(() => {
    if (!customerId) return;
    void loadData();
  }, [customerId]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const liters = parseFloat(litersInput) || 0;
  const totalCost = liters * pricePerLiter;

  const handlePurchase = async () => {
    if (liters <= 0) {
      Alert.alert('Invalid', 'Enter a valid amount of liters');
      return;
    }
    setLoading(true);
    try {
      const result = await purchaseWater(liters, totalCost);
      Alert.alert('Success', result.message);
      setLitersInput('');
      await loadData();
    } catch (error) {
      Alert.alert('Error', error instanceof Error ? error.message : 'Purchase failed');
    } finally {
      setLoading(false);
    }
  };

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
            <Text style={styles.headerTitle}>Buy Prepaid Water</Text>
            <Text style={styles.headerSub}>Purchase water in advance</Text>
          </View>
        </View>
      </LinearGradient>

      <View style={styles.body}>
        <FadeInView delay={200}>
          <Card variant="elevated" style={styles.balanceCard}>
            <View style={styles.balanceRow}>
              <View style={styles.balanceIconWrap}>
                <Ionicons name="water" size={28} color={colors.primary} />
              </View>
              <View style={styles.balanceInfo}>
                <Text style={styles.balanceLabel}>Your Water Balance</Text>
                <Text style={styles.balanceValue}>{formatLiters(balance?.balanceLiters ?? 0)}</Text>
                <Text style={styles.balanceSub}>Total purchased: {formatLiters(balance?.totalPurchasedLiters ?? 0)}</Text>
              </View>
            </View>
          </Card>
        </FadeInView>

        <FadeInView delay={300}>
          <Card variant="elevated" style={styles.buyCard}>
            <Text style={styles.sectionTitle}>Buy Water</Text>
            <Text style={styles.priceText}>Price: {formatCurrency(pricePerLiter)} / L</Text>

            <View style={styles.inputWrap}>
              <Ionicons name="water" size={18} color={colors.textSecondary} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Enter liters"
                placeholderTextColor={colors.textLight}
                keyboardType="numeric"
                value={litersInput}
                onChangeText={(v) => setLitersInput(v.replace(/[^0-9.]/g, ''))}
              />
            </View>

            {liters > 0 && (
              <View style={styles.costPreview}>
                <Text style={styles.costText}>Cost: {formatCurrency(totalCost)}</Text>
                <Text style={styles.costSub}>{formatLiters(liters)} at {formatCurrency(pricePerLiter)}/L</Text>
              </View>
            )}

            <Button
              title={`Buy ${liters > 0 ? formatLiters(liters) : 'Water'}`}
              onPress={handlePurchase}
              loading={loading}
              disabled={loading || liters <= 0}
              icon="cart"
              fullWidth
              size="lg"
            />
          </Card>
        </FadeInView>

        <FadeInView delay={400}>
          <Text style={styles.sectionTitle}>Purchase History</Text>
          {purchases.length === 0 ? (
            <Card variant="outlined" style={styles.emptyCard}>
              <Ionicons name="receipt-outline" size={32} color={colors.textLight} />
              <Text style={styles.emptyText}>No purchases yet</Text>
            </Card>
          ) : (
            purchases.slice(0, 10).map((p, i) => (
              <FadeInView key={p.id} delay={450 + i * 50}>
                <Card variant="elevated" style={styles.purchaseCard}>
                  <View style={styles.purchaseRow}>
                    <LinearGradient colors={[colors.secondary, colors.secondaryLight]} style={styles.purchaseIcon}>
                      <Ionicons name="checkmark-circle" size={16} color="#fff" />
                    </LinearGradient>
                    <View style={styles.purchaseInfo}>
                      <Text style={styles.purchaseLiters}>{formatLiters(p.liters)}</Text>
                      <Text style={styles.purchaseDate}>{new Date(p.createdAt).toLocaleDateString()}</Text>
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
  balanceCard: { padding: spacing.lg },
  balanceRow: { flexDirection: 'row', alignItems: 'center' },
  balanceIconWrap: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primaryLight + '20', alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  balanceInfo: { flex: 1 },
  balanceLabel: { ...typography.caption, color: colors.textSecondary },
  balanceValue: { ...typography.h1, color: colors.primary },
  balanceSub: { ...typography.small, color: colors.textSecondary, marginTop: 2 },
  buyCard: { padding: spacing.md },
  sectionTitle: { ...typography.h3, color: colors.text, marginBottom: spacing.md },
  priceText: { ...typography.body, color: colors.textSecondary, marginBottom: spacing.md },
  inputWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md, paddingHorizontal: spacing.md, marginBottom: spacing.md },
  inputIcon: { marginRight: spacing.sm },
  input: { flex: 1, paddingVertical: 14, fontSize: 16, color: colors.text },
  costPreview: { backgroundColor: colors.surfaceElevated, borderRadius: borderRadius.md, padding: spacing.md, marginBottom: spacing.md, borderWidth: 1, borderColor: colors.border },
  costText: { ...typography.bodyBold, color: colors.primary },
  costSub: { ...typography.small, color: colors.textSecondary, marginTop: 2 },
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
