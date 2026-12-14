import {
  Car, GraduationCap, Hammer, House, MessageCircle, Palette, PartyPopper, Scissors, Shield, ShoppingBag,
  ShoppingBasket, SprayCan, Star, Stethoscope, CalendarDays, Phone, type LucideIcon,
} from "lucide-react";
import type { Category } from "@/lib/data";

/**
 * One line-icon set for the whole app (lucide), instead of emoji, so every screen
 * uses the same stroke width and colors from the community theme.
 */
export const SECTION_ICONS = {
  home: House,
  ask: MessageCircle,
  market: ShoppingBag,
  events: CalendarDays,
  workers: Star,
  admin: Shield,
  contacts: Phone,
} satisfies Record<string, LucideIcon>;
export type SectionIcon = keyof typeof SECTION_ICONS;

export function SectionGlyph({ name, className = "h-5 w-5" }: { name: SectionIcon; className?: string }) {
  const Icon = SECTION_ICONS[name];
  return <Icon aria-hidden className={className} strokeWidth={1.8} />;
}

const CATEGORY_ICONS: Record<Category, LucideIcon> = {
  home: Hammer,
  health: Stethoscope,
  teachers: GraduationCap,
  learning: Palette,
  shops: ShoppingBasket,
  transport: Car,
  household: SprayCan,
  beauty: Scissors,
  events: PartyPopper,
};

export function CategoryGlyph({ category, className = "h-5 w-5" }: { category: Category; className?: string }) {
  const Icon = CATEGORY_ICONS[category];
  return <Icon aria-hidden className={className} strokeWidth={1.8} />;
}
