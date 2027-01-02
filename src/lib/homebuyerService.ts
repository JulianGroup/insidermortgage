import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { db, functions, storage } from './firebase';
import type {
  BankStatementAttachment,
  BuyerFinancials,
  BuyerWorkspace,
  CommuteDestination,
  LoActivityAlert,
  LoPrivateNotesDoc,
  PreApprovalRequest,
  PropertyCommuteSummary,
  PropertyNote,
  WorkspaceBorrower,
  WorkspaceProperty,
} from '../../lib/homebuyer-types';
import { formatHouseholdDisplayName } from '../../lib/homebuyer-engine';
import { RETIREMENT_ASSET_TYPES, makeId, type CrmContact, type CrmNote } from './crmTypes';
import { loadContact, saveContact } from './crmService';

function stripUndefined<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

export function normalizeEmail(email: string): string {
  return (email || '').trim().toLowerCase();
}

// ---------- Workspaces ----------

export async function listAllWorkspaces(): Promise<BuyerWorkspace[]> {
  const snap = await getDocs(collection(db, 'buyerWorkspaces'));
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<BuyerWorkspace, 'id'>) }))
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

export async function listWorkspacesForUser(email: string): Promise<Array<BuyerWorkspace & { userRole: 'buyer' | 'agent' }>> {
  const clean = normalizeEmail(email);
  if (!clean) return [];

  const [buyerSnap, agentSnap] = await Promise.all([
    getDocs(query(collection(db, 'buyerWorkspaces'), where('buyerEmails', 'array-contains', clean))),
    getDocs(query(collection(db, 'buyerWorkspaces'), where('agentEmail', '==', clean))),
  ]);

  const map = new Map<string, BuyerWorkspace & { userRole: 'buyer' | 'agent' }>();
  buyerSnap.docs.forEach((d) => {
    const data = d.data() as Omit<BuyerWorkspace, 'id'>;
    if (data.status !== 'archived') {
      map.set(d.id, { id: d.id, ...data, userRole: 'buyer' });
    }
  });
  agentSnap.docs.forEach((d) => {
    if (!map.has(d.id)) {
      const data = d.data() as Omit<BuyerWorkspace, 'id'>;
      if (data.status !== 'archived') {
        map.set(d.id, { id: d.id, ...data, userRole: 'agent' });
      }
    }
  });

  return Array.from(map.values()).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

export async function saveWorkspaceAndFinancials(
  workspace: BuyerWorkspace,
  financials: BuyerFinancials
): Promise<void> {
  const now = new Date().toISOString();
  const cleanWs: BuyerWorkspace = {
    ...workspace,
    buyerEmails: (workspace.buyerEmails || []).map(normalizeEmail).filter(Boolean),
    agentEmail: normalizeEmail(workspace.agentEmail || ''),
    updatedAt: now,
    createdAt: workspace.createdAt || now,
  };
  const cleanFin: BuyerFinancials = {
    ...financials,
    workspaceId: workspace.id,
    updatedAt: now,
  };

  await Promise.all([
    setDoc(doc(db, 'buyerWorkspaces', workspace.id), stripUndefined(cleanWs), { merge: true }),
    setDoc(doc(db, 'buyerFinancials', workspace.id), stripUndefined(cleanFin), { merge: true }),
  ]);
}

export async function updateWorkspaceCommuteDestinations(
  workspaceId: string,
  commuteDestinations: CommuteDestination[]
): Promise<void> {
  await updateDoc(doc(db, 'buyerWorkspaces', workspaceId), {
    commuteDestinations: stripUndefined(commuteDestinations),
    updatedAt: new Date().toISOString(),
  });
}

export async function getWorkspaceFinancials(workspaceId: string): Promise<BuyerFinancials | null> {
  const snap = await getDoc(doc(db, 'buyerFinancials', workspaceId));
  return snap.exists() ? (snap.data() as BuyerFinancials) : null;
}

// ---------- Strictly LO-Only Private Quote / Rate Notes ----------

export async function getLoPrivateNotes(workspaceId: string): Promise<LoPrivateNotesDoc | null> {
  const snap = await getDoc(doc(db, 'loPrivateNotes', workspaceId));
  return snap.exists() ? (snap.data() as LoPrivateNotesDoc) : null;
}

export async function saveLoPrivateNotes(notesDoc: LoPrivateNotesDoc): Promise<void> {
  await setDoc(
    doc(db, 'loPrivateNotes', notesDoc.workspaceId),
    stripUndefined({ ...notesDoc, updatedAt: new Date().toISOString() }),
    { merge: true }
  );
}

/**
 * Appends a HomeSearch rate quote / lender promo note directly into the linked
 * Insider CRM contact's `Notes & Activity` log.
 */
export async function appendRateNoteToCrmContact(
  crmContactId: string,
  text: string,
  authorEmail: string,
  authorName: string
): Promise<boolean> {
  const cleanText = (text || '').trim();
  if (!crmContactId || !cleanText) return false;
  const contact = await loadContact(crmContactId);
  if (!contact) return false;

  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const newNote: CrmNote = {
    id: makeId('note'),
    text: cleanText,
    noteDate: today,
    authorEmail,
    authorName,
    createdAt: now.toISOString(),
  };

  await saveContact(
    {
      ...contact,
      notes: [newNote, ...(contact.notes || [])],
    },
    authorEmail
  );
  return true;
}

export function subscribeWorkspace(
  workspaceId: string,
  onData: (ws: BuyerWorkspace | null) => void
): Unsubscribe {
  return onSnapshot(doc(db, 'buyerWorkspaces', workspaceId), (snap) => {
    onData(snap.exists() ? ({ id: snap.id, ...(snap.data() as Omit<BuyerWorkspace, 'id'>) }) : null);
  });
}

export function subscribeFinancials(
  workspaceId: string,
  onData: (fin: BuyerFinancials | null) => void,
  onDenied?: () => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'buyerFinancials', workspaceId),
    (snap) => onData(snap.exists() ? (snap.data() as BuyerFinancials) : null),
    () => {
      if (onDenied) onDenied();
    }
  );
}

// ---------- Properties ----------

export function subscribeProperties(
  workspaceId: string,
  onData: (props: WorkspaceProperty[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'buyerWorkspaces', workspaceId, 'properties'),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(q, (snap) => {
    onData(
      snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<WorkspaceProperty, 'id'>),
      }))
    );
  });
}

export async function saveProperty(workspaceId: string, property: WorkspaceProperty): Promise<void> {
  const now = new Date().toISOString();
  const payload: WorkspaceProperty = {
    ...property,
    offerPrice: property.offerPrice && property.offerPrice > 0 ? property.offerPrice : 0,
    createdAt: property.createdAt || now,
    updatedAt: now,
  };
  await setDoc(
    doc(db, 'buyerWorkspaces', workspaceId, 'properties', property.id),
    stripUndefined(payload),
    { merge: true }
  );
}

export async function deleteProperty(workspaceId: string, propertyId: string): Promise<void> {
  await deleteDoc(doc(db, 'buyerWorkspaces', workspaceId, 'properties', propertyId));
}

export async function appendPropertyNote(
  workspaceId: string,
  property: WorkspaceProperty,
  note: PropertyNote
): Promise<void> {
  const nextNotes = [...(property.notes || []), note];
  await updateDoc(doc(db, 'buyerWorkspaces', workspaceId, 'properties', property.id), {
    notes: stripUndefined(nextNotes),
    updatedAt: new Date().toISOString(),
  });
}

export async function saveManualPropertyCommutes(
  workspaceId: string,
  propertyId: string,
  commuteSummary: PropertyCommuteSummary
): Promise<void> {
  await updateDoc(doc(db, 'buyerWorkspaces', workspaceId, 'properties', propertyId), {
    commuteSummary: stripUndefined(commuteSummary),
    updatedAt: new Date().toISOString(),
  });
}

export async function computePropertyCommutesViaCloud(
  workspaceId: string,
  propertyId: string
): Promise<PropertyCommuteSummary> {
  const fn = httpsCallable<{ workspaceId: string; propertyId: string }, { ok: boolean; commuteSummary: PropertyCommuteSummary }>(
    functions,
    'computePropertyCommutes'
  );
  const res = await fn({ workspaceId, propertyId });
  return res.data.commuteSummary;
}

export interface WorkspaceVisualsResult {
  ok: boolean;
  streetViewUpdated: number;
  mapUpdated: boolean;
  streetViewDenied?: boolean;
  staticMapDenied?: boolean;
  warnings?: string[];
}

export async function fetchWorkspaceVisualsViaCloud(
  workspaceId: string,
  forceRefresh = false
): Promise<WorkspaceVisualsResult> {
  const fn = httpsCallable<
    { workspaceId: string; forceRefresh?: boolean },
    WorkspaceVisualsResult
  >(functions, 'fetchWorkspaceVisuals');
  const res = await fn({ workspaceId, forceRefresh });
  return res.data;
}

export async function recordBuyerPortalActivityViaCloud(workspaceId: string): Promise<void> {
  try {
    const fn = httpsCallable<{ workspaceId: string }, { ok: boolean }>(
      functions,
      'recordBuyerPortalActivity'
    );
    await fn({ workspaceId });
  } catch {
    // Non-blocking activity ping
  }
}

export function subscribeUnreadLoAlerts(
  onData: (alerts: LoActivityAlert[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'loActivityAlerts'),
    where('read', '==', false),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<LoActivityAlert, 'id'>),
        }))
      );
    },
    () => {
      // Fallback without composite index if still building: subscribe all and filter client-side
      const fallbackQ = query(collection(db, 'loActivityAlerts'), orderBy('createdAt', 'desc'));
      onSnapshot(fallbackQ, (snap) => {
        onData(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<LoActivityAlert, 'id'>) }))
            .filter((a) => !a.read)
            .slice(0, 20)
        );
      });
    }
  );
}

export async function markLoAlertRead(alertId: string): Promise<void> {
  await updateDoc(doc(db, 'loActivityAlerts', alertId), { read: true });
}

// ---------- Pre-Approval Requests (Option A: LO Controlled) ----------

export async function createPreApprovalRequest(req: PreApprovalRequest): Promise<void> {
  await setDoc(doc(db, 'preApprovalRequests', req.id), stripUndefined(req));
}

export function subscribeAllPreApprovalRequests(
  onData: (reqs: PreApprovalRequest[]) => void
): Unsubscribe {
  const q = query(collection(db, 'preApprovalRequests'), orderBy('createdAt', 'desc'));
  return onSnapshot(q, (snap) => {
    onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PreApprovalRequest, 'id'>) })));
  });
}

export function subscribeWorkspacePreApprovalRequests(
  workspaceId: string,
  onData: (reqs: PreApprovalRequest[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'preApprovalRequests'),
    where('workspaceId', '==', workspaceId),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PreApprovalRequest, 'id'>) })));
    },
    () => {
      // Fallback without composite index if still building
      onData([]);
    }
  );
}

export async function updatePreApprovalRequestStatus(
  requestId: string,
  status: 'pending' | 'issued' | 'declined'
): Promise<void> {
  await updateDoc(doc(db, 'preApprovalRequests', requestId), {
    status,
    resolvedAt: new Date().toISOString(),
  });
}

// ---------- Bank Statements Upload (LO Only) ----------

export async function uploadWorkspaceBankStatement(
  workspaceId: string,
  file: File,
  bankName: string,
  accountValue: number,
  periodEndingDate: string
): Promise<BankStatementAttachment> {
  const id = crypto.randomUUID();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `workspace-bank-statements/${workspaceId}/${id}_${safeName}`;
  const storageRef = ref(storage, storagePath);
  await uploadBytes(storageRef, file);
  const fileUrl = await getDownloadURL(storageRef);

  return {
    id,
    bankName: bankName || 'Bank Statement',
    accountValue: Number(accountValue) || 0,
    periodEndingDate: periodEndingDate || '',
    fileName: file.name,
    fileUrl,
    storagePath,
  };
}

export async function deleteWorkspaceBankStatement(storagePath?: string): Promise<void> {
  if (!storagePath) return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch {
    // ignore if already removed
  }
}

// ---------- Insider CRM -> HomeSearch Auto-Sync (Option A) ----------

export function extractHomeSearchFinancialsFromCrm(contact: CrmContact): {
  borrowers: WorkspaceBorrower[];
  displayName: string;
  buyerEmails: string[];
  totals: BuyerFinancials['totals'];
} {
  const members = (contact.members || []).filter(
    (m) => (m.firstName || '').trim() || (m.lastName || '').trim()
  );

  // Build borrowers with each person's CRM income sources
  const borrowers: WorkspaceBorrower[] = (members.length > 0 ? members : contact.members || []).map((m, idx) => ({
    id: m.id || `brw_${idx}`,
    firstName: m.firstName || '',
    lastName: m.lastName || '',
    email: normalizeEmail(m.emails?.[0] || ''),
    phone: m.phones?.[0] || '',
    incomeItems: (m.incomeSources || []).map((inc) => ({
      id: inc.id,
      type: inc.category,
      description: inc.explanation || '',
      monthlyAmount: Math.max(0, Number(inc.monthlyAmount) || 0),
    })),
    assetItems: [],
    liabilities: [],
  }));

  // Also check extendedFamily for spouse/wife/husband/partner (fills missing email or adds co-borrower)
  const extraSpouseEmails: string[] = [];
  for (const ext of contact.extendedFamily || []) {
    const extName = (ext.name || '').trim();
    if (!extName) continue;
    const isSpouse = /wife|husband|spouse|partner/i.test(ext.relationship || '');
    if (!isSpouse) continue;
    const parts = extName.split(/\s+/);
    const first = parts[0] || extName;
    const last = parts.slice(1).join(' ') || borrowers[0]?.lastName || '';
    const extEmail = normalizeEmail(ext.email || '');
    if (extEmail) extraSpouseEmails.push(extEmail);

    const existing = borrowers.find(
      (b) => b.firstName.trim().toLowerCase() === first.toLowerCase()
    );
    if (existing) {
      if (extEmail && (!existing.email || existing.email === 'borrower@email.com')) {
        existing.email = extEmail;
      }
      if (ext.phone && !existing.phone) {
        existing.phone = ext.phone;
      }
    } else {
      borrowers.push({
        id: `ext_${ext.id}`,
        firstName: first,
        lastName: last,
        email: extEmail,
        phone: ext.phone || '',
        incomeItems: [],
        assetItems: [],
        liabilities: [],
      });
    }
  }

  if (borrowers.length === 0) {
    borrowers.push({
      id: `brw_0`,
      firstName: contact.displayName || '',
      lastName: '',
      email: '',
      phone: '',
      incomeItems: [],
      assetItems: [],
      liabilities: [],
    });
  }

  // Distribute CRM Box 3 Assets & Box 4 Liabilities to matching borrower (Joint -> primary borrower)
  let qualifyingMonthlyIncome = 0;
  for (const b of borrowers) {
    for (const i of b.incomeItems || []) {
      qualifyingMonthlyIncome += Math.max(0, Number(i.monthlyAmount) || 0);
    }
  }

  let availableFunds = 0;
  let reserveEligibleRemainingAssets = 0;

  for (const ast of contact.financials?.assets || []) {
    const bal = Math.max(0, Number(ast.appxBalance) || 0);
    const avail = Math.max(0, Number(ast.amtAvailForDownPmt) || 0); // Blank defaults to 0
    const diff = Math.max(0, bal - avail);
    const isRetirement = RETIREMENT_ASSET_TYPES.includes(ast.assetType);
    availableFunds += avail;
    reserveEligibleRemainingAssets += diff * (isRetirement ? 0.7 : 1.0);

    const ownerIdx = borrowers.findIndex(
      (b) =>
        b.firstName.trim() &&
        b.firstName.trim().toLowerCase() === (ast.whoseAcct || '').trim().toLowerCase()
    );
    const target = borrowers[ownerIdx >= 0 ? ownerIdx : 0];
    target.assetItems = [
      ...(target.assetItems || []),
      {
        id: ast.id,
        type:
          ast.assetType === 'Checking'
            ? 'Checking'
            : ast.assetType === 'Savings'
            ? 'Savings / HYSA'
            : ast.assetType === 'Investment (Stocks/Bonds)'
            ? 'Brokerage / Investments'
            : isRetirement
            ? '401k / Retirement'
            : ast.assetType === 'Gift Funds (from Family)'
            ? 'Gift Funds'
            : ast.assetType === 'Cash from sale or refi or HELOC of property'
            ? 'Home Sale Proceeds'
            : 'Other',
        description: [ast.institution, ast.acctLast4 ? `x${ast.acctLast4}` : '', ast.whoseAcct || 'Joint']
          .filter(Boolean)
          .join(' · '),
        amount: avail,
      },
    ];
  }

  let activeMonthlyDebt = 0;
  let debtsToBePaidOffAtClosing = 0;

  for (const liab of contact.financials?.liabilities || []) {
    const bal = Math.max(0, Number(liab.balance) || 0);
    const minPmt = Math.max(0, Number(liab.minimumPayment) || 0);
    if (liab.intendToPayoffToQualify) {
      debtsToBePaidOffAtClosing += bal;
    } else {
      activeMonthlyDebt += minPmt;
    }

    const ownerIdx = borrowers.findIndex(
      (b) =>
        b.firstName.trim() &&
        b.firstName.trim().toLowerCase() === (liab.whoseAcct || '').trim().toLowerCase()
    );
    const target = borrowers[ownerIdx >= 0 ? ownerIdx : 0];
    target.liabilities = [
      ...(target.liabilities || []),
      {
        id: liab.id,
        type:
          liab.liabilityType === 'Credit Card'
            ? 'Credit Card'
            : liab.liabilityType === 'Auto Loan'
            ? 'Auto Loan'
            : liab.liabilityType === 'Student Loan'
            ? 'Student Loan'
            : liab.liabilityType === 'Personal Loan'
            ? 'Personal Loan'
            : liab.liabilityType === 'Child Support' || liab.liabilityType === 'Alimony / Spousal Support'
            ? 'Alimony / Child Support'
            : 'Other',
        description: [liab.creditorName || liab.liabilityType, liab.notes].filter(Boolean).join(' — '),
        monthlyPayment: minPmt,
        balance: bal,
        paidOffToQualify: Boolean(liab.intendToPayoffToQualify),
      },
    ];
  }

  const buyerEmails = Array.from(
    new Set(
      [
        ...(contact.members || []).flatMap((m) => m.emails || []),
        ...extraSpouseEmails,
      ]
        .map(normalizeEmail)
        .filter((e) => Boolean(e) && e !== 'borrower@email.com')
    )
  );

  const displayName = formatHouseholdDisplayName(borrowers) || contact.displayName || '';

  return {
    borrowers,
    displayName,
    buyerEmails,
    totals: {
      qualifyingMonthlyIncome: Math.round(qualifyingMonthlyIncome * 100) / 100,
      activeMonthlyDebt: Math.round(activeMonthlyDebt * 100) / 100,
      availableFunds: Math.round(availableFunds * 100) / 100,
      reserveEligibleRemainingAssets: Math.round(reserveEligibleRemainingAssets * 100) / 100,
      debtsToBePaidOffAtClosing: Math.round(debtsToBePaidOffAtClosing * 100) / 100,
    },
  };
}

/**
 * Option A Auto-Sync: When saving a client in Insider CRM, automatically push
 * updated Income, Assets & Liabilities into any linked HomeSearch workspace's
 * strictly private `buyerFinancials/{wsId}` document (never exposing `crmContacts`).
 */
export async function syncCrmContactFinancialsToHomeSearch(contact: CrmContact): Promise<number> {
  if (!contact?.id) return 0;
  const q = query(collection(db, 'buyerWorkspaces'), where('crmContactId', '==', contact.id));
  const snap = await getDocs(q);
  if (snap.empty) return 0;

  const extracted = extractHomeSearchFinancialsFromCrm(contact);
  const now = new Date().toISOString();

  await Promise.all(
    snap.docs.map(async (wsDoc) => {
      const wsId = wsDoc.id;
      const wsData = wsDoc.data() as Partial<BuyerWorkspace>;
      const finRef = doc(db, 'buyerFinancials', wsId);
      const wsRef = doc(db, 'buyerWorkspaces', wsId);

      // Merge any newly added CRM emails into buyerWorkspaces.buyerEmails so co-borrowers get portal access immediately
      const existingEmails = (wsData.buyerEmails || [])
        .map(normalizeEmail)
        .filter((e) => Boolean(e) && e !== 'borrower@email.com');
      const mergedEmails = Array.from(new Set([...existingEmails, ...extracted.buyerEmails]));

      await Promise.all([
        setDoc(
          finRef,
          stripUndefined({
            workspaceId: wsId,
            borrowers: extracted.borrowers,
            useDirectTotals: false,
            totals: extracted.totals,
            lastSyncedFromCrmAt: now,
            updatedAt: now,
          }),
          { merge: true }
        ),
        setDoc(
          wsRef,
          stripUndefined({
            buyerEmails: mergedEmails,
            displayName: extracted.displayName || wsData.displayName || '',
            updatedAt: now,
          }),
          { merge: true }
        ),
      ]);
    })
  );

  return snap.size;
}

