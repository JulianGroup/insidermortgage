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
  PreApprovalRequest,
  PropertyCommuteSummary,
  PropertyNote,
  WorkspaceProperty,
} from '../../lib/homebuyer-types';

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
