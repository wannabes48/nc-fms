import type { Metadata } from 'next';
import { api, requireArea } from '@/lib/api';
import type { Church, District, Staff } from '@/lib/types';
import { PageHeader } from '@/components/ui';
import { StaffManager } from './StaffManager';

export const metadata: Metadata = { title: 'Staff & access' };

export default async function StaffPage() {
  const me = await requireArea('staff');
  const [staff, districts, churches] = await Promise.all([
    api<Staff[]>('/api/staff/'),
    api<District[]>('/api/districts/'),
    api<Church[]>('/api/churches/'),
  ]);
  return (
    <>
      <PageHeader
        title="Staff & access"
        description="Who can sign in, and how much of the conference they see. Treasurers see everything; pastors their district; clerks one church."
      />
      <StaffManager staff={staff} districts={districts} churches={churches} meId={me.id} />
    </>
  );
}
