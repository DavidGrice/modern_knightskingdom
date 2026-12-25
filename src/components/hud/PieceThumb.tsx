'use client';
// A piece of the catalogue in small, wherever one is offered: its picture, or where it has none the sign that stands for it.
import { BUILDABLE_BY_ID } from '@/game/data/buildables';
import Ico from '../ui/Ico';

export default function PieceThumb({ type, className = '', alt = '' }: { type: string; className?: string; alt?: string }) {
  const { thumb, icon } = BUILDABLE_BY_ID[type];
  if (!thumb) return <div className={`${className} b-ico`.trim()}><Ico e={icon} /></div>;
  return <img className={className || undefined} src={thumb} alt={alt} draggable={false} />;
}
