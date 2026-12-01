import type { Metadata } from 'next';
import { api, requireArea } from '@/lib/api';
import type { Church, District, Fund, Station } from '@/lib/types';
import { PageHeader } from '@/components/ui';
import { FundsManager } from './FundsManager';

export const metadata: Metadata = { title: 'Fund management' };

export default async function FundsPage() {
  await requireArea('funds');
  const [funds, stations, districts, churches] = await Promise.all([
    api<Fund[]>('/api/categories/'),
    api<Station[]>('/api/stations/'),
    api<District[]>('/api/districts/'),
    api<Church[]>('/api/churches/'),
  ]);

  return (
    <>
      <PageHeader
        title="Fund management"
        description="The offering categories members see in the app. Changes apply immediately. A fund that has received money is closed, never deleted."
      />
      <FundsManager funds={funds} stations={stations} districts={districts} churches={churches} />
    </>
  );
}
