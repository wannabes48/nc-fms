import type { NavigatorScreenParams } from '@react-navigation/native';

import type { GiftLine } from '../api/types';

export type TabParamList = {
  Home: undefined;
  Give: { preselect?: number } | undefined;
  History: undefined;
  Profile: undefined;
};

export type ResultVariant = 'success' | 'failed' | 'review';

export type RootParamList = {
  // signed out
  Welcome: undefined;
  Phone: undefined;
  Otp: { phone: string };
  // finishing sign-up
  SetupName: undefined;
  SetupChurch: undefined;
  // signed in
  Tabs: NavigatorScreenParams<TabParamList> | undefined;
  Confirm: { lines: GiftLine[]; editPhone?: boolean };
  Waiting: { reference: string; amount: number; phone: string; lines: GiftLine[] };
  Result: {
    variant: ResultVariant;
    reference: string;
    amount: number;
    phone: string;
    lines: GiftLine[];
    mpesaCode?: string;
    paidAt?: string | null;
    reason?: string;
  };
  Receipt: { reference: string };
  Statement: { year?: number } | undefined;
  EditName: undefined;
  ChangeChurch: undefined;
};
