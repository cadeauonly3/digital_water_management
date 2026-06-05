import React, { useState } from 'react';
import { View, Text, StyleSheet, Alert, ScrollView, TextInput, KeyboardAvoidingView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../../context/AuthContext';
import { processPayment } from '../../services/paymentService';
import { subscribeToUser } from '../../services/userService';
import type { WaterUser } from '../../types';
import { Card } from '../../components/Card';
import { Button } from '../../components/Button';
import { FadeInView } from '../../components/FadeInView';
import { colors, spacing, typography, borderRadius } from '../../constants/theme';
import { formatCurrency, formatLiters, formatMonthKey, getCurrentMonthKey, litersToJerrycans, formatJerrycans } from '../../utils/format';
import { buildMonthlyReport } from '../../utils/reports';

export function PaymentScreen() {
  const { customerId } = useAuth();
  const [user, setUser] = useState<WaterUser | null>(null);
  const [loading, setLoading] = useState(false);
  const [customAmount, setCustomAmount] = useState('');

  React.useEffect(() => {
    if (!customerId) return;
    return subscribeToUser(customerId, setUser);
  }, [customerId]);

  const month = getCurrentMonthKey();
  const monthLabel = formatMonthKey(month);
  const report = user ? buildMonthlyReport(user, month) : null;
  const suggestedAmount = user?.monthlyBill ?? report?.totalCost ?? 0;
  const isPaid = user?.paymentStatus === 'PAID';

  const payAmount = customAmount.trim() ? parseFloat(customAmount.replace(/,/g, '')) : suggestedAmount;

  const handlePay = async () => {
    if (!customerId || !user) return;
    if (!payAmount || payAmount <= 0) {
      Alert.alert('Invalid amount', 'Enter a valid amount to pay.');
      return;
    }
    setLoading(true);
    try {
      const record = await processPayment(customerId, 'manual', payAmount);
      setCustomAmount('');
      Alert.alert(
        'Payment Successful',
        `FRW ${record.amountPaid.toLocaleString()} paid. Water supply has been restored.\n\nTransaction: ${record.transactionId}`
      );
    } catch (e: unknown) {
      Alert.alert('Payment failed', e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <FadeInView delay={200}>
          <LinearGradient colors={[colors.primaryDark, colors.primary]} style={styles.header}>
            <View style={styles.headerRow}>
              <View style={styles.headerIcon}>
                <Ionicons name="receipt" size={24} color="#fff" />
              </View>
              <View>
                <Text style={styles.headerTitle}>Pay Bill</Text>
                <Text style={styles.headerSub}>Manual payment entry</Text>
              </View>
            </View>
            <View style={styles.headerAppRow}>
              <Ionicons name="water" size={10} color="rgba(255,255,255,0.5)" />
              <Text style={styles.headerAppName}>Smart Water Monitoring Application</Text>
            </View>
          </LinearGradient>
        </FadeInView>

        <FadeInView delay={350}>
          <Card variant="elevated" style={styles.billCard}>
            <View style={styles.billRow}>
              <Text style={styles.billLabel}>Customer</Text>
              <Text style={styles.billValue}>{customerId}</Text>
            </View>
            <View style={styles.billRow}>
              <Text style={styles.billLabel}>Period</Text>
              <Text style={styles.billValue}>{monthLabel}</Text>
            </View>
            <View style={styles.billRow}>
              <Text style={styles.billLabel}>Usage</Text>
              <Text style={styles.billValue}>{formatJerrycans(litersToJerrycans(report?.totalLiters ?? user?.totalLiters ?? 0))}</Text>
            </View>
            <View style={styles.billDivider} />
            <View style={styles.amountRow}>
              <Text style={styles.billLabel}>Suggested Bill</Text>
              <Text style={styles.amount}>{formatCurrency(suggestedAmount)}</Text>
            </View>
            {isPaid && (
              <View style={styles.paidBadge}>
                <Ionicons name="checkmark-circle" size={18} color={colors.success} />
                <Text style={styles.paidText}>Already paid</Text>
              </View>
            )}
          </Card>
        </FadeInView>

        {!isPaid && (
          <>
            <FadeInView delay={500}>
              <Card variant="elevated" style={styles.payCard}>
                <View style={styles.payHeader}>
                  <LinearGradient colors={[colors.secondary, colors.secondaryLight]} style={styles.payIcon}>
                    <Ionicons name="cash" size={22} color="#fff" />
                  </LinearGradient>
                  <View style={styles.payMeta}>
                    <Text style={styles.payTitle}>Enter Payment Amount</Text>
                    <Text style={styles.payText}>Enter the amount you want to pay or leave blank to use the suggested bill.</Text>
                  </View>
                </View>
                <View style={styles.amountInputWrap}>
                  <Text style={styles.currencyPrefix}>FRW</Text>
                  <TextInput
                    style={styles.amountInput}
                    placeholder={suggestedAmount > 0 ? suggestedAmount.toLocaleString() : '0'}
                    placeholderTextColor={colors.textLight}
                    value={customAmount}
                    onChangeText={(t) => setCustomAmount(t.replace(/[^0-9]/g, ''))}
                    keyboardType="numeric"
                  />
                </View>
                <Button
                  title={`Pay ${formatCurrency(payAmount || 0)}`}
                  onPress={handlePay}
                  loading={loading}
                  disabled={loading}
                  icon="checkmark-circle"
                  fullWidth
                  size="lg"
                />
              </Card>
            </FadeInView>

            <FadeInView delay={650}>
              <Card variant="flat" style={styles.infoCard}>
                <View style={styles.infoRow}>
                  <Ionicons name="information-circle" size={18} color={colors.primary} />
                  <Text style={styles.infoText}>
                    This is a static/offline payment for testing. Enter any amount. Payment restores water supply immediately.
                  </Text>
                </View>
              </Card>
            </FadeInView>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: spacing.xl },
  header: { marginHorizontal: spacing.md, marginTop: spacing.md, padding: spacing.lg, borderRadius: borderRadius.lg, marginBottom: spacing.md },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  headerIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  headerTitle: { ...typography.h2, color: '#fff' },
  headerSub: { fontSize: 14, color: 'rgba(255,255,255,0.8)' },
  headerAppRow: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)', gap: 4 },
  headerAppName: { fontSize: 10, color: 'rgba(255,255,255,0.5)', fontWeight: '500' },
  billCard: { marginHorizontal: spacing.md, padding: spacing.lg },
  billRow: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 4 },
  billLabel: { ...typography.body, color: colors.textSecondary },
  billValue: { ...typography.bodyBold, color: colors.text },
  billDivider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.sm },
  amountRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  amount: { ...typography.h1, color: colors.primary },
  paidBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.successLight, padding: spacing.sm, borderRadius: borderRadius.sm, marginTop: spacing.md },
  paidText: { ...typography.bodyBold, color: colors.success, marginLeft: spacing.sm },
  payCard: { marginHorizontal: spacing.md, marginTop: spacing.md, padding: spacing.md },
  payHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  payIcon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  payMeta: { flex: 1 },
  payTitle: { ...typography.bodyBold, color: colors.text },
  payText: { ...typography.caption, color: colors.textSecondary, marginTop: 3 },
  amountInputWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.primary, borderRadius: borderRadius.md, paddingHorizontal: spacing.md, marginBottom: spacing.md },
  currencyPrefix: { fontSize: 16, fontWeight: '700', color: colors.primary, marginRight: spacing.sm },
  amountInput: { flex: 1, paddingVertical: 16, fontSize: 20, fontWeight: '700', color: colors.text },
  infoCard: { marginHorizontal: spacing.md, marginTop: spacing.md, borderWidth: 0 },
  infoRow: { flexDirection: 'row', alignItems: 'center' },
  infoText: { ...typography.caption, color: colors.textSecondary, marginLeft: spacing.sm, flex: 1 },
});
