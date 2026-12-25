'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  deleteNoteAttachment,
  formatFileSize,
  openNoteAttachment,
  sanitizeExternalUrl,
  uploadNoteAttachment,
} from '../../lib/crmService';
import {
  formatPropertyShortLabel,
  formatTransactionShortLabel,
  getNoteDisplayDate,
  makeId,
  sortNotesNewestFirst,
  type CrmNote,
  type CrmNoteAttachment,
  type CrmProperty,
  type CrmTransaction,
} from '../../lib/crmTypes';
import { crmStyles } from './crmStyles';

interface NotesLogSectionProps {
  contactId: string;
  notes: CrmNote[];
  transactions?: CrmTransaction[];
  properties?: CrmProperty[];
  userEmail: string;
  userName: string;
  isOwner: boolean;
  title?: string;
  placeholder?: string;
  onJumpToTransaction?: (txId: string) => void;
  onJumpToProperty?: (propId: string) => void;
  onPersistNotes: (nextNotes: CrmNote[], message: string) => Promise<void>;
}

function todayLocalIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatReadableDate(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || 'No date';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function NotesLogSection({
  contactId,
  notes,
  transactions = [],
  properties = [],
  userEmail,
  userName,
  isOwner,
  title = 'Notes & Activity Log',
  placeholder = 'Add call notes, refinance ideas, HELOC discussion, family updates…',
  onJumpToTransaction,
  onJumpToProperty,
  onPersistNotes,
}: NotesLogSectionProps) {
  // New note composer state
  const [noteDate, setNoteDate] = useState<string>(() => todayLocalIso());
  const [noteText, setNoteText] = useState('');
  const [noteTxId, setNoteTxId] = useState('');
  const [notePropId, setNotePropId] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [externalLabel, setExternalLabel] = useState('');
  const [stagedFiles, setStagedFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [openingAttId, setOpeningAttId] = useState<string | null>(null);
  const [localError, setLocalError] = useState('');
  const newFileInputRef = useRef<HTMLInputElement | null>(null);

  // Edit existing note state
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editText, setEditText] = useState('');
  const [editTxId, setEditTxId] = useState('');
  const [editPropId, setEditPropId] = useState('');
  const [editExtUrl, setEditExtUrl] = useState('');
  const [editExtLabel, setEditExtLabel] = useState('');
  const [editKeepAttachments, setEditKeepAttachments] = useState<CrmNoteAttachment[]>([]);
  const [editRemovedAttachments, setEditRemovedAttachments] = useState<CrmNoteAttachment[]>([]);
  const [editNewFiles, setEditNewFiles] = useState<File[]>([]);
  const editFileInputRef = useRef<HTMLInputElement | null>(null);

  const sortedNotes = useMemo(() => sortNotesNewestFirst(notes || []), [notes]);
  const txMap = useMemo(() => {
    const m = new Map<string, CrmTransaction>();
    for (const tx of transactions) m.set(tx.id, tx);
    return m;
  }, [transactions]);
  const propMap = useMemo(() => {
    const m = new Map<string, CrmProperty>();
    for (const p of properties) m.set(p.id, p);
    return m;
  }, [properties]);

  const handleStageNewFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      setStagedFiles((prev) => [...prev, ...files]);
    }
    if (newFileInputRef.current) newFileInputRef.current.value = '';
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanText = noteText.trim();
    const cleanUrl = sanitizeExternalUrl(externalUrl);
    if (!cleanText && stagedFiles.length === 0 && !cleanUrl) {
      setLocalError('Enter note text, attach a file, or include a link.');
      return;
    }

    setBusy(true);
    setLocalError('');
    try {
      const noteId = makeId('note');
      const uploaded: CrmNoteAttachment[] = [];
      for (const file of stagedFiles) {
        const att = await uploadNoteAttachment(contactId, noteId, file, userEmail);
        uploaded.push(att);
      }

      const nowIso = new Date().toISOString();
      const linkedTx = noteTxId ? txMap.get(noteTxId) : undefined;
      const linkedProp = notePropId ? propMap.get(notePropId) : undefined;
      const newNote: CrmNote = {
        id: noteId,
        text: cleanText,
        noteDate: noteDate || todayLocalIso(),
        ...(linkedTx
          ? {
              transactionId: linkedTx.id,
              transactionLabel: formatTransactionShortLabel(linkedTx),
            }
          : {}),
        ...(linkedProp
          ? {
              propertyId: linkedProp.id,
              propertyLabel: formatPropertyShortLabel(linkedProp),
            }
          : {}),
        attachments: uploaded,
        ...(cleanUrl ? { externalUrl: cleanUrl } : {}),
        ...(cleanUrl && externalLabel.trim() ? { externalLabel: externalLabel.trim() } : {}),
        authorEmail: userEmail,
        authorName: userName || userEmail,
        createdAt: nowIso,
      };

      const nextNotes = sortNotesNewestFirst([newNote, ...(notes || [])]);
      await onPersistNotes(
        nextNotes,
        uploaded.length > 0
          ? `Note saved with ${uploaded.length} private attachment${uploaded.length === 1 ? '' : 's'}.`
          : 'Note saved.'
      );

      setNoteText('');
      setNoteDate(todayLocalIso());
      setNoteTxId('');
      setNotePropId('');
      setExternalUrl('');
      setExternalLabel('');
      setStagedFiles([]);
    } catch (err) {
      setLocalError(
        err instanceof Error
          ? err.message
          : 'Failed to save note or upload attachment. Verify Firebase Storage is enabled.'
      );
    } finally {
      setBusy(false);
    }
  };

  const startEditingNote = (n: CrmNote) => {
    setEditingNoteId(n.id);
    setEditDate(getNoteDisplayDate(n) || todayLocalIso());
    setEditText(n.text || '');
    setEditTxId(n.transactionId || '');
    setEditPropId(n.propertyId || '');
    setEditExtUrl(n.externalUrl || '');
    setEditExtLabel(n.externalLabel || '');
    setEditKeepAttachments(n.attachments || []);
    setEditRemovedAttachments([]);
    setEditNewFiles([]);
    setLocalError('');
  };

  const handleSaveEditNote = async (noteId: string) => {
    const cleanText = editText.trim();
    const cleanUrl = sanitizeExternalUrl(editExtUrl);
    if (!cleanText && editKeepAttachments.length === 0 && editNewFiles.length === 0 && !cleanUrl) {
      setLocalError('Note cannot be completely empty.');
      return;
    }

    setBusy(true);
    setLocalError('');
    try {
      const newlyUploaded: CrmNoteAttachment[] = [];
      for (const file of editNewFiles) {
        const att = await uploadNoteAttachment(contactId, noteId, file, userEmail);
        newlyUploaded.push(att);
      }

      const nowIso = new Date().toISOString();
      const linkedTx = editTxId ? txMap.get(editTxId) : undefined;
      const linkedProp = editPropId ? propMap.get(editPropId) : undefined;
      const nextNotes = sortNotesNewestFirst(
        (notes || []).map((n) => {
          if (n.id !== noteId) return n;
          const updated: CrmNote = {
            id: n.id,
            text: cleanText,
            noteDate: editDate || getNoteDisplayDate(n) || todayLocalIso(),
            attachments: [...editKeepAttachments, ...newlyUploaded],
            authorEmail: n.authorEmail,
            authorName: n.authorName,
            createdAt: n.createdAt,
            updatedAt: nowIso,
            updatedBy: userEmail,
          };
          if (linkedTx) {
            updated.transactionId = linkedTx.id;
            updated.transactionLabel = formatTransactionShortLabel(linkedTx);
          } else if (editTxId && n.transactionId === editTxId) {
            updated.transactionId = n.transactionId;
            if (n.transactionLabel) updated.transactionLabel = n.transactionLabel;
          }
          if (linkedProp) {
            updated.propertyId = linkedProp.id;
            updated.propertyLabel = formatPropertyShortLabel(linkedProp);
          } else if (editPropId && n.propertyId === editPropId) {
            updated.propertyId = n.propertyId;
            if (n.propertyLabel) updated.propertyLabel = n.propertyLabel;
          }
          if (cleanUrl) {
            updated.externalUrl = cleanUrl;
            if (editExtLabel.trim()) updated.externalLabel = editExtLabel.trim();
          }
          return updated;
        })
      );

      await onPersistNotes(nextNotes, 'Note updated.');

      // Clean up removed Storage attachments after Firestore save succeeds
      for (const rem of editRemovedAttachments) {
        deleteNoteAttachment(rem.storagePath).catch(() => {});
      }

      setEditingNoteId(null);
      setEditNewFiles([]);
      setEditRemovedAttachments([]);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Failed to update note.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteNote = async (n: CrmNote) => {
    const attCount = n.attachments?.length || 0;
    const msg =
      attCount > 0
        ? `Delete this note and its ${attCount} private attachment${attCount === 1 ? '' : 's'}?`
        : 'Delete this note?';
    if (!window.confirm(msg)) return;

    setBusy(true);
    setLocalError('');
    try {
      const nextNotes = (notes || []).filter((x) => x.id !== n.id);
      await onPersistNotes(nextNotes, 'Note deleted.');
      for (const att of n.attachments || []) {
        deleteNoteAttachment(att.storagePath).catch(() => {});
      }
      if (editingNoteId === n.id) setEditingNoteId(null);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Failed to delete note.');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenAttachment = async (att: CrmNoteAttachment) => {
    setOpeningAttId(att.id);
    setLocalError('');
    try {
      await openNoteAttachment(att);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : `Could not open "${att.name}".`
      );
    } finally {
      setOpeningAttId(null);
    }
  };

  return (
    <div style={crmStyles.card}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.85rem' }}>
        <h3 style={{ margin: 0, color: '#060A2D' }}>
          {title} ({sortedNotes.length})
        </h3>
        <span style={{ fontSize: '0.76rem', color: '#64748B' }}>
          Private attachments saved in Google-2FA-locked Firebase Storage (max 25 MB/file)
        </span>
      </div>

      {localError && (
        <div
          style={{
            marginBottom: '0.75rem',
            padding: '0.55rem 0.8rem',
            background: '#FEF2F2',
            border: '1px solid #FECACA',
            borderRadius: '8px',
            color: '#B91C1C',
            fontSize: '0.84rem',
            fontWeight: 600,
          }}
        >
          {localError}
        </div>
      )}

      {/* New Note Composer (with editable/back-datable Note Date, file upload, and optional link) */}
      <form
        onSubmit={handleAddNote}
        style={{
          background: '#F8FAFC',
          border: '1px solid #E2E8F0',
          borderRadius: '10px',
          padding: '0.85rem',
          marginBottom: '1rem',
        }}
      >
        <div style={{ display: 'grid', gridTemplateColumns: '165px 1fr', gap: '0.65rem', alignItems: 'start' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <div>
              <label style={crmStyles.label}>Note Date (back-datable)</label>
              <input
                type="date"
                style={crmStyles.input}
                value={noteDate}
                onChange={(e) => setNoteDate(e.target.value)}
              />
            </div>
            {properties.length > 0 && (
              <div>
                <label style={crmStyles.label}>Link to Property (optional)</label>
                <select
                  style={{ ...crmStyles.select, width: '100%', padding: '0.42rem 0.5rem', fontSize: '0.8rem' }}
                  value={notePropId}
                  onChange={(e) => setNotePropId(e.target.value)}
                >
                  <option value="">None</option>
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {formatPropertyShortLabel(p)}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {transactions.length > 0 && (
              <div>
                <label style={crmStyles.label}>Link to Loan (optional)</label>
                <select
                  style={{ ...crmStyles.select, width: '100%', padding: '0.42rem 0.5rem', fontSize: '0.8rem' }}
                  value={noteTxId}
                  onChange={(e) => setNoteTxId(e.target.value)}
                >
                  <option value="">General Note</option>
                  {transactions.map((tx) => (
                    <option key={tx.id} value={tx.id}>
                      {formatTransactionShortLabel(tx)}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <div>
            <label style={crmStyles.label}>Note</label>
            <textarea
              style={{ ...crmStyles.input, minHeight: '72px', fontFamily: 'inherit', resize: 'vertical' }}
              placeholder={placeholder}
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
            />
          </div>
        </div>

        {/* Attachments + Optional External Link Row */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '0.6rem',
            marginTop: '0.6rem',
            alignItems: 'end',
          }}
        >
          <div>
            <label style={crmStyles.label}>Attachments (PDF, images, docs, emails)</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
              <input
                ref={newFileInputRef}
                type="file"
                multiple
                style={{ display: 'none' }}
                onChange={handleStageNewFiles}
              />
              <button
                type="button"
                style={{ ...crmStyles.btnSecondary, padding: '0.4rem 0.7rem', fontSize: '0.8rem' }}
                onClick={() => newFileInputRef.current?.click()}
              >
                📎 Attach File(s)
              </button>
              {stagedFiles.length > 0 && (
                <span style={{ fontSize: '0.78rem', color: '#475569' }}>
                  {stagedFiles.length} file{stagedFiles.length === 1 ? '' : 's'} queued
                </span>
              )}
            </div>
          </div>

          <div>
            <label style={crmStyles.label}>Optional Link (Dropbox / Google Drive / URL)</label>
            <input
              style={{ ...crmStyles.input, padding: '0.42rem 0.6rem', fontSize: '0.84rem' }}
              placeholder="https://dropbox.com/... or https://drive.google.com/..."
              value={externalUrl}
              onChange={(e) => setExternalUrl(e.target.value)}
            />
          </div>

          <div>
            <label style={crmStyles.label}>Link Label (optional)</label>
            <input
              style={{ ...crmStyles.input, padding: '0.42rem 0.6rem', fontSize: '0.84rem' }}
              placeholder="e.g. 2025 Insurance Dec Page"
              value={externalLabel}
              onChange={(e) => setExternalLabel(e.target.value)}
            />
          </div>
        </div>

        {stagedFiles.length > 0 && (
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.55rem' }}>
            {stagedFiles.map((f, idx) => (
              <span
                key={`${f.name}-${idx}`}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  padding: '0.2rem 0.55rem',
                  borderRadius: '999px',
                  background: '#EEF2FF',
                  color: '#1E3A8A',
                  fontSize: '0.76rem',
                  fontWeight: 600,
                }}
              >
                📎 {f.name} ({formatFileSize(f.size)})
                <button
                  type="button"
                  style={{ background: 'none', border: 'none', color: '#B91C1C', cursor: 'pointer', padding: 0, fontWeight: 700 }}
                  onClick={() => setStagedFiles((prev) => prev.filter((_, i) => i !== idx))}
                >
                  ✕
                </button>
              </span>
            ))}
          </div>
        )}

        <div style={{ marginTop: '0.7rem', display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" style={crmStyles.btnPrimary} disabled={busy}>
            {busy ? 'Saving…' : '+ Add Note'}
          </button>
        </div>
      </form>

      {/* Notes Timeline */}
      {sortedNotes.length === 0 ? (
        <div style={{ color: '#64748B', fontSize: '0.88rem' }}>No notes logged yet.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          {sortedNotes.map((n) => {
            const displayDate = getNoteDisplayDate(n);
            const isEditing = editingNoteId === n.id;

            if (isEditing) {
              return (
                <div
                  key={n.id}
                  style={{
                    border: '2px solid #F59E0B',
                    borderRadius: '10px',
                    padding: '0.85rem',
                    background: '#FFFBEB',
                  }}
                >
                  <div style={{ display: 'grid', gridTemplateColumns: '165px 1fr', gap: '0.6rem', alignItems: 'start' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      <div>
                        <label style={crmStyles.label}>Note Date</label>
                        <input
                          type="date"
                          style={crmStyles.input}
                          value={editDate}
                          onChange={(e) => setEditDate(e.target.value)}
                        />
                      </div>
                      {properties.length > 0 && (
                        <div>
                          <label style={crmStyles.label}>Linked Property</label>
                          <select
                            style={{ ...crmStyles.select, width: '100%', padding: '0.4rem 0.45rem', fontSize: '0.78rem' }}
                            value={editPropId}
                            onChange={(e) => setEditPropId(e.target.value)}
                          >
                            <option value="">None</option>
                            {properties.map((p) => (
                              <option key={p.id} value={p.id}>
                                {formatPropertyShortLabel(p)}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      {transactions.length > 0 && (
                        <div>
                          <label style={crmStyles.label}>Linked Loan</label>
                          <select
                            style={{ ...crmStyles.select, width: '100%', padding: '0.4rem 0.45rem', fontSize: '0.78rem' }}
                            value={editTxId}
                            onChange={(e) => setEditTxId(e.target.value)}
                          >
                            <option value="">General Note</option>
                            {transactions.map((tx) => (
                              <option key={tx.id} value={tx.id}>
                                {formatTransactionShortLabel(tx)}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                    <div>
                      <label style={crmStyles.label}>Note Text</label>
                      <textarea
                        style={{ ...crmStyles.input, minHeight: '72px', fontFamily: 'inherit', resize: 'vertical' }}
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.55rem', marginTop: '0.6rem' }}>
                    <div>
                      <label style={crmStyles.label}>External Link (optional)</label>
                      <input
                        style={{ ...crmStyles.input, padding: '0.4rem 0.6rem', fontSize: '0.84rem' }}
                        value={editExtUrl}
                        onChange={(e) => setEditExtUrl(e.target.value)}
                      />
                    </div>
                    <div>
                      <label style={crmStyles.label}>Link Label (optional)</label>
                      <input
                        style={{ ...crmStyles.input, padding: '0.4rem 0.6rem', fontSize: '0.84rem' }}
                        value={editExtLabel}
                        onChange={(e) => setEditExtLabel(e.target.value)}
                      />
                    </div>
                  </div>

                  {/* Existing + New Attachments in Edit Mode */}
                  <div style={{ marginTop: '0.6rem' }}>
                    <label style={crmStyles.label}>Attachments</label>
                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                      {editKeepAttachments.map((att) => (
                        <span
                          key={att.id}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            padding: '0.2rem 0.55rem',
                            borderRadius: '999px',
                            background: '#FFFFFF',
                            border: '1px solid #CBD5E1',
                            fontSize: '0.76rem',
                            fontWeight: 600,
                          }}
                        >
                          📎 {att.name} ({formatFileSize(att.size)})
                          <button
                            type="button"
                            style={{ background: 'none', border: 'none', color: '#B91C1C', cursor: 'pointer', padding: 0, fontWeight: 700 }}
                            onClick={() => {
                              setEditKeepAttachments((prev) => prev.filter((x) => x.id !== att.id));
                              setEditRemovedAttachments((prev) => [...prev, att]);
                            }}
                          >
                            ✕
                          </button>
                        </span>
                      ))}
                      {editNewFiles.map((f, idx) => (
                        <span
                          key={`new-${f.name}-${idx}`}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            padding: '0.2rem 0.55rem',
                            borderRadius: '999px',
                            background: '#DCFCE7',
                            color: '#166534',
                            fontSize: '0.76rem',
                            fontWeight: 600,
                          }}
                        >
                          + {f.name} ({formatFileSize(f.size)})
                          <button
                            type="button"
                            style={{ background: 'none', border: 'none', color: '#B91C1C', cursor: 'pointer', padding: 0, fontWeight: 700 }}
                            onClick={() => setEditNewFiles((prev) => prev.filter((_, i) => i !== idx))}
                          >
                            ✕
                          </button>
                        </span>
                      ))}
                      <input
                        ref={editFileInputRef}
                        type="file"
                        multiple
                        style={{ display: 'none' }}
                        onChange={(e) => {
                          const files = Array.from(e.target.files || []);
                          if (files.length) setEditNewFiles((prev) => [...prev, ...files]);
                          if (editFileInputRef.current) editFileInputRef.current.value = '';
                        }}
                      />
                      <button
                        type="button"
                        style={{ ...crmStyles.btnSecondary, padding: '0.25rem 0.55rem', fontSize: '0.76rem' }}
                        onClick={() => editFileInputRef.current?.click()}
                      >
                        📎 Add File(s)
                      </button>
                    </div>
                  </div>

                  <div style={{ marginTop: '0.75rem', display: 'flex', gap: '0.45rem', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      style={crmStyles.btnPrimary}
                      disabled={busy}
                      onClick={() => handleSaveEditNote(n.id)}
                    >
                      {busy ? 'Saving…' : 'Save Note'}
                    </button>
                    <button
                      type="button"
                      style={crmStyles.btnSecondary}
                      disabled={busy}
                      onClick={() => setEditingNoteId(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={n.id}
                style={{
                  border: '1px solid #E2E8F0',
                  borderRadius: '8px',
                  padding: '0.75rem 0.9rem',
                  background: '#FFFFFF',
                }}
              >
                <div
                  style={{
                    fontSize: '0.78rem',
                    color: '#64748B',
                    marginBottom: '0.35rem',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.4rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                    <span
                      title={n.createdAt ? `Logged: ${new Date(n.createdAt).toLocaleString()}` : undefined}
                      style={{
                        ...crmStyles.badge,
                        background: '#EEF2FF',
                        color: '#1E3A8A',
                        fontWeight: 700,
                      }}
                    >
                      {formatReadableDate(displayDate)}
                    </span>
                    <strong style={{ color: '#334155' }}>{n.authorName || n.authorEmail}</strong>
                    {(() => {
                      const liveProp = n.propertyId ? propMap.get(n.propertyId) : undefined;
                      const label = liveProp
                        ? formatPropertyShortLabel(liveProp)
                        : n.propertyLabel;
                      if (!label) return null;
                      return n.propertyId && onJumpToProperty ? (
                        <button
                          type="button"
                          onClick={() => onJumpToProperty(n.propertyId!)}
                          title="Jump to this property"
                          style={{
                            ...crmStyles.badge,
                            background: '#CCFBF1',
                            color: '#0F766E',
                            border: '1px solid #5EEAD4',
                            cursor: 'pointer',
                            fontWeight: 600,
                          }}
                        >
                          🏠 {label} →
                        </button>
                      ) : (
                        <span
                          style={{
                            ...crmStyles.badge,
                            background: '#CCFBF1',
                            color: '#0F766E',
                            fontWeight: 600,
                          }}
                        >
                          🏠 {label}
                        </span>
                      );
                    })()}
                    {(() => {
                      const liveTx = n.transactionId ? txMap.get(n.transactionId) : undefined;
                      const label = liveTx
                        ? formatTransactionShortLabel(liveTx)
                        : n.transactionLabel;
                      if (!label) return null;
                      return n.transactionId && onJumpToTransaction ? (
                        <button
                          type="button"
                          onClick={() => onJumpToTransaction(n.transactionId!)}
                          title="Jump to this loan transaction"
                          style={{
                            ...crmStyles.badge,
                            background: '#E0F2FE',
                            color: '#0369A1',
                            border: '1px solid #7DD3FC',
                            cursor: 'pointer',
                            fontWeight: 600,
                          }}
                        >
                          🏦 {label} →
                        </button>
                      ) : (
                        <span
                          style={{
                            ...crmStyles.badge,
                            background: '#E0F2FE',
                            color: '#0369A1',
                            fontWeight: 600,
                          }}
                        >
                          🏦 {label}
                        </span>
                      );
                    })()}
                    {n.updatedAt && (
                      <span style={{ fontSize: '0.72rem', color: '#94A3B8' }}>
                        (edited {new Date(n.updatedAt).toLocaleDateString()})
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                    {isOwner && (
                      <button
                        type="button"
                        style={{ ...crmStyles.btnSecondary, padding: '0.16rem 0.5rem', fontSize: '0.74rem' }}
                        disabled={busy}
                        onClick={() => startEditingNote(n)}
                      >
                        Edit
                      </button>
                    )}
                    <button
                      type="button"
                      style={{ background: 'none', border: 'none', color: '#94A3B8', cursor: 'pointer', fontSize: '0.76rem' }}
                      disabled={busy}
                      onClick={() => handleDeleteNote(n)}
                    >
                      Delete
                    </button>
                  </div>
                </div>

                {n.text && (
                  <div style={{ fontSize: '0.9rem', whiteSpace: 'pre-wrap', color: '#0F172A', lineHeight: 1.45 }}>
                    {n.text}
                  </div>
                )}

                {((n.attachments && n.attachments.length > 0) || n.externalUrl) && (
                  <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginTop: '0.55rem' }}>
                    {(n.attachments || []).map((att) => (
                      <button
                        key={att.id}
                        type="button"
                        disabled={openingAttId === att.id}
                        onClick={() => handleOpenAttachment(att)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          padding: '0.26rem 0.6rem',
                          borderRadius: '7px',
                          border: '1px solid #CBD5E1',
                          background: '#F8FAFC',
                          color: '#0369A1',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                        title="Opens securely via authenticated Firebase Storage"
                      >
                        📎 {openingAttId === att.id ? `Opening ${att.name}…` : att.name}
                        <span style={{ color: '#64748B', fontWeight: 400 }}>
                          ({formatFileSize(att.size)})
                        </span>
                      </button>
                    ))}
                    {n.externalUrl && (
                      <a
                        href={sanitizeExternalUrl(n.externalUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                          padding: '0.26rem 0.6rem',
                          borderRadius: '7px',
                          border: '1px solid #BAE6FD',
                          background: '#F0F9FF',
                          color: '#0369A1',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          textDecoration: 'none',
                        }}
                      >
                        🔗 {n.externalLabel || n.externalUrl} ↗
                      </a>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
