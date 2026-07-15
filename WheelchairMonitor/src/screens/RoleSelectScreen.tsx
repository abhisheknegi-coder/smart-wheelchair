/**
 * Role Selection Screen
 * 
 * First launch screen - user picks their role:
 * - Wheelchair User: simplified dashboard
 * - Caregiver: full monitoring + remote control
 * 
 * Role is persisted to AsyncStorage
 */

import React, { useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  StatusBar,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors, typography, spacing, borderRadius, shadows } from '../theme';
import { useSettingsStore } from '../stores';
import type { UserRole } from '../types';

interface RoleCardProps {
  role: UserRole;
  title: string;
  description: string;
  icon: string;
  features: string[];
  onSelect: (role: UserRole) => void;
}

const RoleCard: React.FC<RoleCardProps> = ({
  role,
  title,
  description,
  icon,
  features,
  onSelect,
}) => {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.card,
        pressed && styles.cardPressed,
      ]}
      onPress={() => onSelect(role)}
    >
      <View style={styles.cardIcon}>
        <Icon name={icon} size={48} color={colors.accent.primary} />
      </View>
      
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.cardDescription}>{description}</Text>
      
      <View style={styles.featureList}>
        {features.map((feature, index) => (
          <View key={index} style={styles.featureItem}>
            <Icon name="check" size={16} color={colors.status.safe} />
            <Text style={styles.featureText}>{feature}</Text>
          </View>
        ))}
      </View>
      
      <View style={styles.selectButton}>
        <Text style={styles.selectButtonText}>Select</Text>
        <Icon name="arrow-right" size={20} color={colors.text.primary} />
      </View>
    </Pressable>
  );
};

export const RoleSelectScreen: React.FC = () => {
  const setRole = useSettingsStore((s) => s.setRole);
  const completeOnboarding = useSettingsStore((s) => s.completeOnboarding);

  const handleSelectRole = useCallback((role: UserRole) => {
    setRole(role);
    completeOnboarding();
  }, [setRole, completeOnboarding]);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar barStyle="light-content" backgroundColor={colors.background.primary} />
      
      <ScrollView 
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={true}
      >
        <View style={styles.header}>
          <Icon name="wheelchair-accessibility" size={56} color={colors.accent.primary} />
          <Text style={styles.title}>Wheelchair Monitor</Text>
          <Text style={styles.subtitle}>Select your role to continue</Text>
        </View>

        <View style={styles.cards}>
          <RoleCard
            role="user"
            title="Wheelchair User"
            description="I use the wheelchair and want to monitor my safety"
            icon="account"
            features={[
              'Speed & slope monitoring',
              'Battery status',
              'Emergency stop button',
              'Fall alert notifications',
            ]}
            onSelect={handleSelectRole}
          />

          <RoleCard
            role="caregiver"
            title="Caregiver"
            description="I help monitor and assist the wheelchair user"
            icon="account-supervisor"
            features={[
              'Full sensor dashboard',
              'GPS location tracking',
              'Remote motor control',
              'Alert history & notifications',
            ]}
            onSelect={handleSelectRole}
          />
        </View>

        <Text style={styles.footer}>
          You can change your role later in settings
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    flexGrow: 1,
  },
  header: {
    alignItems: 'center',
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
  },
  title: {
    ...typography.h1,
    color: colors.text.primary,
    marginTop: spacing.md,
  },
  subtitle: {
    ...typography.body,
    color: colors.text.secondary,
    marginTop: spacing.sm,
  },
  cards: {
    flex: 1,
    gap: spacing.md,
  },
  card: {
    backgroundColor: colors.background.secondary,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.background.tertiary,
    ...shadows.md,
  },
  cardPressed: {
    backgroundColor: colors.background.tertiary,
    borderColor: colors.accent.primary,
  },
  cardIcon: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: 'rgba(59, 130, 246, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  cardTitle: {
    ...typography.h2,
    color: colors.text.primary,
    marginBottom: spacing.xs,
  },
  cardDescription: {
    ...typography.body,
    color: colors.text.secondary,
    marginBottom: spacing.md,
  },
  featureList: {
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  featureText: {
    ...typography.label,
    color: colors.text.secondary,
  },
  selectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.accent.primary,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
  },
  selectButtonText: {
    ...typography.bodyBold,
    color: colors.text.primary,
  },
  footer: {
    ...typography.caption,
    color: colors.text.muted,
    textAlign: 'center',
    paddingVertical: spacing.lg,
    marginTop: 'auto',
  },
});
