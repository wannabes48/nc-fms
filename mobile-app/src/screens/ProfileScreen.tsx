import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Bell from 'lucide-react-native/icons/bell';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import ChurchIcon from 'lucide-react-native/icons/church';
import FileText from 'lucide-react-native/icons/file-text';
import Globe from 'lucide-react-native/icons/globe';
import Info from 'lucide-react-native/icons/info';
import LogOut from 'lucide-react-native/icons/log-out';
import Pencil from 'lucide-react-native/icons/pencil';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { useAuth } from '../auth/AuthContext';
import Button from '../components/Button';
import { Divider } from '../components/Primitives';
import { Screen } from '../components/Screen';
import type { RootParamList, TabParamList } from '../navigation/types';
import { colors, fonts, radius, type } from '../theme';
import { initials } from '../utils/format';
import { formatPhoneIntl } from '../utils/phone';
import { LanguageToggle } from '../components/Brand';

type Props = CompositeScreenProps<BottomTabScreenProps<TabParamList, 'Profile'>, NativeStackScreenProps<RootParamList>>;

export default function ProfileScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const { profile, updateProfile, signOut } = useAuth();
  const [savingSms, setSavingSms] = useState(false);

  const toggleSms = async (value: boolean) => {
    setSavingSms(true);
    try {
      await updateProfile({ sms_receipts: value });
    } catch (e: any) {
      Alert.alert(t('profile.sms_receipts'), e.message);
    } finally {
      setSavingSms(false);
    }
  };

  const confirmSignOut = () =>
    Alert.alert(t('profile.sign_out'), t('profile.sign_out_confirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('profile.sign_out'), style: 'destructive', onPress: signOut },
    ]);

  return (
    <Screen edges={['top']}>
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={type.h1} accessibilityRole="header">{t('profile.title')}</Text>

        <View style={[styles.card, styles.identity]}>
          <View style={styles.avatar}><Text style={styles.avatarText}>{initials(profile?.first_name, profile?.last_name)}</Text></View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[type.bodyStrong, { fontSize: 18 }]}>{profile?.first_name} {profile?.last_name}</Text>
            <Text style={type.small}>{formatPhoneIntl(profile?.phone_number ?? '')}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('profile.edit_name')} onPress={() => navigation.navigate('EditName')} style={styles.iconBtn}>
            <Pencil size={20} color={colors.primary} strokeWidth={2} />
          </Pressable>
        </View>

        <Group title={t('profile.membership')}>
          <LinkRow
            icon={<ChurchIcon size={22} color={colors.primary} strokeWidth={1.8} />}
            title={profile?.local_church_name ?? t('church.choose')}
            subtitle={profile?.district_name ? t('profile.change_church', { district: profile.district_name }) : t('profile.no_church')}
            onPress={() => navigation.navigate('ChangeChurch')}
          />
          <Divider />
          <LinkRow icon={<FileText size={22} color={colors.primary} strokeWidth={1.8} />} title={t('profile.statements')} onPress={() => navigation.navigate('Statement')} />
        </Group>

        <Group title={t('profile.preferences')}>
          <View style={styles.row}>
            <Globe size={22} color={colors.primary} strokeWidth={1.8} />
            <Text style={[styles.rowTitle, { flex: 1 }]}>{t('profile.language')}</Text>
            <LanguageToggle />
          </View>
          <Divider />
          <View style={styles.row}>
            <Bell size={22} color={colors.primary} strokeWidth={1.8} />
            <Text style={[styles.rowTitle, { flex: 1 }]}>{t('profile.sms_receipts')}</Text>
            <Switch
              value={!!profile?.sms_receipts}
              onValueChange={toggleSms}
              disabled={savingSms}
              trackColor={{ true: colors.primary, false: colors.borderStrong }}
              thumbColor="#FFFFFF"
              accessibilityLabel={t('profile.sms_receipts')}
            />
          </View>
          <Divider />
          <LinkRow
            icon={<Info size={22} color={colors.primary} strokeWidth={1.8} />}
            title={t('profile.help')}
            onPress={() => Alert.alert(t('profile.help'), t('profile.help_body', { conference: t('common.conference') }))}
          />
        </Group>

        <Button title={t('profile.sign_out')} variant="danger" size="md" icon={<LogOut size={20} color={colors.danger} strokeWidth={2} />} onPress={confirmSignOut} />
      </ScrollView>
    </Screen>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={[type.overline, { marginHorizontal: 4 }]}>{title}</Text>
      <View style={[styles.card, { overflow: 'hidden' }]}>{children}</View>
    </View>
  );
}

function LinkRow({ icon, title, subtitle, onPress }: { icon: React.ReactNode; title: string; subtitle?: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceAlt }]}>
      {icon}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        {subtitle ? <Text style={type.caption}>{subtitle}</Text> : null}
      </View>
      <ChevronRight size={18} color={colors.faint} strokeWidth={2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 32, gap: 16 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.xl },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.bold, fontSize: 19, color: '#FFFFFF' },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 56 },
  rowTitle: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink },
});
