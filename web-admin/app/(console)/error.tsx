'use client';
import { AlertTriangle } from 'lucide-react';
import { buttonClass, Card, EmptyState } from '@/components/ui';

export default function ConsoleError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Card>
      <EmptyState icon={AlertTriangle} title="This page could not load">
        <p>{error.message || 'Something went wrong while talking to the treasury server.'}</p>
        <button type="button" onClick={reset} className={`${buttonClass('secondary')} mt-4`}>Try again</button>
      </EmptyState>
    </Card>
  );
}
