import type { SessionDoc } from '@/types/firebase';

export const ASPRAK_REASON_CATEGORIES = [
  'Bentrok Akademik',
  'Sakit / Darurat',
  'Tugas Kampus',
  'Kendala Lab',
  'Lainnya',
] as const;

export type AsprakReasonCategory = (typeof ASPRAK_REASON_CATEGORIES)[number];

const PREFIX_OPEN = '[Jadwal Disesuaikan: ';
const PREFIX_CLOSE = ']';

/**
 * Menyusun catatan sesi dengan tag alasan penyesuaian Asprak tetap berada di bawah batas 500 karakter.
 */
export function buildRescheduleCatatan(
  category: string,
  detail: string,
  extraNote?: string,
): string {
  const cleanDetail = detail.trim().replace(/[\[\]]/g, '');
  const cleanCategory = category.trim().replace(/[\[\]]/g, '') || 'Lainnya';
  const reasonLabel =
    cleanDetail.length > 0 ? `${cleanCategory} - ${cleanDetail}` : cleanCategory;
  const header = `${PREFIX_OPEN}${reasonLabel}${PREFIX_CLOSE}`;
  const cleanNote = (extraNote ?? '').trim();

  if (!cleanNote) {
    return header.slice(0, 500);
  }
  const combined = `${header} ${cleanNote}`;
  return combined.slice(0, 500);
}

/**
 * Memisahkan alasan penyesuaian jadwal Asprak (jika ada) dari catatan praktikum biasa.
 */
export function parseSessionCatatan(rawCatatan?: string | null): {
  adjustedReason: string | null;
  noteBody: string;
} {
  const clean = (rawCatatan ?? '').trim();
  if (!clean.startsWith(PREFIX_OPEN)) {
    return { adjustedReason: null, noteBody: clean };
  }
  const closeIdx = clean.indexOf(PREFIX_CLOSE, PREFIX_OPEN.length);
  if (closeIdx === -1) {
    return { adjustedReason: null, noteBody: clean };
  }
  const adjustedReason = clean.slice(PREFIX_OPEN.length, closeIdx).trim();
  const rest = clean.slice(closeIdx + 1).trim();
  return {
    adjustedReason: adjustedReason || null,
    noteBody: rest,
  };
}

export interface ScheduleConflict {
  session: SessionDoc;
  sameRoom: boolean;
}

/**
 * Memeriksa tabrakan waktu dengan sesi lain pada kelas Asprak yang belum ditutup.
 */
export function findScheduleConflicts({
  targetSessionId,
  startsAt,
  endsAt,
  labId,
  ruangan,
  sessions,
}: {
  targetSessionId: string;
  startsAt: Date;
  endsAt: Date;
  labId: string | null;
  ruangan: string;
  sessions: SessionDoc[];
}): ScheduleConflict[] {
  const startMs = startsAt.getTime();
  const endMs = endsAt.getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    return [];
  }

  const normalizedRoom = ruangan.trim().toLowerCase();
  const conflicts: ScheduleConflict[] = [];

  for (const s of sessions) {
    if (s.id === targetSessionId || s.status === 'DITUTUP') continue;
    const sStart = s.startsAt?.toMillis();
    const sEnd = s.endsAt?.toMillis();
    if (!sStart || !sEnd) continue;

    if (startMs < sEnd && endMs > sStart) {
      const sameRoom = Boolean(
        (labId && s.labId && labId === s.labId) ||
          (normalizedRoom && s.ruangan.trim().toLowerCase() === normalizedRoom),
      );
      conflicts.push({ session: s, sameRoom });
    }
  }

  return conflicts;
}
