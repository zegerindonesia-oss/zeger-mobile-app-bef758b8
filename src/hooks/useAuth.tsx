import { useState, useEffect, createContext, useContext } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { UserRole, Profile } from "@/lib/types";


interface AuthContextType {
  user: User | null;
  session: Session | null;
  userProfile: Profile | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  userProfile: null,
  loading: true,
  signOut: async () => {},
});

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [userProfile, setUserProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchUserProfile = async (userId: string) => {
    try {
      const { data: existing, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();

      if (error) throw error;

      if (!existing) {
        // Create minimal profile if missing (requires INSERT policy)
        const { data: { user } } = await supabase.auth.getUser();
        const fullName = user?.email?.split('@')[0] || 'Pengguna';
        await supabase.from('profiles').insert({
          user_id: userId,
          full_name: fullName,
          role: 'customer',
          is_active: true
        });
        // Refetch after insert
        const { data: created } = await supabase
          .from('profiles')
          .select('*')
          .eq('user_id', userId)
          .maybeSingle();
        if (created) {
          try { localStorage.setItem(`pos_profile_cache_${userId}`, JSON.stringify(created)); } catch { /* ignore */ }
        }
        setUserProfile(created as Profile);
        setLoading(false); // ✅ SET LOADING FALSE AFTER PROFILE SET
        return;
      }

      try { localStorage.setItem(`pos_profile_cache_${userId}`, JSON.stringify(existing)); } catch { /* ignore */ }
      setUserProfile(existing as Profile);
      setLoading(false); // ✅ SET LOADING FALSE AFTER PROFILE SET
    } catch (error) {
      console.error('Error fetching user profile:', error);
      // Offline fallback: restore cached profile so POS remains usable without internet
      try {
        const cached = localStorage.getItem(`pos_profile_cache_${userId}`);
        if (cached) setUserProfile(JSON.parse(cached) as Profile);
      } catch { /* ignore */ }
      setLoading(false); // ✅ SET LOADING FALSE EVEN ON ERROR
    }
  };

  const signOut = async () => {
    try {
      // Clean up auth state
      Object.keys(localStorage).forEach((key) => {
        if (key.startsWith('supabase.auth.') || key.includes('sb-') || key.startsWith('pos_profile_cache_')) {
          localStorage.removeItem(key);
        }
      });
      
      await supabase.auth.signOut({ scope: 'global' });
      
      // Force redirect to auth page
      window.location.href = '/auth';
    } catch (error) {
      console.error('Error signing out:', error);
      window.location.href = '/auth';
    }
  };

  useEffect(() => {
    // Set up auth state listener
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setSession(session);
        setUser(session?.user ?? null);
        
        if (session?.user) {
          // Defer profile fetching to prevent deadlocks
          setTimeout(() => {
            fetchUserProfile(session.user.id);
          }, 0);
        } else {
          setUserProfile(null);
          setLoading(false); // ✅ SET LOADING FALSE FOR LOGOUT CASE
        }
        
        // Handle role-based redirects after login
        if (event === 'SIGNED_IN' && session?.user) {
          setTimeout(() => {
            // Will redirect based on role after profile is fetched
          }, 100);
        }
      }
    );

    // Check for existing session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      
      if (session?.user) {
        setTimeout(() => {
          fetchUserProfile(session.user.id);
        }, 0);
      } else {
        setLoading(false); // ✅ SET LOADING FALSE IF NO SESSION
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  return (
    <AuthContext.Provider 
      value={{ 
        user, 
        session, 
        userProfile, 
        loading, 
        signOut 
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};