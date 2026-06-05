import React, { useState, useEffect } from 'react';
import {
  View, Text, TextInput, StyleSheet, ScrollView, KeyboardAvoidingView,
  Platform, Alert, TouchableOpacity, Modal, FlatList,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { registerWithBackend } from '../../services/authService';
import { getGlobalPricePerLiter } from '../../services/paymentService';
import { useAuth } from '../../context/AuthContext';
import type { AuthStackParamList } from '../../navigation/types';
import { Button } from '../../components/Button';
import { FadeInView } from '../../components/FadeInView';
import { AnimatedPressable } from '../../components/AnimatedPressable';
import { LanguageSwitcher } from '../../components/LanguageSwitcher';
import { colors, spacing, typography, borderRadius } from '../../constants/theme';
import { apiRequest } from '../../services/apiClient';

type Props = {
  navigation: NativeStackNavigationProp<AuthStackParamList, 'Register'>;
};

export function RegisterScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const { setShowWelcomeScreen } = useAuth();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Location state
  const [provinces, setProvinces] = useState<any[]>([]);
  const [districts, setDistricts] = useState<any[]>([]);
  const [sectors, setSectors] = useState<any[]>([]);
  const [selectedProvince, setSelectedProvince] = useState<any>(null);
  const [selectedDistrict, setSelectedDistrict] = useState<any>(null);
  const [selectedSector, setSelectedSector] = useState<any>(null);

  // Picker state
  const [pickerVisible, setPickerVisible] = useState(false);
  const [pickerData, setPickerData] = useState<any[]>([]);
  const [pickerMode, setPickerMode] = useState<'province' | 'district' | 'sector'>('province');
  const [loadingLocations, setLoadingLocations] = useState(false);

  useEffect(() => {
    setLoadingLocations(true);
    apiRequest<any[]>('/api/locations/provinces')
      .then(data => setProvinces(data || []))
      .catch(() => {})
      .finally(() => setLoadingLocations(false));
  }, []);

  const openPicker = (mode: 'province' | 'district' | 'sector') => {
    let data: any[] = [];
    if (mode === 'province') data = provinces;
    else if (mode === 'district') data = districts;
    else data = sectors;
    if (data.length === 0) return;
    setPickerMode(mode);
    setPickerData(data);
    setPickerVisible(true);
  };

  const selectPickerItem = (item: any) => {
    setPickerVisible(false);
    if (pickerMode === 'province') {
      setSelectedProvince(item);
      setSelectedDistrict(null);
      setSelectedSector(null);
      setDistricts([]);
      setSectors([]);
      apiRequest<any[]>(`/api/locations/districts?provinceId=${item.id}`)
        .then(data => setDistricts(data || []))
        .catch(() => {});
    } else if (pickerMode === 'district') {
      setSelectedDistrict(item);
      setSelectedSector(null);
      setSectors([]);
      apiRequest<any[]>(`/api/locations/sectors?districtId=${item.id}`)
        .then(data => setSectors(data || []))
        .catch(() => {});
    } else {
      setSelectedSector(item);
    }
  };

  const getLocationLabel = () => {
    const parts: string[] = [];
    if (selectedProvince) parts.push(selectedProvince.name);
    if (selectedDistrict) parts.push(selectedDistrict.name);
    if (selectedSector) parts.push(selectedSector.name);
    return parts.join(' > ') || t('selectLocation');
  };

  const handleRegister = async () => {
    if (!name || !phone || !selectedSector || !email || !password) {
      Alert.alert(t('error'), t('fillRequiredFields'));
      return;
    }
    if (password.length < 6) {
      Alert.alert(t('error'), t('passwordTooShort'));
      return;
    }
    setLoading(true);
    try {
      const price = await getGlobalPricePerLiter();
      const response = await registerWithBackend({
        name, phone,
        location: getLocationLabel(),
        sectorId: selectedSector.id,
        pricePerLiter: price,
        email: email.trim(),
        password,
        persistSession: false,
      });
      Alert.alert(
        t('registrationSuccessful'),
        t('registrationSuccessMsg', { customerId: response.user.customerId }),
        [
          {
            text: t('goToLogin'),
            onPress: () => {
              setShowWelcomeScreen(false);
              setName('');
              setPhone('');
              setEmail('');
              setPassword('');
              setSelectedProvince(null);
              setSelectedDistrict(null);
              setSelectedSector(null);
              navigation.navigate('Login');
            },
          },
        ]
      );
    } catch (e: unknown) {
      Alert.alert(t('registrationFailed'), e instanceof Error ? e.message : t('unknownError'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <LinearGradient
          colors={[colors.primaryDeep, colors.primaryDark, colors.primary]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1.2 }}
          style={styles.header}
        >
          <FadeInView delay={200}>
            <View style={styles.headerIcon}>
              <Ionicons name="person-add" size={32} color="#fff" />
            </View>
          </FadeInView>
          <FadeInView delay={350}>
            <Text style={styles.headerTitle}>{t('createAccountTitle')}</Text>
            <Text style={styles.headerSubtitle}>{t('appName')} - {t('appSubtitle')}</Text>
          </FadeInView>
          <FadeInView delay={450}>
            <LanguageSwitcher />
          </FadeInView>
        </LinearGradient>

        <View style={styles.form}>
          {[
            { icon: 'person' as const, label: t('fullName'), placeholder: t('namePlaceholder'), value: name, setter: setName, keyboard: 'default' as const },
            { icon: 'call' as const, label: t('phoneNumber'), placeholder: t('phonePlaceholder'), value: phone, setter: setPhone, keyboard: 'phone-pad' as const },
            { icon: 'mail' as const, label: t('email'), placeholder: t('emailPlaceholder'), value: email, setter: setEmail, keyboard: 'email-address' as const },
          ].map((field, idx) => (
            <FadeInView key={field.label} delay={400 + idx * 100}>
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>{field.label}</Text>
                <View style={styles.inputWrap}>
                  <Ionicons name={field.icon} size={18} color={colors.textSecondary} style={styles.inputIcon} />
                  <TextInput
                    style={styles.input}
                    placeholder={field.placeholder}
                    placeholderTextColor={colors.textLight}
                    value={field.value}
                    onChangeText={field.setter}
                    keyboardType={field.keyboard}
                    autoCapitalize={field.label === t('email') ? 'none' : 'sentences'}
                  />
                </View>
              </View>
            </FadeInView>
          ))}

          <FadeInView delay={700}>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>{t('location')}</Text>
              <TouchableOpacity style={styles.inputWrap} onPress={() => openPicker('province')}>
                <Ionicons name="map" size={18} color={colors.textSecondary} style={styles.inputIcon} />
                <Text style={[styles.input, !selectedProvince && { color: colors.textLight }]}>
                  {getLocationLabel()}
                </Text>
                <Ionicons name="chevron-down" size={16} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            {selectedProvince && (
              <View style={styles.inputGroup}>
                <TouchableOpacity style={styles.inputWrap} onPress={() => openPicker('district')}>
                  <Ionicons name="map" size={18} color={colors.textSecondary} style={styles.inputIcon} />
                  <Text style={[styles.input, !selectedDistrict && { color: colors.textLight }]}>
                    {selectedDistrict ? selectedDistrict.name : t('selectDistrict')}
                  </Text>
                  <Ionicons name="chevron-down" size={16} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>
            )}
            {selectedDistrict && (
              <View style={styles.inputGroup}>
                <TouchableOpacity style={styles.inputWrap} onPress={() => openPicker('sector')}>
                  <Ionicons name="map" size={18} color={colors.textSecondary} style={styles.inputIcon} />
                  <Text style={[styles.input, !selectedSector && { color: colors.textLight }]}>
                    {selectedSector ? selectedSector.name : t('selectSector')}
                  </Text>
                  <Ionicons name="chevron-down" size={16} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>
            )}
          </FadeInView>

          <FadeInView delay={900}>
            <View style={styles.infoBanner}>
              <Ionicons name="hardware-chip" size={18} color={colors.secondary} />
              <Text style={styles.infoText}>{t('registerInfo')}</Text>
            </View>
          </FadeInView>

          <FadeInView delay={1000}>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>{t('password')}</Text>
              <View style={styles.inputWrap}>
                <Ionicons name="lock-closed" size={18} color={colors.textSecondary} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder={t('passwordMinPlaceholder')}
                  placeholderTextColor={colors.textLight}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                />
                <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeIcon}>
                  <Ionicons name={showPassword ? 'eye-off' : 'eye'} size={18} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>
            </View>
          </FadeInView>

          <FadeInView delay={1100}>
            <Button title={t('createAccount')} onPress={handleRegister} loading={loading} fullWidth icon="person-add" size="lg" />
          </FadeInView>

          <FadeInView delay={1200}>
            <View style={styles.divider}>
              <View style={styles.dividerLine} /><Text style={styles.dividerText}>{t('or')}</Text><View style={styles.dividerLine} />
            </View>
          </FadeInView>

          <FadeInView delay={1300}>
            <Button title={t('alreadyHaveAccount')} variant="outline" onPress={() => navigation.navigate('Login')} fullWidth icon="log-in" />
          </FadeInView>

          <FadeInView delay={1400}>
            <AnimatedPressable onPress={() => navigation.goBack()}>
              <View style={styles.backLink}>
                <Ionicons name="arrow-back" size={16} color={colors.primary} />
                <Text style={styles.backText}>{t('backToHome')}</Text>
              </View>
            </AnimatedPressable>
          </FadeInView>
        </View>
      </ScrollView>

      <Modal visible={pickerVisible} transparent animationType="slide" onRequestClose={() => setPickerVisible(false)}>
        <View style={styles.pickerOverlay}>
          <View style={styles.pickerContainer}>
            <View style={styles.pickerHeader}>
              <Text style={styles.pickerTitle}>{t('select' + pickerMode.charAt(0).toUpperCase() + pickerMode.slice(1))}</Text>
              <TouchableOpacity onPress={() => setPickerVisible(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>
            <FlatList
              data={pickerData}
              keyExtractor={(item) => String(item.id)}
              renderItem={({ item }) => (
                <TouchableOpacity style={styles.pickerItem} onPress={() => selectPickerItem(item)}>
                  <Text style={styles.pickerItemText}>{item.name}</Text>
                  <Ionicons name="chevron-forward" size={18} color={colors.textLight} />
                </TouchableOpacity>
              )}
              ItemSeparatorComponent={() => <View style={styles.pickerSeparator} />}
            />
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1 },
  header: {
    paddingTop: 60, paddingBottom: spacing.xl, paddingHorizontal: spacing.lg, alignItems: 'center',
    borderBottomLeftRadius: borderRadius.xxl, borderBottomRightRadius: borderRadius.xxl,
  },
  headerIcon: {
    width: 64, height: 64, borderRadius: 32,
    backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center',
    marginBottom: spacing.md, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
  },
  headerTitle: { ...typography.h2, color: '#fff' },
  headerSubtitle: { fontSize: 15, color: 'rgba(255,255,255,0.8)', marginTop: spacing.xs },
  form: { padding: spacing.lg, paddingTop: spacing.xl },
  inputGroup: { marginBottom: spacing.md },
  inputLabel: { ...typography.caption, fontWeight: '600', color: colors.text, marginBottom: spacing.xs, marginLeft: spacing.xs },
  inputWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md, paddingHorizontal: spacing.md },
  inputIcon: { marginRight: spacing.sm },
  input: { flex: 1, paddingVertical: 14, fontSize: 16, color: colors.text },
  eyeIcon: { padding: spacing.xs },
  infoBanner: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md,
    padding: spacing.md, marginBottom: spacing.md,
  },
  infoText: { ...typography.caption, color: colors.textSecondary, marginLeft: spacing.sm, flex: 1 },
  divider: { flexDirection: 'row', alignItems: 'center', marginVertical: spacing.md },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { marginHorizontal: spacing.md, color: colors.textSecondary, fontSize: 13 },
  backLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: spacing.md, padding: spacing.sm },
  backText: { color: colors.primary, fontSize: 14, fontWeight: '600', marginLeft: spacing.xs },
  pickerOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  pickerContainer: { backgroundColor: colors.background, borderTopLeftRadius: borderRadius.xl, borderTopRightRadius: borderRadius.xl, maxHeight: '60%', paddingBottom: 34 },
  pickerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border },
  pickerTitle: { ...typography.h3, color: colors.text },
  pickerItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  pickerItemText: { fontSize: 16, color: colors.text },
  pickerSeparator: { height: 1, backgroundColor: colors.border, marginLeft: spacing.lg },
});
