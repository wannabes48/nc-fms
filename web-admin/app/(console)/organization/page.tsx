import type { Metadata } from 'next';
import { api, requireArea } from '@/lib/api';
import type { Church, District, Station } from '@/lib/types';
import { PageHeader } from '@/components/ui';
import { OrganizationManager } from './OrganizationManager';

export const metadata: Metadata = { title: 'Organization' };

export default async function OrganizationPage() {
  await requireArea('organization');
  const [stations, districts, churches] = await Promise.all([
    api<Station[]>('/api/stations/'),
    api<District[]>('/api/districts/'),
    api<Church[]>('/api/churches/'),
  ]);
  return (
    <>
      <PageHeader title="Organization" description="Conference › Station › District › Local church. Members pick their church from this list in the app." />
      <OrganizationManager stations={stations} districts={districts} churches={churches} />
    </>
  );
}
