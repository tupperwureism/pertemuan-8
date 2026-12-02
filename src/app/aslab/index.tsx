import { router, type Href } from 'expo-router';
import { useCallback } from 'react';

import { AslabWorkspace } from '@/components/workspace/aslab-workspace';
import { useAuth } from '@/context/AuthContext';
import { useSubscription } from '@/hooks/use-subscription';
import {
  subscribeAllFinesForAslab,
  subscribeAllLabs,
  subscribeAllPaymentTransactionsForAslab,
  subscribeAllSessionsForAslab,
  subscribeAllUsers,
  subscribeLabMembers,
} from '@/services/aslabService';
import { getErrorMessage } from '@/services/authService';

/** Dashboard Keberlangsungan Laboratorium & Riwayat Keuangan Denda (SRS-33). */
export default function AslabDashboardScreen() {
  const { profile } = useAuth();

  const subLabs = useCallback(
    (cb: Parameters<typeof subscribeAllLabs>[0], err: Parameters<typeof subscribeAllLabs>[1]) =>
      subscribeAllLabs(cb, err),
    [],
  );
  const subMembers = useCallback(
    (
      cb: Parameters<typeof subscribeLabMembers>[1],
      err: Parameters<typeof subscribeLabMembers>[2],
    ) => subscribeLabMembers(null, cb, err),
    [],
  );
  const subUsers = useCallback(
    (cb: Parameters<typeof subscribeAllUsers>[0], err: Parameters<typeof subscribeAllUsers>[1]) =>
      subscribeAllUsers(cb, err),
    [],
  );
  const subSessions = useCallback(
    (
      cb: Parameters<typeof subscribeAllSessionsForAslab>[0],
      err: Parameters<typeof subscribeAllSessionsForAslab>[1],
    ) => subscribeAllSessionsForAslab(cb, err),
    [],
  );
  const subFines = useCallback(
    (
      cb: Parameters<typeof subscribeAllFinesForAslab>[0],
      err: Parameters<typeof subscribeAllFinesForAslab>[1],
    ) => subscribeAllFinesForAslab(cb, err),
    [],
  );
  const subTxs = useCallback(
    (
      cb: Parameters<typeof subscribeAllPaymentTransactionsForAslab>[0],
      err: Parameters<typeof subscribeAllPaymentTransactionsForAslab>[1],
    ) => subscribeAllPaymentTransactionsForAslab(cb, err),
    [],
  );

  const { data: labs, loading: loadingLabs, error: errorLabs, retry: retryLabs } =
    useSubscription(subLabs);
  const { data: members, error: errorMembers, retry: retryMembers } = useSubscription(subMembers);
  const { data: users, error: errorUsers, retry: retryUsers } = useSubscription(subUsers);
  const { data: sessions, loading: loadingSessions, error: errorSessions, retry: retrySessions } =
    useSubscription(subSessions);
  const { data: fines, error: errorFines, retry: retryFines } = useSubscription(subFines);
  const { data: transactions, error: errorTransactions, retry: retryTransactions } =
    useSubscription(subTxs);

  const rootError = errorLabs ?? errorSessions;
  const secondaryError = errorMembers ?? errorUsers ?? errorFines ?? errorTransactions;

  const retrySecondary = () => {
    if (errorMembers) retryMembers();
    if (errorUsers) retryUsers();
    if (errorFines) retryFines();
    if (errorTransactions) retryTransactions();
  };

  return (
    <AslabWorkspace
      userName={profile?.nama?.replace(/\s+/g, ' ').trim() || 'Aslab'}
      userCode={profile?.nomorInduk || 'ASLAB'}
      labs={labs ?? []}
      members={members ?? []}
      users={users ?? []}
      sessions={sessions ?? []}
      fines={fines ?? []}
      transactions={transactions ?? []}
      loading={loadingLabs || loadingSessions}
      rootErrorMessage={rootError ? getErrorMessage(rootError) : null}
      secondaryErrorMessage={secondaryError ? getErrorMessage(secondaryError) : null}
      onRetryRoot={() => {
        retryLabs();
        retrySessions();
      }}
      onRetrySecondary={retrySecondary}
      onOpenLabs={() => router.push('/aslab/labs' as Href)}
      onOpenDistribusi={() => router.push('/aslab/distribusi' as Href)}
      onOpenPeta={() => router.push('/peta' as Href)}
    />
  );
}
