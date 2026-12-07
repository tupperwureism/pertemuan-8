import type { SessionDoc } from '@/types/firebase';

function startMillis(session: SessionDoc): number {
  return session.startsAt?.toMillis() ?? 0;
}

/**
 * Urutan jadwal untuk tampilan operasional:
 * 1. sesi yang sedang dibuka (yang paling baru lebih dahulu),
 * 2. sesi mendatang (yang paling dekat lebih dahulu),
 * 3. sesi lampau/ditutup (yang paling baru lebih dahulu).
 *
 * Listener Firestore sengaja tidak diubah agar konsumen data lain tetap kompatibel.
 */
export function sortSessionsForDisplay(
  sessions: SessionDoc[],
  nowMs: number = Date.now(),
): SessionDoc[] {
  const rank = (session: SessionDoc): number => {
    if (session.status === 'DIBUKA') return 0;
    if (session.status === 'BELUM_DIBUKA' && startMillis(session) >= nowMs) return 1;
    return 2;
  };

  return [...sessions].sort((a, b) => {
    const rankDiff = rank(a) - rank(b);
    if (rankDiff !== 0) return rankDiff;

    const aStart = startMillis(a);
    const bStart = startMillis(b);
    if (rank(a) === 1) return aStart - bStart;
    return bStart - aStart;
  });
}
