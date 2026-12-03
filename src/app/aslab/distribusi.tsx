import { useCallback, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { BulkReviewList } from '@/components/aslab/bulk-review-list';
import {
  ConfirmSheet,
  EmptyState,
  ErrorBanner,
  ErrorState,
  FormField,
  PrimaryButton,
} from '@/components/screen-kit';
import { QuestShell } from '@/components/ui/quest-shell';
import { WorkspaceSkeleton } from '@/components/ui/skeleton-preview';
import { FontFamilies } from '@/constants/theme';
import { useThemeMode } from '@/context/ThemeModeContext';
import { useSubscription } from '@/hooks/use-subscription';
import {
  downloadOrShareCsvTemplate,
  getCsvDemoSample,
  parseCsvRows,
  type CsvReviewRow,
} from '@/lib/csv';
import {
  assignUsersToLab,
  moveMemberBetweenLabs,
  removeMemberFromLab,
  subscribeAllLabs,
  subscribeAllUsers,
  subscribeLabMembers,
  type BulkOperationSummary,
} from '@/services/aslabService';
import { getErrorMessage } from '@/services/authService';
import type { LabMemberDoc, UserRole } from '@/types/firebase';

type Tab = 'praktikan' | 'asprak' | 'pindah';
type InsertMode = 'single' | 'bulk';
type MoveRoleFilter = 'praktikan' | 'staff';

/** Distribusi anggota lab (SRS-32): Insert Praktikan, Insert Asprak, & Pindah Lab. */
export default function AslabDistributionScreen() {
  const { palette } = useThemeMode();

  const subLabs = useCallback(
    (cb: Parameters<typeof subscribeAllLabs>[0], err: Parameters<typeof subscribeAllLabs>[1]) =>
      subscribeAllLabs(cb, err),
    [],
  );
  const subUsers = useCallback(
    (cb: Parameters<typeof subscribeAllUsers>[0], err: Parameters<typeof subscribeAllUsers>[1]) =>
      subscribeAllUsers(cb, err),
    [],
  );
  const subMembers = useCallback(
    (
      cb: Parameters<typeof subscribeLabMembers>[1],
      err: Parameters<typeof subscribeLabMembers>[2],
    ) => subscribeLabMembers(null, cb, err),
    [],
  );

  const { data: labs, loading: labsLoading, error: labsError, retry: retryLabs } =
    useSubscription(subLabs);
  const { data: users } = useSubscription(subUsers);
  const { data: members } = useSubscription(subMembers);

  const [activeTab, setActiveTab] = useState<Tab>('praktikan');
  const [insertMode, setInsertMode] = useState<InsertMode>('single');
  const [selectedLabId, setSelectedLabId] = useState<string>('');
  const [singleIdentifier, setSingleIdentifier] = useState('');

  const [csvTextPraktikan, setCsvTextPraktikan] = useState('');
  const [rowsPraktikan, setRowsPraktikan] = useState<CsvReviewRow[]>([]);
  const [csvTextAsprak, setCsvTextAsprak] = useState('');
  const [rowsAsprak, setRowsAsprak] = useState<CsvReviewRow[]>([]);

  const [moveRole, setMoveRole] = useState<MoveRoleFilter>('praktikan');
  const [fromLabId, setFromLabId] = useState('');
  const [toLabId, setToLabId] = useState('');
  const [selectedMemberUid, setSelectedMemberUid] = useState('');

  const [saving, setSaving] = useState(false);
  const [memberToRemove, setMemberToRemove] = useState<LabMemberDoc | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');
  const [summary, setSummary] = useState<BulkOperationSummary | null>(null);

  const labList = useMemo(() => labs ?? [], [labs]);
  const activeLabId = labList.some((l) => l.id === selectedLabId)
    ? selectedLabId
    : labList[0]?.id ?? '';
  const activeFromLabId = labList.some((l) => l.id === fromLabId)
    ? fromLabId
    : labList[0]?.id ?? '';
  const activeToLabId =
    toLabId !== activeFromLabId && labList.some((l) => l.id === toLabId) ? toLabId : '';

  const targetRole: 'praktikan' | 'asisten' = activeTab === 'asprak' ? 'asisten' : 'praktikan';
  const csvType = activeTab === 'asprak' ? 'asprak' : 'praktikan';
  const csvText = activeTab === 'asprak' ? csvTextAsprak : csvTextPraktikan;
  const setCsvText = activeTab === 'asprak' ? setCsvTextAsprak : setCsvTextPraktikan;
  const reviewRows = activeTab === 'asprak' ? rowsAsprak : rowsPraktikan;
  const setReviewRows = activeTab === 'asprak' ? setRowsAsprak : setRowsPraktikan;

  const candidateUsers = useMemo(
    () => (users ?? []).filter((u) => u.role === targetRole),
    [users, targetRole],
  );

  const normalizedMembers = useMemo(
    () =>
      (members ?? []).map((m) => ({
        ...m,
        nama: m.nama.replace(/\s+/g, ' ').trim(),
        nomorInduk: m.nomorInduk.replace(/\s+/g, ' ').trim(),
      })),
    [members],
  );

  const labMembersForMove = useMemo(() => {
    const allowed: UserRole[] = moveRole === 'praktikan' ? ['praktikan'] : ['asisten', 'aslab'];
    return normalizedMembers.filter(
      (m) => m.labId === activeFromLabId && allowed.includes(m.role),
    );
  }, [normalizedMembers, activeFromLabId, moveRole]);

  const currentLabMembers = useMemo(
    () => normalizedMembers.filter((m) => m.labId === activeLabId && m.role === targetRole),
    [normalizedMembers, activeLabId, targetRole],
  );

  const currentLabMemberUids = useMemo(
    () => new Set(currentLabMembers.map((m) => m.uid)),
    [currentLabMembers],
  );

  const clearFeedback = () => {
    setErrorMsg('');
    setNoticeMsg('');
    setSummary(null);
  };

  const handleTabChange = (tab: Tab) => {
    setActiveTab(tab);
    clearFeedback();
  };

  const handleSingleAssign = async (identifierOverride?: string) => {
    const raw = (identifierOverride ?? singleIdentifier).trim();
    if (!activeLabId) {
      setErrorMsg('Pilih laboratorium tujuan terlebih dahulu.');
      return;
    }
    if (!raw) {
      setErrorMsg('Masukkan email atau NIM/kode pengguna.');
      return;
    }

    setSaving(true);
    clearFeedback();
    try {
      const res = await assignUsersToLab(activeLabId, targetRole, [
        raw.includes('@') ? { email: raw } : { nomorInduk: raw },
      ]);
      setSummary(res);
      if (res.succeeded > 0 && !identifierOverride) {
        setSingleIdentifier('');
      }
    } catch (e) {
      setErrorMsg(getErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadTemplate = async () => {
    clearFeedback();
    try {
      const res = await downloadOrShareCsvTemplate(csvType);
      setNoticeMsg(
        res === 'url'
          ? `Template CSV ${csvType} dibuka lewat browser.`
          : `Template CSV ${csvType} dibagikan (fallback offline).`,
      );
    } catch (e) {
      setErrorMsg(getErrorMessage(e));
    }
  };

  const handleParseBulk = () => {
    clearFeedback();
    const parsed = parseCsvRows(csvText, csvType);
    if (parsed.length === 0) {
      setErrorMsg(`Masukkan minimal 1 baris CSV ${csvType} terlebih dahulu.`);
      setReviewRows([]);
      return;
    }
    setReviewRows(parsed);
  };

  const handleSubmitBulk = async (acceptedRows: CsvReviewRow[]) => {
    if (!activeLabId) {
      setErrorMsg('Pilih laboratorium tujuan terlebih dahulu.');
      return;
    }
    setSaving(true);
    clearFeedback();
    try {
      const rows = acceptedRows.map((r) => ({
        email: r.values.email ?? '',
        nomorInduk: csvType === 'praktikan' ? r.values.nim ?? '' : r.values.kode ?? '',
        nama: r.values.nama ?? '',
      }));
      const res = await assignUsersToLab(activeLabId, targetRole, rows);
      setSummary(res);
      if (res.failed.length === 0) {
        setReviewRows([]);
        setCsvText('');
      }
    } catch (e) {
      setErrorMsg(getErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const handleMove = async () => {
    if (!activeFromLabId || !activeToLabId || !selectedMemberUid) {
      setErrorMsg('Pilih lab asal, anggota yang dipindah, dan lab tujuan.');
      return;
    }
    setSaving(true);
    clearFeedback();
    try {
      await moveMemberBetweenLabs({
        uid: selectedMemberUid,
        fromLabId: activeFromLabId,
        toLabId: activeToLabId,
      });
      setNoticeMsg('Anggota berhasil dipindahkan ke lab tujuan (jadwal sesi tidak berubah).');
      setSelectedMemberUid('');
    } catch (e) {
      setErrorMsg(getErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmRemove = async () => {
    if (!memberToRemove) return;
    setSaving(true);
    clearFeedback();
    try {
      await removeMemberFromLab({
        labId: memberToRemove.labId,
        uid: memberToRemove.uid,
        role: memberToRemove.role,
      });
      setNoticeMsg(`${memberToRemove.nama} dikeluarkan dari laboratorium.`);
      setMemberToRemove(null);
    } catch (e) {
      setErrorMsg(getErrorMessage(e));
      setMemberToRemove(null);
    } finally {
      setSaving(false);
    }
  };

  const renderLabChips = (selected: string, onSelect: (id: string) => void, excludeId?: string) => (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chipsRow}
    >
      {labList
        .filter((l) => l.id !== excludeId)
        .map((lab) => {
          const active = selected === lab.id;
          return (
            <Pressable
              key={lab.id}
              accessibilityRole="button"
              onPress={() => onSelect(lab.id)}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? palette.accentBg : palette.surfaceSubtle,
                  borderColor: active ? palette.accentBg : palette.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  { color: active ? palette.accentInk : palette.inkSoft },
                ]}
              >
                {lab.nama}
              </Text>
            </Pressable>
          );
        })}
    </ScrollView>
  );

  const tabControl = (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chipsRow}
    >
      {(
        [
          { key: 'praktikan', label: 'Praktikan' },
          { key: 'asprak', label: 'Asprak' },
          { key: 'pindah', label: 'Pindah Lab' },
        ] as { key: Tab; label: string }[]
      ).map((t) => {
        const active = activeTab === t.key;
        return (
          <Pressable
            key={t.key}
            accessibilityRole="button"
            onPress={() => handleTabChange(t.key)}
            style={[
              styles.chip,
              {
                backgroundColor: active ? palette.primaryBg : palette.surface,
                borderColor: active ? palette.primaryBg : palette.border,
              },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                { color: active ? palette.primaryInk : palette.inkMuted },
              ]}
            >
              {t.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );

  const roleLabel = activeTab === 'asprak' ? 'Asprak' : 'Praktikan';
  const idLabel = activeTab === 'asprak' ? 'Kode Asprak' : 'NIM';

  return (
    <QuestShell
      activeNav="aslab-distribusi"
      title="Distribusi & Pindah Lab"
      subtitle="Penempatan praktikan, Asprak, dan mutasi anggota antar laboratorium"
      topControls={tabControl}
      roleOverride="aslab"
    >
      {labsLoading ? (
        <WorkspaceSkeleton label="Memuat data laboratorium dan pengguna..." />
      ) : labsError ? (
        <View style={styles.centerWrap}>
          <ErrorState message={getErrorMessage(labsError)} onRetry={retryLabs} />
        </View>
      ) : labList.length === 0 ? (
        <View style={styles.centerWrap}>
          <EmptyState
            icon="inbox"
            title="Belum ada laboratorium"
            subtitle="Buat minimal 1 laboratorium pada menu Kelola Lab sebelum mendistribusikan anggota."
          />
        </View>
      ) : (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.flex1}
        >
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {activeTab !== 'pindah' ? (
              <View style={styles.sectionStack}>
                <View
                  style={[
                    styles.card,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.cardTitle, { color: palette.ink }]}>
                    1. Pilih Laboratorium Tujuan
                  </Text>
                  {renderLabChips(activeLabId, setSelectedLabId)}

                  <Text style={[styles.helperNote, { color: palette.inkMuted }]}>
                    Anggota {roleLabel} saat ini: {currentLabMembers.length} orang
                  </Text>

                  {currentLabMembers.length > 0 ? (
                    <View style={styles.memberChipsWrap}>
                      {currentLabMembers.map((m) => (
                        <View
                          key={m.id}
                          style={[
                            styles.memberBadge,
                            { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
                          ]}
                        >
                          <Text style={[styles.memberBadgeText, { color: palette.ink }]}>
                            {m.nama} ({m.nomorInduk})
                          </Text>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Keluarkan ${m.nama} dari lab`}
                            disabled={saving}
                            onPress={() => setMemberToRemove(m)}
                          >
                            <Text style={[styles.memberRemoveText, { color: palette.dangerInk }]}>
                              Keluarkan
                            </Text>
                          </Pressable>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>

                <View style={styles.subModeRow}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setInsertMode('single');
                      clearFeedback();
                    }}
                    style={[
                      styles.subModeBtn,
                      {
                        backgroundColor:
                          insertMode === 'single' ? palette.primaryBg : palette.surface,
                        borderColor:
                          insertMode === 'single' ? palette.primaryBg : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.subModeText,
                        {
                          color: insertMode === 'single' ? palette.primaryInk : palette.inkMuted,
                        },
                      ]}
                    >
                      Single Insert {roleLabel}
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setInsertMode('bulk');
                      clearFeedback();
                    }}
                    style={[
                      styles.subModeBtn,
                      {
                        backgroundColor:
                          insertMode === 'bulk' ? palette.primaryBg : palette.surface,
                        borderColor: insertMode === 'bulk' ? palette.primaryBg : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.subModeText,
                        { color: insertMode === 'bulk' ? palette.primaryInk : palette.inkMuted },
                      ]}
                    >
                      Bulk CSV {roleLabel}
                    </Text>
                  </Pressable>
                </View>

                {insertMode === 'single' ? (
                  <View
                    style={[
                      styles.card,
                      { backgroundColor: palette.surface, borderColor: palette.border },
                    ]}
                  >
                    <Text style={[styles.cardTitle, { color: palette.ink }]}>
                      2. Tambah 1 {roleLabel} ke Lab
                    </Text>
                    <FormField
                      label={`Email atau ${idLabel} Terdaftar`}
                      value={singleIdentifier}
                      onChangeText={setSingleIdentifier}
                      placeholder={
                        activeTab === 'asprak'
                          ? 'asprak@example.com / ASP-01'
                          : 'mhs@example.com / 2406...'
                      }
                      autoCapitalize="none"
                    />
                    <PrimaryButton
                      label={`Tambahkan ${roleLabel}`}
                      tone="accent"
                      loading={saving}
                      onPress={() => void handleSingleAssign()}
                    />

                    <Text style={[styles.subLabel, { color: palette.inkSoft }]}>
                      Atau pilih cepat dari daftar akun {roleLabel}:
                    </Text>
                    {candidateUsers.length === 0 ? (
                      <Text style={[styles.helperNote, { color: palette.inkMuted }]}>
                        Belum ada akun terdaftar dengan role {roleLabel}.
                      </Text>
                    ) : (
                      <View style={styles.quickList}>
                        {candidateUsers.map((u) => {
                          const alreadyInLab = currentLabMemberUids.has(u.uid);
                          return (
                            <Pressable
                              key={u.uid}
                              accessibilityRole="button"
                              disabled={saving || alreadyInLab}
                              onPress={() => void handleSingleAssign(u.email)}
                              style={[
                                styles.quickUserRow,
                                { backgroundColor: palette.surfaceSubtle },
                                alreadyInLab && styles.quickUserDisabled,
                              ]}
                            >
                              <View style={styles.flex1}>
                                <Text style={[styles.quickUserName, { color: palette.ink }]}>
                                  {u.nama}
                                </Text>
                                <Text style={[styles.quickUserSub, { color: palette.inkMuted }]}>
                                  {u.nomorInduk || '-'} · {u.email}
                                </Text>
                              </View>
                              <Text
                                style={[
                                  alreadyInLab ? styles.quickAddedText : styles.quickAddText,
                                  { color: alreadyInLab ? palette.inkMuted : palette.ink },
                                ]}
                              >
                                {alreadyInLab ? 'Sudah di lab' : '+ Tambah'}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    )}
                  </View>
                ) : (
                  <View style={styles.sectionStack}>
                    <View
                      style={[
                        styles.card,
                        { backgroundColor: palette.surface, borderColor: palette.border },
                      ]}
                    >
                      <Text style={[styles.cardTitle, { color: palette.ink }]}>
                        2. Bulk Insert {roleLabel} ke Lab
                      </Text>
                      <View style={styles.rowGap}>
                        <View style={styles.flex1}>
                          <PrimaryButton
                            label={`Unduh Template CSV`}
                            tone="neutral"
                            onPress={() => void handleDownloadTemplate()}
                          />
                        </View>
                        <View style={styles.flex1}>
                          <PrimaryButton
                            label="Muat Contoh CSV"
                            tone="neutral"
                            onPress={() => setCsvText(getCsvDemoSample(csvType))}
                          />
                        </View>
                      </View>

                      <TextInput
                        multiline
                        value={csvText}
                        onChangeText={setCsvText}
                        placeholder={`email,${activeTab === 'asprak' ? 'kode' : 'nim'},nama`}
                        placeholderTextColor={palette.inkMuted}
                        autoCapitalize="none"
                        style={[
                          styles.csvInput,
                          {
                            backgroundColor: palette.surfaceSubtle,
                            borderColor: palette.borderStrong,
                            color: palette.ink,
                          },
                        ]}
                      />

                      <PrimaryButton
                        label="Muat ke Daftar Preview"
                        tone="accent"
                        onPress={handleParseBulk}
                      />
                    </View>

                    {reviewRows.length > 0 ? (
                      <BulkReviewList
                        type={csvType}
                        rows={reviewRows}
                        saving={saving}
                        submitLabelPrefix={`Simpan ${roleLabel}`}
                        onChangeRows={setReviewRows}
                        onSubmit={(accepted) => void handleSubmitBulk(accepted)}
                      />
                    ) : null}
                  </View>
                )}
              </View>
            ) : (
              <View style={styles.sectionStack}>
                <View
                  style={[
                    styles.infoBanner,
                    { backgroundColor: palette.infoBg, borderColor: palette.infoBorder },
                  ]}
                >
                  <Text style={[styles.infoBannerText, { color: palette.infoInk }]}>
                    Perpindahan hanya memindahkan praktikan atau Asprak/Aslab antar laboratorium; jadwal sesi tidak berubah.
                  </Text>
                </View>

                <View
                  style={[
                    styles.card,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.cardTitle, { color: palette.ink }]}>
                    1. Jenis Anggota yang Dipindah
                  </Text>
                  <View style={styles.subModeRow}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setMoveRole('praktikan');
                        setSelectedMemberUid('');
                      }}
                      style={[
                        styles.subModeBtn,
                        {
                          backgroundColor:
                            moveRole === 'praktikan' ? palette.primaryBg : palette.surfaceSubtle,
                          borderColor:
                            moveRole === 'praktikan' ? palette.primaryBg : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.subModeText,
                          {
                            color:
                              moveRole === 'praktikan' ? palette.primaryInk : palette.inkMuted,
                          },
                        ]}
                      >
                        Praktikan
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setMoveRole('staff');
                        setSelectedMemberUid('');
                      }}
                      style={[
                        styles.subModeBtn,
                        {
                          backgroundColor:
                            moveRole === 'staff' ? palette.primaryBg : palette.surfaceSubtle,
                          borderColor: moveRole === 'staff' ? palette.primaryBg : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.subModeText,
                          { color: moveRole === 'staff' ? palette.primaryInk : palette.inkMuted },
                        ]}
                      >
                        Asprak / Aslab
                      </Text>
                    </Pressable>
                  </View>

                  <Text style={[styles.subLabel, { color: palette.inkSoft }]}>
                    2. Laboratorium Asal
                  </Text>
                  {renderLabChips(activeFromLabId, (id) => {
                    setFromLabId(id);
                    setSelectedMemberUid('');
                    if (toLabId === id) setToLabId('');
                  })}

                  <Text style={[styles.subLabel, { color: palette.inkSoft }]}>
                    3. Pilih Anggota dari Lab Asal
                  </Text>
                  {labMembersForMove.length === 0 ? (
                    <Text style={[styles.helperNote, { color: palette.inkMuted }]}>
                      Belum ada anggota {moveRole === 'praktikan' ? 'Praktikan' : 'Asprak/Aslab'} di lab ini.
                    </Text>
                  ) : (
                    <View style={styles.quickList}>
                      {labMembersForMove.map((m) => {
                        const selected = selectedMemberUid === m.uid;
                        return (
                          <Pressable
                            key={m.id}
                            accessibilityRole="button"
                            onPress={() => setSelectedMemberUid(m.uid)}
                            style={[
                              styles.quickUserRow,
                              {
                                backgroundColor: selected
                                  ? palette.accentSoftBg
                                  : palette.surfaceSubtle,
                              },
                            ]}
                          >
                            <View style={styles.flex1}>
                              <Text style={[styles.quickUserName, { color: palette.ink }]}>
                                {m.nama}
                              </Text>
                              <Text style={[styles.quickUserSub, { color: palette.inkMuted }]}>
                                {m.role === 'asisten' ? 'ASPRAK' : m.role.toUpperCase()} · {m.nomorInduk} · {m.email}
                              </Text>
                            </View>
                            <Text style={[styles.quickAddText, { color: palette.ink }]}>
                              {selected ? 'Dipilih' : 'Pilih'}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  )}

                  <Text style={[styles.subLabel, { color: palette.inkSoft }]}>
                    4. Laboratorium Tujuan
                  </Text>
                  {renderLabChips(activeToLabId, setToLabId, activeFromLabId)}

                  <PrimaryButton
                    label="Pindahkan Anggota"
                    tone="accent"
                    loading={saving}
                    onPress={() => void handleMove()}
                  />
                </View>
              </View>
            )}

            {errorMsg ? <ErrorBanner message={errorMsg} /> : null}
            {noticeMsg ? (
              <View
                style={[
                  styles.infoBanner,
                  { backgroundColor: palette.successBg, borderColor: palette.successBorder },
                ]}
              >
                <Text style={[styles.infoBannerText, { color: palette.successInk }]}>
                  {noticeMsg}
                </Text>
              </View>
            ) : null}
            {summary ? (
              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.cardTitle, { color: palette.ink }]}>
                  Ringkasan Operasi: {summary.succeeded} berhasil · {summary.failed.length} gagal
                </Text>
                {summary.failed.map((f, i) => (
                  <Text key={`${f.label}-${i}`} style={[styles.helperNote, { color: palette.dangerInk }]}>
                    • {f.label}: {f.reason}
                  </Text>
                ))}
              </View>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      )}

      <ConfirmSheet
        visible={memberToRemove !== null}
        title="Keluarkan anggota dari lab?"
        message={`"${memberToRemove?.nama ?? ''}" akan dikeluarkan dari lab ini (jadwal sesi tetap utuh).`}
        confirmLabel="Ya, Keluarkan"
        loading={saving}
        onConfirm={() => void handleConfirmRemove()}
        onCancel={() => setMemberToRemove(null)}
      />
    </QuestShell>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  centerWrap: { flex: 1, justifyContent: 'center' },
  chipsRow: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  chipText: { fontFamily: FontFamilies.sansMedium, fontSize: 12 },
  content: { padding: 14, paddingBottom: 36, gap: 14 },
  sectionStack: { gap: 14 },
  card: { borderRadius: 24, borderWidth: 1, padding: 18, gap: 12 },
  cardTitle: { fontFamily: FontFamilies.serifSemiBold, fontSize: 17 },
  helperNote: { fontFamily: FontFamilies.sansRegular, fontSize: 12, lineHeight: 18 },
  subLabel: { fontFamily: FontFamilies.sansMedium, fontSize: 13, marginTop: 4 },
  memberChipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  memberBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  memberBadgeText: {
    fontFamily: FontFamilies.sansMedium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  memberRemoveText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 11 },
  subModeRow: { flexDirection: 'row', gap: 10 },
  subModeBtn: {
    flex: 1,
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: 'center',
  },
  subModeText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 12 },
  quickList: { gap: 8 },
  quickUserRow: {
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  quickUserDisabled: { opacity: 0.65 },
  quickUserName: { fontFamily: FontFamilies.sansSemiBold, fontSize: 14 },
  quickUserSub: {
    fontFamily: FontFamilies.sansRegular,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  quickAddText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 12 },
  quickAddedText: { fontFamily: FontFamilies.sansMedium, fontSize: 11 },
  rowGap: { flexDirection: 'row', gap: 10 },
  csvInput: {
    minHeight: 110,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    fontSize: 12,
    fontFamily: FontFamilies.mono,
    textAlignVertical: 'top',
  },
  infoBanner: { borderRadius: 16, borderWidth: 1, padding: 13 },
  infoBannerText: { fontFamily: FontFamilies.sansMedium, fontSize: 13, lineHeight: 19 },
});
