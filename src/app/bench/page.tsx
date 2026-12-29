'use client';
import dynamic from 'next/dynamic';
import { notFound } from 'next/navigation';

const Bench = dynamic(() => import('@/components/forge/Bench'), { ssr: false });

/** Every weapon one can make, to turn round and to read, while working on what they are made of: `/bench`. The game itself
 *  has no such page. */
export default function BenchPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <Bench />;
}
