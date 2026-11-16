import { NavLink } from 'react-router-dom';
import { CRM_SECTIONS } from '@/lib/crm-navigation';
import { useAuth } from '@/hooks/useAuth';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function CRMNavigation() {
  const { userProfile } = useAuth();
  return <nav aria-label="Menu CRM" className="flex flex-wrap gap-1 border-b pb-3">
    {CRM_SECTIONS.filter(s => userProfile && s.roles.includes(userProfile.role)).map(s => <NavLink key={s.id} to={s.path}
      className={({ isActive }) => cn(buttonVariants({ variant: isActive ? 'secondary' : 'ghost', size: 'sm' }), 'text-xs')}>
      {s.label}
    </NavLink>)}
  </nav>;
}