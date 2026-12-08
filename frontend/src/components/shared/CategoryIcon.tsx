import {
  Building2,
  Coffee,
  Compass,
  Dumbbell,
  GraduationCap,
  Home,
  Scissors,
  ShoppingBag,
  Store,
  UtensilsCrossed,
} from 'lucide-react';

export function CategoryIcon({
  iconName,
  className = 'h-4 w-4',
}: {
  iconName: string;
  className?: string;
}) {
  switch (iconName) {
    case 'UtensilsCrossed':
      return <UtensilsCrossed className={className} aria-hidden="true" />;
    case 'Coffee':
      return <Coffee className={className} aria-hidden="true" />;
    case 'Building2':
      return <Building2 className={className} aria-hidden="true" />;
    case 'Dumbbell':
      return <Dumbbell className={className} aria-hidden="true" />;
    case 'Scissors':
      return <Scissors className={className} aria-hidden="true" />;
    case 'Home':
      return <Home className={className} aria-hidden="true" />;
    case 'GraduationCap':
      return <GraduationCap className={className} aria-hidden="true" />;
    case 'ShoppingBag':
      return <ShoppingBag className={className} aria-hidden="true" />;
    case 'Compass':
      return <Compass className={className} aria-hidden="true" />;
    default:
      return <Store className={className} aria-hidden="true" />;
  }
}
