import { SearchX } from 'lucide-react';
import { ButtonLink, EmptyState } from '@/components/ui';

export default function NotFound() {
  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <EmptyState icon={SearchX} title="Not found">
        <p>That page or record doesn&apos;t exist, or it is outside the part of the conference you can see.</p>
        <div className="mt-4"><ButtonLink href="/dashboard">Back to dashboard</ButtonLink></div>
      </EmptyState>
    </main>
  );
}
