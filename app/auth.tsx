import React, { useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet,
  Text, TextInput, useColorScheme, View,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { colors, spacing, typography, borderRadius } from '@/styles/commonStyles';
import { conference } from '@/utils/conference';
import { apiPost } from '@/utils/api';

export default function AuthScreen() {
  const router = useRouter();
  const { setUserFromToken } = useAuth();
  const palette = useColorScheme() === 'dark' ? colors.dark : colors.light;
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    if (busy) return;
    setError('');
    const normalizedEmail = email.trim().toLowerCase();
    if (!sentTo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Enter the email address you used to register.');
      return;
    }
    if (sentTo && !/^\d{6}$/.test(code)) {
      setError('Enter the six-digit code from your email.');
      return;
    }

    setBusy(true);
    try {
      if (sentTo) {
        const result = await apiPost<{ user: Parameters<typeof setUserFromToken>[0]; token: string }>(
          '/api/conference/sign-in/verify', { email: sentTo, code },
        );
        await setUserFromToken(result.user, result.token);
        router.replace('/(tabs)/(home)/');
      } else {
        await apiPost('/api/conference/sign-in/code', { email: normalizedEmail });
        setSentTo(normalizedEmail);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      if (message.includes('429')) setError('Too many attempts. Try again later.');
      else if (sentTo && message.includes('401')) setError('That code is invalid or expired. Check your email or start again.');
      else setError('Sign-in is temporarily unavailable. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={[styles.screen, { backgroundColor: palette.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: palette.text }]}>Port of the Future {conference.year}</Text>
        <Text style={[styles.body, { color: palette.textSecondary }]}>
          {sentTo
            ? `If ${sentTo} is registered, check your email for a six-digit code. The code expires in 10 minutes.`
            : 'Enter the email address you used to register for the conference.'}
        </Text>
        {sentTo ? (
          <TextInput
            accessibilityLabel="Sign-in code" autoComplete="one-time-code" keyboardType="number-pad"
            placeholder="Six-digit code" placeholderTextColor={palette.textSecondary} editable={!busy}
            onChangeText={(input) => setCode(input.replace(/\D/g, '').slice(0, 6))} value={code}
            onSubmitEditing={submit} style={[styles.input, { color: palette.text, borderColor: palette.border }]}
          />
        ) : (
          <TextInput
            accessibilityLabel="Registration email" autoCapitalize="none" autoCorrect={false}
            autoComplete="email" keyboardType="email-address" placeholder="Registration email"
            placeholderTextColor={palette.textSecondary} editable={!busy} onChangeText={setEmail} value={email}
            onSubmitEditing={submit} style={[styles.input, { color: palette.text, borderColor: palette.border }]}
          />
        )}
        {error ? <Text accessibilityLiveRegion="polite" style={{ color: palette.text }}>{error}</Text> : null}
        <Pressable accessibilityRole="button" disabled={busy} onPress={submit}
          style={[styles.button, { backgroundColor: palette.primary }]}>
          {busy ? <ActivityIndicator color="#fff" /> :
            <Text style={styles.buttonText}>{sentTo ? 'Sign In' : 'Email Me a Code'}</Text>}
        </Pressable>
        {sentTo && (
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => {
              setSentTo(null);
              setCode('');
              setError('');
            }}>
              <Text style={[styles.body, { color: palette.primary }]}>Start over</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  title: { ...typography.h1 },
  body: { ...typography.body },
  input: { ...typography.body, padding: spacing.md, borderWidth: 1, borderRadius: borderRadius.md },
  button: { alignItems: 'center', justifyContent: 'center', minHeight: 48, borderRadius: borderRadius.md },
  buttonText: { ...typography.body, fontWeight: '600', color: '#fff' },
  actions: { alignItems: 'center' },
});
