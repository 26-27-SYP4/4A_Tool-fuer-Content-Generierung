'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [email, setEmail] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return;
      if (!session && pathname !== '/login') {
        router.replace('/login');
      } else {
        setEmail(session?.user.email ?? null);
      }
      setChecking(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session && pathname !== '/login') {
        setEmail(null);
        router.replace('/login');
      } else {
        setEmail(session?.user.email ?? null);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [pathname, router]);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace('/login');
  }

  if (pathname === '/login') {
    return <>{children}</>;
  }

  if (checking || !email) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-gray-500">
        Laden...
      </div>
    );
  }

  return (
    <>
      <header className="border-b px-6 py-3 flex items-center justify-between text-sm">
        <span className="font-semibold">SEO-Blog-Werkstatt</span>
        <div className="flex items-center gap-4">
          <span className="text-gray-600">{email}</span>
          <button
            onClick={handleLogout}
            className="border rounded px-3 py-1 hover:bg-gray-100"
          >
            Abmelden
          </button>
        </div>
      </header>
      {children}
    </>
  );
}
