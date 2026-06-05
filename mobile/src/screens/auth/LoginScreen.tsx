import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Alert,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../../context/AuthContext';
import type { AuthStackParamList } from '../../navigation/types';
import { Button } from '../../components/Button';
import { FadeInView } from '../../components/FadeInView';
import { AnimatedPressable } from '../../components/AnimatedPressable';
import { LanguageSwitcher } from '../../components/LanguageSwitcher';
import { colors, spacing, typography, borderRadius } from '../../constants/theme';

type Props = {
  navigation: NativeStackNavigationProp<AuthStackParamList, 'Login'>;
};

export function LoginScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const { signIn, setShowWelcomeScreen } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert(t('error'), t('enterEmailPassword'));
      return;
    }
    setLoading(true);
    try {
      await signIn(email.trim(), password);
      setShowWelcomeScreen(false);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : t('unknownError');
      Alert.alert(t('loginFailed'), msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <LinearGradient
          colors={[colors.primaryDeep, colors.primaryDark, colors.primary]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1.2 }}
          style={styles.header}
        >
          <FadeInView delay={200}>
            <View style={styles.headerIcon}>
              <Ionicons name="water" size={32} color="#fff" />
            </View>
          </FadeInView>
          <FadeInView delay={350}>
            <Text style={styles.headerTitle}>{t('loginTitle')}</Text>
            <Text style={styles.headerSubtitle}>{t('appName')} - {t('appSubtitle')}</Text>
          </FadeInView>
          <FadeInView delay={450}>
            <LanguageSwitcher />
          </FadeInView>
        </LinearGradient>

        <View style={styles.form}>
          <FadeInView delay={500}>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>{t('email')}</Text>
              <View style={styles.inputWrap}>
                <Ionicons name="mail" size={18} color={colors.textSecondary} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder={t('emailPlaceholder')}
                  placeholderTextColor={colors.textLight}
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
              </View>
            </View>
          </FadeInView>

          <FadeInView delay={650}>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>{t('password')}</Text>
              <View style={styles.inputWrap}>
                <Ionicons name="lock-closed" size={18} color={colors.textSecondary} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder={t('passwordPlaceholder')}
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

          <FadeInView delay={800}>
            <Button
              title={t('signIn')}
              onPress={handleLogin}
              loading={loading}
              fullWidth
              icon="log-in"
              size="lg"
            />
          </FadeInView>

          <FadeInView delay={950}>
            <View style={styles.divider}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>{t('or')}</Text>
              <View style={styles.dividerLine} />
            </View>
          </FadeInView>

          <FadeInView delay={1050}>
            <Button
              title={t('createAccount')}
              variant="outline"
              onPress={() => navigation.navigate('Register')}
              fullWidth
              icon="person-add"
            />
          </FadeInView>

          <FadeInView delay={1150}>
            <AnimatedPressable onPress={() => navigation.navigate('Welcome')}>
              <View style={styles.backLink}>
                <Ionicons name="arrow-back" size={16} color={colors.primary} />
                <Text style={styles.backText}>{t('backToHome')}</Text>
              </View>
            </AnimatedPressable>
          </FadeInView>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1 },
  header: {
    paddingTop: 80,
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    borderBottomLeftRadius: borderRadius.xxl,
    borderBottomRightRadius: borderRadius.xxl,
  },
  headerIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  headerTitle: { ...typography.h2, color: '#fff' },
  headerSubtitle: { fontSize: 15, color: 'rgba(255,255,255,0.8)', marginTop: spacing.xs },
  form: { padding: spacing.lg, paddingTop: spacing.xl },
  inputGroup: { marginBottom: spacing.md },
  inputLabel: { ...typography.caption, fontWeight: '600', color: colors.text, marginBottom: spacing.xs, marginLeft: spacing.xs },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
  },
  inputIcon: { marginRight: spacing.sm },
  input: { flex: 1, paddingVertical: 14, fontSize: 16, color: colors.text },
  eyeIcon: { padding: spacing.xs },
  divider: { flexDirection: 'row', alignItems: 'center', marginVertical: spacing.md },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { marginHorizontal: spacing.md, color: colors.textSecondary, fontSize: 13 },
  backLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.md,
    padding: spacing.sm,
  },
  backText: { color: colors.primary, fontSize: 14, fontWeight: '600', marginLeft: spacing.xs },
});
