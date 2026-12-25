'use client';
import dynamic from 'next/dynamic';
import { notFound } from 'next/navigation';

const Gallery = dynamic(() => import('@/components/ui/kit/Gallery'), { ssr: false });

/** Every part of the interface's kit on one page, to look a style over while working on it: `/kit?style=brick`. The game
 *  itself has no such page. */
export default function KitPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <Gallery />;
}
