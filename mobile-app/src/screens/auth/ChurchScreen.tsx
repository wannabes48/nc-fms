import { useNavigation, useRoute } from '@react-navigation/native';
import Check from 'lucide-react-native/icons/check';
import ChurchIcon from 'lucide-react-native/icons/church';
import Search from 'lucide-react-native/icons/search';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { api } from '../../api/client';
import type { Church } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import Button from '../../components/Button';
import { Chip, ErrorState, Loading } from '../../components/Primitives';
import { Footer, Header, Screen, StepHeader } from '../../components/Screen';
import { colors, radius, type } from '../../theme';

/** Sign-up step 4 (SetupChurch) and "change church" from Profile (ChangeChurch). */
export default function ChurchScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const route = useRoute();
  const { profile, updateProfile, signOut } = useAuth();
  const changing = route.name === 'ChangeChurch';

  const [churches, setChurches] = useState<Church[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [district, setDistrict] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(profile?.local_church_id ?? null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const load = useCallback(async () => {
    setLoadError('');
    try {
      setChurches(await api<Church[]>('/api/churches/', { auth: false }));
    } catch (e: any) {
      setLoadError(e.message);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const districts = useMemo(() => {
    const map = new Map<number, string>();
    (churches ?? []).forEach((c) => map.set(c.district, c.district_name));
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [churches]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (churches ?? []).filter((c) =>
      (district === null || c.district === district) &&
      (!q || c.name.toLowerCase().includes(q) || c.district_name.toLowerCase().includes(q) || c.station_name.toLowerCase().includes(q)),
    );
  }, [churches, query, district]);

  const chosen = churches?.find((c) => c.id === selected);

  const save = async () => {
    if (!selected) return;
    setSaving(true);
    setSaveError('');
    try {
      await updateProfile({ local_church_id: selected });
      if (changing) navigation.goBack();
    } catch (e: any) {
      setSaveError(e.message);
      setSaving(false);
    }
  };

  return (
    <Screen>
      {changing ? <Header title={t('church.change_title')} /> : <StepHeader step={4} onBack={profile?.first_name ? undefined : signOut} showBack={navigation.canGoBack() || !profile?.first_name} />}
      <View style={styles.top}>
        {!changing && <Text style={type.title} accessibilityRole="header">{t('church.title')}</Text>}
        <Text style={type.body}>{changing ? t('church.change_body') : t('church.body')}</Text>
        <View style={styles.search}>
          <Search size={20} color={colors.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('church.search')}
            placeholderTextColor={colors.faint}
            accessibilityLabel={t('church.search')}
            autoCorrect={false}
            style={styles.searchInput}
            returnKeyType="search"
          />
        </View>
        {districts.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            <Chip label={t('church.all_districts')} selected={district === null} onPress={() => setDistrict(null)} />
            {districts.map(([id, name]) => (
              <Chip key={id} label={name} selected={district === id} onPress={() => setDistrict(id)} />
            ))}
          </ScrollView>
        )}
      </View>

      {loadError ? (
        <ErrorState message={loadError} onRetry={load} />
      ) : !churches ? (
        <Loading />
      ) : (
        <FlatList
          data={results}
          keyExtractor={(c) => String(c.id)}
          contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 16, gap: 8 }}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <Text style={[type.caption, { fontFamily: 'Inter_600SemiBold', marginBottom: 2 }]}>
              {results.length === 1 ? t('church.matches_one') : t('church.matches', { count: results.length })}
            </Text>
          }
          ListEmptyComponent={<Text style={[type.small, { textAlign: 'center', marginTop: 24 }]}>{t('church.none')}</Text>}
          renderItem={({ item }) => {
            const on = item.id === selected;
            return (
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${item.name}, ${t('church.district', { name: item.district_name })}`}
                onPress={() => setSelected(item.id)}
                style={[styles.row, on ? styles.rowOn : null]}
              >
                <View style={[styles.rowIcon, { backgroundColor: on ? colors.surface : colors.bg }]}>
                  <ChurchIcon size={22} color={on ? colors.primary : colors.muted} strokeWidth={1.8} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={type.bodyStrong}>{item.name}</Text>
                  <Text style={type.small}>{t('church.district', { name: item.district_name })} · {item.station_name}</Text>
                </View>
                {on && <View style={styles.check}><Check size={16} color="#FFFFFF" strokeWidth={3} /></View>}
              </Pressable>
            );
          }}
        />
      )}

      <Footer bordered style={{ backgroundColor: colors.bg }}>
        {saveError ? <Text style={[type.small, { color: colors.danger }]}>{saveError}</Text> : null}
        <Button title={chosen ? t('church.join', { name: chosen.name }) : t('church.choose')} onPress={save} loading={saving} disabled={!selected} />
      </Footer>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: 24, paddingTop: 20, gap: 10, paddingBottom: 12 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.primary, borderRadius: radius.lg, paddingHorizontal: 14, minHeight: 52, marginTop: 10 },
  searchInput: { flex: 1, fontFamily: 'Inter_500Medium', fontSize: 17, color: colors.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, paddingHorizontal: 16, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  rowOn: { borderWidth: 2, borderColor: colors.primary, backgroundColor: colors.primaryTint },
  rowIcon: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  check: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
});
