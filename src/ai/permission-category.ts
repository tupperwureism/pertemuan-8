import type { PermissionCategory } from '@/types/firebase';

export type PermissionCategoryResult = {
  category: PermissionCategory;
  method: 'rule-based';
  matchedKeywords: string[];
};

const CATEGORY_KEYWORDS: Record<Exclude<PermissionCategory, 'LAINNYA'>, string[]> = {
  SAKIT: [
    'sakit',
    'demam',
    'flu',
    'batuk',
    'pusing',
    'migrain',
    'dokter',
    'rumah sakit',
    'berobat',
    'kontrol',
    'rawat inap',
  ],
  KELUARGA: [
    'keluarga',
    'orang tua',
    'ayah',
    'ibu',
    'saudara',
    'meninggal',
    'pemakaman',
    'acara keluarga',
  ],
  AKADEMIK: [
    'lomba',
    'seminar',
    'organisasi',
    'kepanitiaan',
    'kegiatan kampus',
    'ujian',
    'presentasi',
    'bimbingan',
  ],
  TRANSPORTASI: [
    'motor',
    'mobil',
    'kendaraan',
    'ban bocor',
    'mogok',
    'macet',
    'transportasi',
    'kecelakaan',
  ],
};

function normalizeReason(reason: string): string {
  return reason
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Mengelompokkan alasan izin dengan aturan kata kunci yang transparan.
 * Ini bukan keluaran model sentimen dan tidak menentukan keputusan izin.
 */
export function classifyPermissionCategory(reason: string): PermissionCategoryResult {
  const normalized = normalizeReason(reason);

  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    const matchedKeywords = keywords.filter((keyword) => normalized.includes(keyword));
    if (matchedKeywords.length > 0) {
      return {
        category: category as Exclude<PermissionCategory, 'LAINNYA'>,
        method: 'rule-based',
        matchedKeywords,
      };
    }
  }

  return {
    category: 'LAINNYA',
    method: 'rule-based',
    matchedKeywords: [],
  };
}
