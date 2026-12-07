import { Redirect, router, type Href } from 'expo-router';
import { useCallback, useMemo } from 'react';

import { JadwalWorkspace } from '@/components/workspace/jadwal-workspace';
import { useAuth } from '@/context/AuthContext';
import { useLabs, useSessions, useVisibleClasses } from '@/hooks/use-firestore-data';
import { useMyFines } from '@/hooks/use-payments';
import { usePushRegistration } from '@/hooks/use-push-registration';
import { useSubscription } from '@/hooks/use-subscription';
import { getErrorMessage } from '@/services/authService';
import { subscribeAllPermissions } from '@/services/permissionService';

export default function JadwalPraktikumScreen() {
  const { role } = useAuth();

  // Strict role isolation: Aslab selalu diarahkan ke dashboard operasional Aslab.
  if (role === 'aslab') {
    return <Redirect href={'/aslab' as Href} />;
  }

  return <JadwalRoleWorkspace activeRole={role === 'asisten' ? 'asisten' : 'praktikan'} />;
}

function JadwalRoleWorkspace({ activeRole }: { activeRole: 'praktikan' | 'asisten' }) {
  const { uid, profile } = useAuth();
  const { data: sessions, loading, error, retry } = useSessions();
  const { data: classes } = useVisibleClasses(activeRole);
  const { data: labs } = useLabs();
  const { data: myFines } = useMyFines(activeRole === 'praktikan' ? uid : null);
  const pushRegistration = usePushRegistration();

  const subscribeAsprakPermissions = useCallback(
    (
      cb: Parameters<typeof subscribeAllPermissions>[0],
      err: Parameters<typeof subscribeAllPermissions>[1],
    ) => subscribeAllPermissions(cb, err),
    [],
  );
  const { data: asprakPermissions } = useSubscription(
    activeRole === 'asisten' ? subscribeAsprakPermissions : null,
  );

  const unpaidSummary = useMemo(() => {
    const unpaid = (myFines ?? []).filter((fine) => fine.status === 'UNPAID');
    return {
      count: unpaid.length,
      total: unpaid.reduce((sum, fine) => sum + fine.amount, 0),
    };
  }, [myFines]);

  const pendingPermissionCount = useMemo(
    () => (asprakPermissions ?? []).filter((item) => item.status === 'PENDING').length,
    [asprakPermissions],
  );

  return (
    <JadwalWorkspace
      role={activeRole}
      userName={
        profile?.nama?.replace(/\s+/g, ' ').trim() ||
        (activeRole === 'asisten' ? 'Asprak' : 'Praktikan')
      }
      sessions={sessions ?? []}
      classes={classes ?? []}
      labs={labs ?? []}
      loading={loading}
      errorMessage={error ? getErrorMessage(error) : null}
      onRetry={retry}
      unpaidSummary={unpaidSummary}
      pendingPermissionCount={pendingPermissionCount}
      pushBanner={pushRegistration}
      onOpenSession={(session) =>
        router.push(
          (activeRole === 'asisten'
            ? `/asisten/${session.id}`
            : `/praktikan/${session.id}`) as Href,
        )
      }
      onOpenRiwayat={() => router.push('/praktikan/riwayat' as Href)}
      onOpenIzin={() => router.push('/praktikan/izin' as Href)}
      onOpenDenda={() => router.push('/praktikan/denda' as Href)}
      onOpenKelasSaya={() =>
        router.push(
          (activeRole === 'asisten' ? '/asisten/admin' : '/praktikan/kelas') as Href,
        )
      }
      onOpenPeriksaIzin={() => router.push('/asisten/izin' as Href)}
    />
  );
}
