import React from 'react';
import { Linking, ScrollView, StyleSheet, Text, TouchableOpacity, useColorScheme, View } from 'react-native';
import { Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing, typography, borderRadius } from '@/styles/commonStyles';
import { conference } from '@/utils/conference';

const directions = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
  `${conference.address}, ${conference.postal}`,
)}`;

export default function FloorPlanScreen() {
  const appColors = useColorScheme() === 'dark' ? colors.dark : colors.light;

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Floor Plan', headerBackTitle: 'Back' }} />
      <SafeAreaView style={[styles.container, { backgroundColor: appColors.background }]} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={[styles.card, { backgroundColor: appColors.card }]}>
            <Text style={[styles.title, { color: appColors.text }]}>{conference.venue}</Text>
            <Text style={[styles.body, { color: appColors.textSecondary }]}>{conference.dates}</Text>
            <Text style={[styles.body, { color: appColors.textSecondary }]}>
              {conference.address}{'\n'}{conference.postal}
            </Text>
            <TouchableOpacity
              accessibilityRole="link"
              onPress={() => Linking.openURL(directions)}
              style={[styles.link, { backgroundColor: appColors.primary }]}
            >
              <Text style={styles.linkText}>Get Directions</Text>
            </TouchableOpacity>
          </View>
          <Text style={[styles.body, { color: appColors.textSecondary }]}>
            The 2027 conference floor plan will appear here once it’s finalized.
          </Text>
        </ScrollView>
      </SafeAreaView>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.lg },
  card: { padding: spacing.lg, borderRadius: borderRadius.lg, gap: spacing.sm },
  title: { ...typography.h2 },
  body: { ...typography.body, lineHeight: 22 },
  link: { alignSelf: 'flex-start', padding: spacing.md, borderRadius: borderRadius.md },
  linkText: { ...typography.body, color: '#FFFFFF', fontWeight: '600' },
});
