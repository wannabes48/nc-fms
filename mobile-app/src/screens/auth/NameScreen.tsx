import { useNavigation, useRoute } from '@react-navigation/native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text } from 'react-native';

import { useAuth } from '../../auth/AuthContext';
import Button from '../../components/Button';
import { Field } from '../../components/Primitives';
import { Footer, Header, Screen, StepHeader } from '../../components/Screen';
import { type } from '../../theme';

/** Used for sign-up step 3 (route SetupName) and for editing from Profile (route EditName). */
export default function NameScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const route = useRoute();
  const { profile, updateProfile, signOut } = useAuth();
  const editing = route.name === 'EditName';

  const [first, setFirst] = useState(profile?.first_name ?? '');
  const [last, setLast] = useState(profile?.last_name ?? '');
  const [email, setEmail] = useState(profile?.email ?? '');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const save = async () => {
    if (!first.trim() || !last.trim()) {
      setError(t('name.required'));
      return;
    }
    setLoading(true);
    setError('');
    try {
      await updateProfile({ first_name: first.trim(), last_name: last.trim(), email: email.trim() });
      if (editing) navigation.goBack();
      // During sign-up the navigator moves to the church step once the name is saved.
    } catch (e: any) {
      setError(e.message);
      setLoading(false);
    }
  };

  return (
    <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {editing ? <Header title={t('name.edit_title')} /> : <StepHeader step={3} onBack={signOut} />}
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {!editing && (
            <>
              <Text style={type.title} accessibilityRole="header">{t('name.title')}</Text>
              <Text style={type.body}>{t('name.body')}</Text>
            </>
          )}
          <Field label={t('name.first')} value={first} onChangeText={setFirst} autoComplete="given-name" textContentType="givenName" autoCapitalize="words" style={{ marginTop: editing ? 0 : 24 }} returnKeyType="next" />
          <Field label={t('name.last')} value={last} onChangeText={setLast} autoComplete="family-name" textContentType="familyName" autoCapitalize="words" returnKeyType="next" />
          <Field
            label={`${t('name.email')} ${t('common.optional')}`}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            placeholder={t('name.email_placeholder')}
            error={error || undefined}
          />
        </ScrollView>
        <Footer>
          <Button title={editing ? t('common.save') : t('common.continue')} onPress={save} loading={loading} />
        </Footer>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 24, paddingTop: 32, gap: 16 },
});
