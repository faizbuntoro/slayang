import { Suspense } from 'react';
import KanvasClient from './KanvasClient';

export default function KanvasPage() {
  return (
    <Suspense fallback={null}>
      <KanvasClient />
    </Suspense>
  );
}
