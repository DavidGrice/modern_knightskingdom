'use client';
import dynamic from 'next/dynamic';
import Plaque from '@/components/ui/Plaque';

const App = dynamic(() => import('@/components/App'), {
  ssr: false,
  loading: () => <Plaque>Saddling up</Plaque>,
});

export default function Page() {
  return (
    <main>
      <App />
    </main>
  );
}
