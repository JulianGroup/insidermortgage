import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from './firebase';
import {
  INDEX_SHARD_COUNT,
  INVERSE_CONNECTION_TYPE,
  buildDisplayName,
  buildIndexEntry,
  createEmptyContact,
  getShardId,
  makeId,
  type ConnectionRelationshipType,
  type ContactStatus,
  type CrmContact,
  type CrmIndexEntry,
  type CrmMetaDoc,
  type CrmNoteAttachment,
  type WebsiteLead,
} from './crmTypes';

const CONTACTS_COL = 'crmContacts';
const INDEX_COL = 'crmIndex';
const META_COL = 'crmMeta';
const AUDIT_COL = 'crmAuditLogs';
const LEADS_COL = 'leads';

/**
 * Load all 10 index shards in parallel (10 Firestore reads total for 3,000+ households).
 */
export async function loadDirectoryIndex(): Promise<CrmIndexEntry[]> {
  const shardPromises = Array.from({ length: INDEX_SHARD_COUNT }, (_, i) =>
    getDoc(doc(db, INDEX_COL, `shard_${i}`))
  );
  const snaps = await Promise.all(shardPromises);
  const entries: CrmIndexEntry[] = [];
  for (const snap of snaps) {
    if (!snap.exists()) continue;
    const data = snap.data();
    const map = (data?.entries || {}) as Record<string, CrmIndexEntry>;
    for (const entry of Object.values(map)) {
      if (entry && entry.id) entries.push(entry);
    }
  }
  entries.sort((a, b) => (a.displayName || '').localeCompare(b.displayName || ''));
  return entries;
}

export async function loadContact(id: string): Promise<CrmContact | null> {
  const snap = await getDoc(doc(db, CONTACTS_COL, id));
  if (!snap.exists()) return null;
  return { ...(snap.data() as CrmContact), id: snap.id };
}

/**
 * Subscribe in real time to all 10 directory index shards (`crmIndex/shard_0..9`).
 * Emits a merged, sorted directory whenever any shard updates (e.g. when David or
 * another team member saves a contact, adds a WIP tag, or edits a rate).
 */
export function subscribeDirectoryIndex(
  onUpdate: (entries: CrmIndexEntry[]) => void,
  onError?: (err: Error) => void
): () => void {
  const shardMaps: Array<Record<string, CrmIndexEntry> | null> = Array.from(
    { length: INDEX_SHARD_COUNT },
    () => null
  );
  let loadedCount = 0;

  const emitMerged = () => {
    const merged: CrmIndexEntry[] = [];
    for (const m of shardMaps) {
      if (!m) continue;
      for (const entry of Object.values(m)) {
        if (entry && entry.id) merged.push(entry);
      }
    }
    merged.sort((a, b) => (a.displayName || '').localeCompare(b.displayName || ''));
    onUpdate(merged);
  };

  const unsubs = Array.from({ length: INDEX_SHARD_COUNT }, (_, i) =>
    onSnapshot(
      doc(db, INDEX_COL, `shard_${i}`),
      (snap) => {
        const wasNull = shardMaps[i] === null;
        shardMaps[i] = snap.exists()
          ? ((snap.data()?.entries || {}) as Record<string, CrmIndexEntry>)
          : {};
        if (wasNull) loadedCount++;
        if (loadedCount >= INDEX_SHARD_COUNT) {
          emitMerged();
        }
      },
      (err) => {
        onError?.(err instanceof Error ? err : new Error(String(err)));
      }
    )
  );

  return () => {
    for (const u of unsubs) u();
  };
}

/**
 * Subscribe in real time to a single contact record (`crmContacts/{id}`).
 */
export function subscribeContact(
  id: string,
  onUpdate: (contact: CrmContact | null) => void,
  onError?: (err: Error) => void
): () => void {
  return onSnapshot(
    doc(db, CONTACTS_COL, id),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate({ ...(snap.data() as CrmContact), id: snap.id });
    },
    (err) => {
      onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  );
}

/**
 * Load every full contact record in `crmContacts` on demand (e.g. for accurate
 * per-person email export across all categories including archived & extended family).
 */
export async function loadAllContacts(): Promise<CrmContact[]> {
  const snap = await getDocs(collection(db, CONTACTS_COL));
  return snap.docs.map((d) => ({ ...(d.data() as CrmContact), id: d.id }));
}

/**
 * Recursively strips `undefined` object keys before writing to Firestore
 * (Firestore rejects any field whose value is `undefined`).
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

/**
 * Save a full contact record AND update its lightweight search index shard atomically.
 */
export async function saveContact(contact: CrmContact, userEmail: string): Promise<CrmIndexEntry> {
  const now = new Date().toISOString();
  const displayName =
    contact.displayName?.trim() ||
    buildDisplayName(contact.members, contact.vendorProfile?.company);

  const normalized: CrmContact = stripUndefinedDeep({
    ...contact,
    displayName,
    updatedAt: now,
    updatedBy: userEmail,
    createdAt: contact.createdAt || now,
  });

  const indexEntry = stripUndefinedDeep(buildIndexEntry(normalized));
  const shardId = getShardId(normalized.id);

  const batch = writeBatch(db);
  batch.set(doc(db, CONTACTS_COL, normalized.id), normalized);
  batch.set(
    doc(db, INDEX_COL, shardId),
    { entries: { [normalized.id]: indexEntry }, updatedAt: now },
    { merge: true }
  );
  await batch.commit();
  return indexEntry;
}

export async function deleteContact(id: string): Promise<void> {
  const existing = await loadContact(id);
  const shardId = getShardId(id);

  const batch = writeBatch(db);
  batch.delete(doc(db, CONTACTS_COL, id));
  batch.set(
    doc(db, INDEX_COL, shardId),
    { entries: { [id]: deleteField() }, updatedAt: new Date().toISOString() },
    { merge: true }
  );
  await batch.commit();

  // Clean up reciprocal connections on linked contacts (best-effort)
  if (existing?.connections?.length) {
    for (const conn of existing.connections) {
      try {
        const target = await loadContact(conn.targetContactId);
        if (!target) continue;
        const filtered = (target.connections || []).filter((c) => c.targetContactId !== id);
        if (filtered.length !== (target.connections || []).length) {
          await saveContact({ ...target, connections: filtered }, 'system-cleanup');
        }
      } catch {
        // ignore missing target
      }
    }
  }
}

/**
 * Bulk-import contacts from Point into Firestore in safe batches (400 docs/batch)
 * and write all 10 index shards.
 */
export async function bulkImportContacts(
  contacts: CrmContact[],
  metaStats: { totalRows: number; totalHouseholds: number },
  userEmail: string,
  onProgress?: (msg: string, pct: number) => void
): Promise<void> {
  const progress = onProgress || (() => {});
  const now = new Date().toISOString();

  // Group index entries into 10 shards
  const shards: Record<string, Record<string, CrmIndexEntry>> = {};
  for (let i = 0; i < INDEX_SHARD_COUNT; i++) {
    shards[`shard_${i}`] = {};
  }

  const BATCH_SIZE = 350;
  const totalBatches = Math.ceil(contacts.length / BATCH_SIZE);

  for (let b = 0; b < totalBatches; b++) {
    const slice = contacts.slice(b * BATCH_SIZE, (b + 1) * BATCH_SIZE);
    const batch = writeBatch(db);
    for (const c of slice) {
      const normalized = { ...c, updatedAt: now, updatedBy: userEmail };
      batch.set(doc(db, CONTACTS_COL, normalized.id), normalized, { merge: false });
      const entry = buildIndexEntry(normalized);
      shards[getShardId(normalized.id)][normalized.id] = entry;
    }
    await batch.commit();
    const pct = Math.round(((b + 1) / (totalBatches + 2)) * 100);
    progress(
      `Uploaded ${Math.min((b + 1) * BATCH_SIZE, contacts.length).toLocaleString()} / ${contacts.length.toLocaleString()} households…`,
      pct
    );
  }

  // Write index shards (merge: true so manually created contacts aren't wiped)
  progress('Updating fast search index shards…', 92);
  for (let i = 0; i < INDEX_SHARD_COUNT; i++) {
    const shardId = `shard_${i}`;
    if (Object.keys(shards[shardId]).length > 0) {
      await setDoc(
        doc(db, INDEX_COL, shardId),
        { entries: shards[shardId], updatedAt: now },
        { merge: true }
      );
    }
  }

  await setDoc(
    doc(db, META_COL, 'summary'),
    {
      lastPointImportAt: now,
      lastPointImportRows: metaStats.totalRows,
      lastPointImportHouseholds: metaStats.totalHouseholds,
      totalShards: INDEX_SHARD_COUNT,
      updatedBy: userEmail,
    },
    { merge: true }
  );

  await logAuditEvent(
    'point_bulk_import',
    'bulk',
    `${metaStats.totalRows} rows -> ${metaStats.totalHouseholds} households`,
    userEmail
  );

  progress('Import complete!', 100);
}

/**
 * Mass-archive or unarchive a list of contact IDs (used for bulk LO cleanup).
 */
export async function bulkSetContactStatus(
  contactIds: string[],
  status: ContactStatus,
  userEmail: string,
  onProgress?: (pct: number) => void
): Promise<void> {
  if (contactIds.length === 0) return;
  const now = new Date().toISOString();
  const BATCH_SIZE = 300;
  const shardUpdates: Record<string, Record<string, unknown>> = {};

  for (let i = 0; i < contactIds.length; i += BATCH_SIZE) {
    const slice = contactIds.slice(i, i + BATCH_SIZE);
    const batch = writeBatch(db);
    for (const id of slice) {
      batch.update(doc(db, CONTACTS_COL, id), {
        status,
        updatedAt: now,
        updatedBy: userEmail,
      });
      const shardId = getShardId(id);
      if (!shardUpdates[shardId]) shardUpdates[shardId] = {};
      shardUpdates[shardId][`entries.${id}.status`] = status;
      shardUpdates[shardId][`entries.${id}.updatedAt`] = now;
    }
    await batch.commit();
    onProgress?.(Math.round(((i + slice.length) / (contactIds.length + 50)) * 100));
  }

  // Apply dot-notation updates per shard
  for (const [shardId, fields] of Object.entries(shardUpdates)) {
    await updateDoc(doc(db, INDEX_COL, shardId), { ...fields, updatedAt: now });
  }

  await logAuditEvent(
    status === 'archived' ? 'bulk_archive' : 'bulk_unarchive',
    'bulk',
    `${contactIds.length} households -> ${status}`,
    userEmail
  );
  onProgress?.(100);
}

/**
 * Add a reciprocal connection between two contacts atomically.
 */
export async function addReciprocalConnection(
  sourceId: string,
  targetId: string,
  relationshipType: ConnectionRelationshipType,
  note: string,
  userEmail: string
): Promise<{ source: CrmContact; target: CrmContact }> {
  if (sourceId === targetId) {
    throw new Error('Cannot connect a contact to itself.');
  }
  const [source, target] = await Promise.all([loadContact(sourceId), loadContact(targetId)]);
  if (!source || !target) {
    throw new Error('One of the contacts could not be found.');
  }
  const now = new Date().toISOString();
  const connId = makeId('conn');
  const inverseType = INVERSE_CONNECTION_TYPE[relationshipType] || 'other';

  const updatedSource: CrmContact = {
    ...source,
    connections: [
      ...(source.connections || []),
      {
        id: connId,
        targetContactId: target.id,
        targetDisplayName: target.displayName,
        relationshipType,
        note: note.trim(),
        createdAt: now,
      },
    ],
    updatedAt: now,
    updatedBy: userEmail,
  };

  const updatedTarget: CrmContact = {
    ...target,
    connections: [
      ...(target.connections || []),
      {
        id: connId,
        targetContactId: source.id,
        targetDisplayName: source.displayName,
        relationshipType: inverseType,
        note: note.trim(),
        createdAt: now,
      },
    ],
    updatedAt: now,
    updatedBy: userEmail,
  };

  const batch = writeBatch(db);
  batch.set(doc(db, CONTACTS_COL, updatedSource.id), updatedSource);
  batch.set(doc(db, CONTACTS_COL, updatedTarget.id), updatedTarget);
  batch.set(
    doc(db, INDEX_COL, getShardId(updatedSource.id)),
    { entries: { [updatedSource.id]: buildIndexEntry(updatedSource) }, updatedAt: now },
    { merge: true }
  );
  batch.set(
    doc(db, INDEX_COL, getShardId(updatedTarget.id)),
    { entries: { [updatedTarget.id]: buildIndexEntry(updatedTarget) }, updatedAt: now },
    { merge: true }
  );
  await batch.commit();

  return { source: updatedSource, target: updatedTarget };
}

export async function removeReciprocalConnection(
  sourceId: string,
  connectionId: string,
  targetId: string,
  userEmail: string
): Promise<CrmContact> {
  const [source, target] = await Promise.all([loadContact(sourceId), loadContact(targetId)]);
  if (!source) throw new Error('Contact not found.');

  const now = new Date().toISOString();
  const updatedSource: CrmContact = {
    ...source,
    connections: (source.connections || []).filter((c) => c.id !== connectionId),
    updatedAt: now,
    updatedBy: userEmail,
  };

  const batch = writeBatch(db);
  batch.set(doc(db, CONTACTS_COL, updatedSource.id), updatedSource);
  batch.set(
    doc(db, INDEX_COL, getShardId(updatedSource.id)),
    { entries: { [updatedSource.id]: buildIndexEntry(updatedSource) }, updatedAt: now },
    { merge: true }
  );

  if (target) {
    const updatedTarget: CrmContact = {
      ...target,
      connections: (target.connections || []).filter(
        (c) => c.id !== connectionId && !(c.targetContactId === sourceId && c.id === connectionId)
      ),
      updatedAt: now,
      updatedBy: userEmail,
    };
    batch.set(doc(db, CONTACTS_COL, updatedTarget.id), updatedTarget);
    batch.set(
      doc(db, INDEX_COL, getShardId(updatedTarget.id)),
      { entries: { [updatedTarget.id]: buildIndexEntry(updatedTarget) }, updatedAt: now },
      { merge: true }
    );
  }
  await batch.commit();
  return updatedSource;
}

/**
 * Merge a secondary household into a primary household, deduplicating members,
 * properties, transactions, tags, and connections, then removing the secondary record.
 */
export async function mergeHouseholds(
  primaryId: string,
  secondaryId: string,
  userEmail: string
): Promise<CrmContact> {
  if (primaryId === secondaryId) throw new Error('Cannot merge a household with itself.');
  const [primary, secondary] = await Promise.all([
    loadContact(primaryId),
    loadContact(secondaryId),
  ]);
  if (!primary || !secondary) throw new Error('Both households must exist to merge.');

  // Merge members (dedup by ssnVault.hmac or normalized full name)
  const mergedMembers = [...(primary.members || [])];
  for (const sm of secondary.members || []) {
    const match = mergedMembers.find(
      (pm) =>
        (sm.ssnVault?.hmac && pm.ssnVault?.hmac && sm.ssnVault.hmac === pm.ssnVault.hmac) ||
        (sm.firstName.toLowerCase() === pm.firstName.toLowerCase() &&
          sm.lastName.toLowerCase() === pm.lastName.toLowerCase() &&
          (!sm.dob || !pm.dob || sm.dob === pm.dob))
    );
    if (match) {
      match.emails = [...new Set([...(match.emails || []), ...(sm.emails || [])])];
      match.phones = [...new Set([...(match.phones || []), ...(sm.phones || [])])];
      match.hobbies = [...new Set([...(match.hobbies || []), ...(sm.hobbies || [])])];
      match.formerNames = [...new Set([...(match.formerNames || []), ...(sm.formerNames || [])])];
      if (!match.dob && sm.dob) match.dob = sm.dob;
      if (!match.ssnVault && sm.ssnVault) match.ssnVault = sm.ssnVault;
      match.employmentHistory = [
        ...(match.employmentHistory || []),
        ...(sm.employmentHistory || []),
      ];
    } else {
      mergedMembers.push({ ...sm, role: mergedMembers.length === 1 ? 'co_borrower' : 'other' });
    }
  }

  // Merge properties (dedup by normalizedKey)
  const mergedProps = [...(primary.properties || [])];
  const propIdRemap = new Map<string, string>();
  for (const sp of secondary.properties || []) {
    const match = sp.normalizedKey
      ? mergedProps.find((pp) => pp.normalizedKey && pp.normalizedKey === sp.normalizedKey)
      : undefined;
    if (match) {
      propIdRemap.set(sp.id, match.id);
      if (!match.lastAppraisedValue && sp.lastAppraisedValue) {
        match.lastAppraisedValue = sp.lastAppraisedValue;
      }
      if (sp.solar?.status && sp.solar.status !== 'none' && match.solar?.status === 'none') {
        match.solar = sp.solar;
      }
      if (sp.insurance?.carrier && !match.insurance?.carrier) {
        match.insurance = sp.insurance;
      }
      if (sp.hoa?.hasHoa && !match.hoa?.hasHoa) {
        match.hoa = sp.hoa;
      }
    } else {
      mergedProps.push(sp);
    }
  }

  // Merge transactions
  const mergedTx = [...(primary.transactions || [])];
  for (const st of secondary.transactions || []) {
    const remapped = { ...st, propertyId: propIdRemap.get(st.propertyId) || st.propertyId };
    const dup = mergedTx.some(
      (pt) =>
        pt.sourceFilename &&
        remapped.sourceFilename &&
        pt.sourceFilename === remapped.sourceFilename &&
        pt.fundDate === remapped.fundDate &&
        pt.loanAmount === remapped.loanAmount
    );
    if (!dup) mergedTx.push(remapped);
  }
  mergedTx.sort((a, b) =>
    (b.fundDate || b.applicationDate || '').localeCompare(a.fundDate || a.applicationDate || '')
  );

  // Merge connections (drop self-links)
  const mergedConns = [...(primary.connections || [])];
  for (const sc of secondary.connections || []) {
    if (sc.targetContactId === primary.id) continue;
    if (!mergedConns.some((pc) => pc.targetContactId === sc.targetContactId && pc.relationshipType === sc.relationshipType)) {
      mergedConns.push(sc);
    }
  }

  const now = new Date().toISOString();
  const merged: CrmContact = {
    ...primary,
    displayName: buildDisplayName(mergedMembers, primary.vendorProfile?.company || secondary.vendorProfile?.company),
    roles: [...new Set([...(primary.roles || []), ...(secondary.roles || [])])],
    agents: [...new Set([...(primary.agents || []), ...(secondary.agents || [])])],
    members: mergedMembers,
    properties: mergedProps,
    transactions: mergedTx,
    connections: mergedConns,
    notes: [
      {
        id: makeId('note'),
        text: `Merged household "${secondary.displayName}" into this record.`,
        authorEmail: userEmail,
        authorName: userEmail,
        createdAt: now,
      },
      ...(primary.notes || []),
      ...(secondary.notes || []),
    ],
    tags: [...new Set([...(primary.tags || []), ...(secondary.tags || [])])],
    trust: primary.trust?.hasTrust ? primary.trust : secondary.trust,
    reviewFlags: (primary.reviewFlags || []).filter((f) => f !== 'No SSN in Point'),
    updatedAt: now,
    updatedBy: userEmail,
  };

  await saveContact(merged, userEmail);
  await deleteContact(secondary.id);
  await logAuditEvent('merge_households', merged.id, `${secondary.displayName} -> ${merged.displayName}`, userEmail);
  return merged;
}

/**
 * Split a member (and optionally selected properties + their transactions) out of
 * an existing household into a brand-new standalone household.
 */
export async function splitMemberToNewHousehold(
  sourceId: string,
  memberId: string,
  movePropertyIds: string[],
  userEmail: string
): Promise<{ updatedSource: CrmContact; newHousehold: CrmContact }> {
  const source = await loadContact(sourceId);
  if (!source) throw new Error('Source household not found.');
  if ((source.members || []).length < 2) {
    throw new Error('A household needs at least 2 members before splitting.');
  }

  const member = source.members.find((m) => m.id === memberId);
  if (!member) throw new Error('Member not found.');

  const remainingMembers = source.members.filter((m) => m.id !== memberId);
  const propSet = new Set(movePropertyIds);
  const movedProps = (source.properties || []).filter((p) => propSet.has(p.id));
  const remainingProps = (source.properties || []).filter((p) => !propSet.has(p.id));
  const movedTx = (source.transactions || []).filter((t) => t.propertyId && propSet.has(t.propertyId));
  const remainingTx = (source.transactions || []).filter(
    (t) => !(t.propertyId && propSet.has(t.propertyId))
  );

  const now = new Date().toISOString();
  const newHousehold: CrmContact = {
    ...createEmptyContact(source.primaryAgent, userEmail),
    displayName: buildDisplayName([{ ...member, role: 'primary' }]),
    roles: [...(source.roles || ['client'])],
    mailingAddress: { ...source.mailingAddress },
    members: [{ ...member, role: 'primary' }],
    properties: movedProps,
    transactions: movedTx,
    notes: [
      {
        id: makeId('note'),
        text: `Split from household "${source.displayName}".`,
        authorEmail: userEmail,
        authorName: userEmail,
        createdAt: now,
      },
    ],
  };

  const updatedSource: CrmContact = {
    ...source,
    displayName: buildDisplayName(remainingMembers, source.vendorProfile?.company),
    members: remainingMembers.map((m, idx) => ({
      ...m,
      role: idx === 0 ? 'primary' : idx === 1 ? 'co_borrower' : 'other',
    })),
    properties: remainingProps,
    transactions: remainingTx,
    reviewFlags: (source.reviewFlags || []).filter((f) => f !== '3+ SSNs in cluster'),
    notes: [
      {
        id: makeId('note'),
        text: `Split "${member.firstName} ${member.lastName}" into a separate household.`,
        authorEmail: userEmail,
        authorName: userEmail,
        createdAt: now,
      },
      ...(source.notes || []),
    ],
  };

  await saveContact(updatedSource, userEmail);
  await saveContact(newHousehold, userEmail);
  await logAuditEvent(
    'split_household',
    source.id,
    `Split ${member.firstName} ${member.lastName} -> ${newHousehold.id}`,
    userEmail
  );

  return { updatedSource, newHousehold };
}

/**
 * Website Leads (`leads` collection) management.
 */
export async function loadWebsiteLeads(): Promise<WebsiteLead[]> {
  let snap;
  try {
    snap = await getDocs(query(collection(db, LEADS_COL), orderBy('submittedAtIso', 'desc')));
  } catch {
    snap = await getDocs(collection(db, LEADS_COL));
  }
  const leads = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WebsiteLead, 'id'>) }));
  leads.sort((a, b) => String(b.submittedAtIso || '').localeCompare(String(a.submittedAtIso || '')));
  return leads;
}

export async function updateWebsiteLead(
  leadId: string,
  patch: Partial<WebsiteLead>
): Promise<void> {
  await updateDoc(doc(db, LEADS_COL, leadId), patch);
}

export async function convertLeadToContact(
  lead: WebsiteLead,
  agent: string,
  userEmail: string
): Promise<CrmContact> {
  const parts = String(lead.name || '').trim().split(/\s+/);
  const firstName = parts[0] || '';
  const lastName = parts.slice(1).join(' ');
  const now = new Date().toISOString();

  const contact = createEmptyContact(agent, userEmail);
  contact.displayName = lead.name || lead.email || 'Website Lead';
  contact.status = 'prospect';
  contact.tags = ['Website Lead'];
  contact.members[0].firstName = firstName;
  contact.members[0].lastName = lastName;
  if (lead.email) contact.members[0].emails = [lead.email.trim().toLowerCase()];
  if (lead.phone) contact.members[0].phones = [lead.phone.trim()];

  const noteLines = [
    `Converted from Website Lead (${lead.pageName || lead.source || 'Website'})`,
    lead.category ? `Category: ${lead.category}` : '',
    lead.preferredDay || lead.preferredTime
      ? `Preferred Call: ${lead.preferredDay || ''} ${lead.preferredTime || ''}`.trim()
      : '',
    lead.referralAndNotes ? `Referral/Notes: ${lead.referralAndNotes}` : '',
    lead.notes || lead.message ? `Details: ${lead.notes || lead.message}` : '',
  ].filter(Boolean);

  contact.notes = [
    {
      id: makeId('note'),
      text: noteLines.join('\n'),
      authorEmail: userEmail,
      authorName: userEmail,
      createdAt: now,
    },
  ];

  await saveContact(contact, userEmail);
  await updateWebsiteLead(lead.id, {
    leadStatus: 'converted',
    convertedContactId: contact.id,
  });
  return contact;
}

export async function loadCrmMeta(): Promise<CrmMetaDoc> {
  const snap = await getDoc(doc(db, META_COL, 'summary'));
  if (!snap.exists()) {
    return { customHobbies: [], customTags: [], totalShards: INDEX_SHARD_COUNT };
  }
  const d = snap.data();
  return {
    customHobbies: Array.isArray(d.customHobbies) ? d.customHobbies : [],
    customTags: Array.isArray(d.customTags) ? d.customTags : [],
    lastPointImportAt: d.lastPointImportAt,
    lastPointImportRows: d.lastPointImportRows,
    lastPointImportHouseholds: d.lastPointImportHouseholds,
    totalShards: d.totalShards || INDEX_SHARD_COUNT,
  };
}

export async function saveCustomHobbies(hobbies: string[]): Promise<void> {
  await setDoc(doc(db, META_COL, 'summary'), { customHobbies: hobbies }, { merge: true });
}

export async function saveCustomTags(tags: string[]): Promise<void> {
  await setDoc(doc(db, META_COL, 'summary'), { customTags: tags }, { merge: true });
}

/**
 * Append-only audit log for SSN reveals, bulk actions, merges, and splits (GLBA hygiene).
 */
export async function logAuditEvent(
  action: string,
  contactId: string,
  detail: string,
  userEmail: string
): Promise<void> {
  try {
    await addDoc(collection(db, AUDIT_COL), {
      action,
      contactId,
      detail,
      userEmail,
      timestamp: serverTimestamp(),
      timestampIso: new Date().toISOString(),
    });
  } catch {
    // Non-blocking audit write
  }
}

/**
 * Export filtered directory entries to a safe CSV (STRICTLY excludes SSNs).
 */
export function buildSafeContactsCsv(entries: CrmIndexEntry[]): string {
  const esc = (v: unknown) => {
    const s = String(v ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const headers = [
    'Display Name',
    'Roles',
    'Status',
    'Lead Agent',
    'Company',
    'Members',
    'Emails',
    'Phones',
    'Addresses',
    'Funded Loans',
    'Last Fund Date',
    'Max Active Rate %',
    'Has Trust',
    'Hobbies',
    'Tags',
    'Next Follow-Up',
  ];
  const lines = [headers.join(',')];
  for (const e of entries) {
    lines.push(
      [
        e.displayName,
        (e.roles || []).join('; '),
        e.status,
        e.primaryAgent,
        e.company,
        (e.memberNames || []).join('; '),
        (e.emails || []).join('; '),
        (e.phones || []).join('; '),
        (e.addresses || []).join(' | '),
        e.fundedCount,
        e.lastFundDate,
        e.maxActiveRate !== null ? e.maxActiveRate : '',
        e.hasTrust ? 'Yes' : 'No',
        (e.hobbies || []).join('; '),
        (e.tags || []).join('; '),
        e.nextFollowUpDate,
      ]
        .map(esc)
        .join(',')
    );
  }
  return lines.join('\r\n');
}

export interface EmailCsvExportResult {
  csv: string;
  rowCount: number;
  noEmailRowCount: number;
  sharedEmailCount: number;
  contactsScanned: number;
}

const VALID_EMAIL_EXTRACT_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const STRICT_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/;

/**
 * Extract clean, valid, lowercase email addresses from raw email strings.
 * Handles comma/semicolon-separated entries and ignores blank or non-email text.
 */
export function extractValidEmails(rawValues: string[] | undefined): string[] {
  const out = new Set<string>();
  for (const raw of rawValues || []) {
    if (!raw) continue;
    const matches = String(raw).match(VALID_EMAIL_EXTRACT_RE) || [];
    for (const m of matches) {
      const clean = m.trim().replace(/^[<("']+|[.,;>)"']+$/g, '').toLowerCase();
      if (STRICT_EMAIL_RE.test(clean)) {
        out.add(clean);
      }
    }
  }
  return [...out];
}

/**
 * Build a 3-column CSV (`Email Address,First Name,Last Name`) for EVERY person
 * across all contacts (no status/role excluded, including extended family).
 *
 * Rules:
 * - Strictly 3 columns: Email Address, First Name, Last Name (never SSNs).
 * - Uses `nickname` for First Name when set, falling back to legal `firstName`.
 * - A person with multiple valid emails gets 1 row per email address.
 * - Spouses / separate members with separate emails each get their own row.
 * - Shared email addresses merge into 1 row with First Name formatted as
 *   "John and Mary" (or "John, Mary and Sam" for 3+ distinct people).
 * - People without a valid email address are STILL included with a blank
 *   Email Address column (deduplicated by First + Last Name).
 */
export function buildAllEmailsCsv(contacts: CrmContact[]): EmailCsvExportResult {
  const esc = (v: unknown) => {
    const s = String(v ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  interface Bucket {
    email: string;
    firstNames: string[];
    firstKeys: Set<string>;
    lastNames: string[];
    lastKeys: Set<string>;
    peopleCount: number;
  }

  const byEmail = new Map<string, Bucket>();
  const noEmailPeople = new Map<string, { firstName: string; lastName: string }>();

  const recordPersonEmail = (email: string, firstName: string, lastName: string) => {
    let bucket = byEmail.get(email);
    if (!bucket) {
      bucket = {
        email,
        firstNames: [],
        firstKeys: new Set(),
        lastNames: [],
        lastKeys: new Set(),
        peopleCount: 0,
      };
      byEmail.set(email, bucket);
    }
    const cleanFirst = firstName.trim();
    const cleanLast = lastName.trim();
    const fKey = cleanFirst.toLowerCase();
    const lKey = cleanLast.toLowerCase();

    if (cleanFirst && !bucket.firstKeys.has(fKey)) {
      bucket.firstKeys.add(fKey);
      bucket.firstNames.push(cleanFirst);
      bucket.peopleCount++;
    } else if (!cleanFirst && bucket.peopleCount === 0) {
      bucket.peopleCount = 1;
    }

    if (cleanLast && !bucket.lastKeys.has(lKey)) {
      bucket.lastKeys.add(lKey);
      bucket.lastNames.push(cleanLast);
    }
  };

  const recordPersonWithoutEmail = (firstName: string, lastName: string) => {
    const cleanFirst = firstName.trim();
    const cleanLast = lastName.trim();
    if (!cleanFirst && !cleanLast) return;
    const key = `${cleanFirst.toLowerCase()}|${cleanLast.toLowerCase()}`;
    if (!noEmailPeople.has(key)) {
      noEmailPeople.set(key, { firstName: cleanFirst, lastName: cleanLast });
    }
  };

  for (const c of contacts || []) {
    const primaryLast = (c.members?.[0]?.lastName || '').trim();

    for (const m of c.members || []) {
      const emails = extractValidEmails(m.emails);

      let first = (m.nickname || '').trim() || (m.firstName || '').trim();
      let last = (m.lastName || '').trim();

      if (!first && !last && c.displayName?.trim()) {
        const parts = c.displayName.trim().split(/\s+/);
        first = parts[0] || '';
        last = parts.slice(1).join(' ');
      }

      if (emails.length === 0) {
        recordPersonWithoutEmail(first, last);
        continue;
      }

      for (const em of emails) {
        recordPersonEmail(em, first, last);
      }
    }

    // Also include non-client Extended Family members (with or without email)
    for (const ext of c.extendedFamily || []) {
      const emails = extractValidEmails(ext.email ? [ext.email] : []);
      const parts = (ext.name || '').trim().split(/\s+/).filter(Boolean);
      const first = parts[0] || '';
      const last = parts.slice(1).join(' ') || primaryLast;

      if (emails.length === 0) {
        recordPersonWithoutEmail(first, last);
        continue;
      }

      for (const em of emails) {
        recordPersonEmail(em, first, last);
      }
    }
  }

  const rows: { email: string; firstName: string; lastName: string }[] = [];
  let sharedEmailCount = 0;

  for (const b of byEmail.values()) {
    let firstName = '';
    if (b.firstNames.length === 1) {
      firstName = b.firstNames[0];
    } else if (b.firstNames.length === 2) {
      firstName = `${b.firstNames[0]} and ${b.firstNames[1]}`;
      sharedEmailCount++;
    } else if (b.firstNames.length > 2) {
      firstName = `${b.firstNames.slice(0, -1).join(', ')} and ${b.firstNames[b.firstNames.length - 1]}`;
      sharedEmailCount++;
    }

    const lastName =
      b.lastNames.length <= 1 ? b.lastNames[0] || '' : b.lastNames.join(' / ');

    rows.push({ email: b.email, firstName, lastName });
  }

  const noEmailRowCount = noEmailPeople.size;
  for (const p of noEmailPeople.values()) {
    rows.push({ email: '', firstName: p.firstName, lastName: p.lastName });
  }

  rows.sort((a, b) => {
    const lc = a.lastName.localeCompare(b.lastName);
    if (lc !== 0) return lc;
    const fc = a.firstName.localeCompare(b.firstName);
    if (fc !== 0) return fc;
    return a.email.localeCompare(b.email);
  });

  const lines = ['Email Address,First Name,Last Name'];
  for (const r of rows) {
    lines.push([r.email, r.firstName, r.lastName].map(esc).join(','));
  }

  return {
    csv: lines.join('\r\n'),
    rowCount: rows.length,
    noEmailRowCount,
    sharedEmailCount,
    contactsScanned: (contacts || []).length,
  };
}

export const MAX_NOTE_ATTACHMENT_BYTES = 25 * 1024 * 1024; // 25 MB

export function sanitizeExternalUrl(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Upload a note attachment to private Firebase Storage (`crm-attachments/{contactId}/{noteId}/...`).
 * Protected by storage.rules (Google 2FA + Owner or 'contacts' staff permission).
 */
export async function uploadNoteAttachment(
  contactId: string,
  noteId: string,
  file: File,
  userEmail: string
): Promise<CrmNoteAttachment> {
  if (file.size > MAX_NOTE_ATTACHMENT_BYTES) {
    throw new Error(`"${file.name}" exceeds the 25 MB per-file limit.`);
  }
  const attId = makeId('att');
  const safeName = file.name.replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 120) || 'attachment';
  const storagePath = `crm-attachments/${contactId}/${noteId}/${attId}_${safeName}`;
  const storageRef = ref(storage, storagePath);

  await uploadBytes(storageRef, file, {
    contentType: file.type || 'application/octet-stream',
    customMetadata: {
      uploadedBy: userEmail,
      originalName: file.name,
    },
  });

  return {
    id: attId,
    name: file.name,
    storagePath,
    contentType: file.type || 'application/octet-stream',
    size: file.size,
    uploadedAt: new Date().toISOString(),
    uploadedBy: userEmail,
  };
}

/**
 * Open a private note attachment via authenticated Firebase Storage download URL.
 * Enforces storage.rules (Google 2FA + Owner / 'contacts' staff) on every lookup
 * and opens immediately (~150ms) without hitting GCS CORS retry timeouts.
 */
export async function openNoteAttachment(att: CrmNoteAttachment): Promise<void> {
  const fileRef = ref(storage, att.storagePath);
  const canPreviewInline =
    /^image\//i.test(att.contentType) ||
    att.contentType === 'application/pdf' ||
    /^text\//i.test(att.contentType);

  // Open a tab synchronously on click so browsers never block the popup after await
  const previewWin = canPreviewInline ? window.open('about:blank', '_blank') : null;
  if (previewWin) {
    previewWin.opener = null;
  }

  try {
    const url = await getDownloadURL(fileRef);
    if (previewWin && !previewWin.closed) {
      previewWin.location.replace(url);
      return;
    }
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    if (!canPreviewInline) a.download = att.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } catch (err) {
    if (previewWin && !previewWin.closed) {
      previewWin.close();
    }
    throw err;
  }
}

/**
 * Delete a private note attachment from Firebase Storage.
 */
export async function deleteNoteAttachment(storagePath: string): Promise<void> {
  if (!storagePath) return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code !== 'storage/object-not-found') {
      throw err;
    }
  }
}

/**
 * Load all full CrmContact records belonging to the given Family Group (case-insensitive)
 * so the Family Web modal can show every client household AND each of their non-client
 * family members on one unified screen.
 */
export async function loadFamilyGroupContacts(
  familyGroup: string,
  allEntries: CrmIndexEntry[]
): Promise<CrmContact[]> {
  const norm = familyGroup.trim().toLowerCase();
  if (!norm) return [];
  const matchingIds = allEntries
    .filter((e) => (e.familyGroup || '').trim().toLowerCase() === norm)
    .map((e) => e.id);
  const docs = await Promise.all(matchingIds.map((id) => loadContact(id)));
  return docs
    .filter((c): c is CrmContact => Boolean(c))
    .sort((a, b) => {
      // Put Parents first if labeled, then by funded count desc, then alphabetically
      const aParent = (a.familyRole || '').toLowerCase().includes('parent') ? 0 : 1;
      const bParent = (b.familyRole || '').toLowerCase().includes('parent') ? 0 : 1;
      if (aParent !== bParent) return aParent - bParent;
      const aFunded = (a.transactions || []).filter((t) => t.status === 'funded').length;
      const bFunded = (b.transactions || []).filter((t) => t.status === 'funded').length;
      if (aFunded !== bFunded) return bFunded - aFunded;
      return a.displayName.localeCompare(b.displayName);
    });
}

/**
 * Promote a non-client Extended Family Member into their own standalone Client/Prospect
 * record, automatically assigning the shared Family Group and linking back to the source household.
 */
export async function promoteExtendedFamilyMember(
  sourceContact: CrmContact,
  extMemberId: string,
  userEmail: string
): Promise<{ updatedSource: CrmContact; newContact: CrmContact }> {
  const ext = (sourceContact.extendedFamily || []).find((m) => m.id === extMemberId);
  if (!ext) throw new Error('Extended family member not found.');

  // Determine shared family group (auto-name from source last name if not set yet)
  const fallbackLast =
    sourceContact.members?.[0]?.lastName?.trim() ||
    sourceContact.displayName.split(/\s+/).pop() ||
    'Family';
  const sharedFamilyGroup = sourceContact.familyGroup?.trim() || `${fallbackLast} Family`;

  const parts = ext.name.trim().split(/\s+/).filter(Boolean);
  const firstName = parts[0] || ext.name.trim();
  const lastName = parts.slice(1).join(' ');
  const nowIso = new Date().toISOString();

  const newContact = createEmptyContact(sourceContact.primaryAgent || 'Rakesh Jain', userEmail);
  newContact.displayName = ext.name.trim() || 'New Family Client';
  newContact.status = 'prospect';
  newContact.roles = ['client'];
  newContact.familyGroup = sharedFamilyGroup;
  newContact.familyRole = ext.relationship || '';
  newContact.tags = ['Family Referral'];
  newContact.members[0] = {
    ...newContact.members[0],
    firstName,
    lastName,
    dob: ext.dob || '',
    phones: ext.phone.trim() ? [ext.phone.trim()] : [],
    emails: ext.email.trim() ? [ext.email.trim()] : [],
    notes: ext.notes || '',
  };
  if (ext.notes?.trim()) {
    newContact.notes = [
      {
        id: makeId('note'),
        text: `Promoted from ${sourceContact.displayName}'s family roster (${ext.relationship}): ${ext.notes.trim()}`,
        noteDate: nowIso.slice(0, 10),
        authorEmail: userEmail,
        authorName: userEmail,
        createdAt: nowIso,
      },
    ];
  }

  const updatedSource: CrmContact = {
    ...sourceContact,
    familyGroup: sharedFamilyGroup,
    extendedFamily: (sourceContact.extendedFamily || []).filter((m) => m.id !== extMemberId),
  };

  await saveContact(updatedSource, userEmail);
  await saveContact(newContact, userEmail);

  const relLower = (ext.relationship || '').toLowerCase();
  const connType: ConnectionRelationshipType =
    relLower.includes('son') || relLower.includes('daughter') || relLower.includes('parent')
      ? 'family_parent_child'
      : 'family_sibling_relative';

  const { source: linkedSource } = await addReciprocalConnection(
    updatedSource.id,
    newContact.id,
    connType,
    ext.relationship ? `${ext.relationship} (${sharedFamilyGroup})` : sharedFamilyGroup,
    userEmail
  );

  const freshNew = (await loadContact(newContact.id)) || newContact;
  return { updatedSource: linkedSource, newContact: freshNew };
}

/**
 * Assign an existing client contact into a Family Group (and optional Family Role)
 * directly from another family member's screen — no need to leave the page.
 */
export async function assignContactToFamilyGroup(
  targetContactId: string,
  familyGroup: string,
  familyRole: string,
  userEmail: string
): Promise<CrmIndexEntry> {
  const target = await loadContact(targetContactId);
  if (!target) throw new Error('Selected contact could not be found.');
  const updated: CrmContact = {
    ...target,
    familyGroup: familyGroup.trim(),
    ...(familyRole.trim() ? { familyRole: familyRole.trim() } : {}),
  };
  return saveContact(updated, userEmail);
}
