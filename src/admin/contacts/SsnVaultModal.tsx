'use client';

import React, { useState } from 'react';
import {
  createVaultKeyFile,
  unlockVaultKeyFile,
  type UnlockedVault,
  type VaultKeyFile,
} from '../../lib/crmCrypto';
import { crmStyles } from './crmStyles';

interface SsnVaultModalProps {
  isOpen: boolean;
  initialMode?: 'unlock' | 'create';
  isOwner: boolean;
  onClose: () => void;
  onUnlocked: (vault: UnlockedVault) => void;
}

export default function SsnVaultModal({
  isOpen,
  initialMode = 'unlock',
  isOwner,
  onClose,
  onUnlocked,
}: SsnVaultModalProps) {
  const [mode, setMode] = useState<'unlock' | 'create'>(initialMode);
  const [keyFileObj, setKeyFileObj] = useState<VaultKeyFile | null>(null);
  const [keyFileName, setKeyFileName] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [createdNotice, setCreatedNotice] = useState('');

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError('');
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as VaultKeyFile;
      if (parsed.app !== 'insider-mortgage-ssn-vault') {
        throw new Error('This file is not an Insider Mortgage SSN Vault key file.');
      }
      setKeyFileObj(parsed);
      setKeyFileName(file.name);
    } catch (err) {
      setKeyFileObj(null);
      setKeyFileName('');
      setError(err instanceof Error ? err.message : 'Could not read key file.');
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyFileObj) {
      setError('Select your local insider-ssn-vault.key.json file first.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const unlocked = await unlockVaultKeyFile(keyFileObj, passphrase);
      setPassphrase('');
      onUnlocked(unlocked);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not unlock vault.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passphrase.length < 10) {
      setError('Use a strong passphrase of at least 10 characters.');
      return;
    }
    if (passphrase !== confirmPass) {
      setError('Passphrases do not match.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { keyFile, unlocked } = await createVaultKeyFile(passphrase);
      // Immediately download key file to the owner's computer
      const blob = new Blob([JSON.stringify(keyFile, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `insider-ssn-vault-${keyFile.keyId}.key.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setCreatedNotice(
        `Key file "${keyFile.keyId}" downloaded to your computer and unlocked for this session. Save a copy in your password manager and share it securely with David.`
      );
      setPassphrase('');
      setConfirmPass('');
      onUnlocked(unlocked);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create key file.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={crmStyles.modalBackdrop} onClick={onClose}>
      <div style={crmStyles.modalBox} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.25rem', color: '#060A2D' }}>
            Local AES-256-GCM SSN Vault
          </h2>
          <button type="button" style={crmStyles.btnSecondary} onClick={onClose}>
            Close
          </button>
        </div>

        <p style={{ marginTop: 0, fontSize: '0.88rem', color: '#475569', lineHeight: 1.55 }}>
          SSNs are encrypted in your browser with <strong>AES-256-GCM</strong> before saving to Firestore.
          Your key file and passphrase stay strictly on your local computer and auto-lock after 15 minutes idle.
        </p>

        {isOwner && (
          <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem' }}>
            <button
              type="button"
              style={mode === 'unlock' ? crmStyles.pillActive : crmStyles.pill}
              onClick={() => {
                setMode('unlock');
                setError('');
                setCreatedNotice('');
              }}
            >
              Unlock Existing Key File
            </button>
            <button
              type="button"
              style={mode === 'create' ? crmStyles.pillActive : crmStyles.pill}
              onClick={() => {
                setMode('create');
                setError('');
                setCreatedNotice('');
              }}
            >
              Generate New Key File
            </button>
          </div>
        )}

        {mode === 'unlock' ? (
          <form onSubmit={handleUnlock}>
            <div style={{ marginBottom: '1rem' }}>
              <label style={crmStyles.label}>1. Select your local key file (.key.json)</label>
              <input
                type="file"
                accept=".json,.key"
                onChange={handleFileChange}
                style={{ fontSize: '0.88rem' }}
              />
              {keyFileObj && (
                <div style={{ marginTop: '0.4rem', fontSize: '0.82rem', color: '#15803D', fontWeight: 600 }}>
                  Loaded: {keyFileName} (Key ID: {keyFileObj.keyId})
                </div>
              )}
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <label style={crmStyles.label}>2. Enter vault passphrase</label>
              <input
                type="password"
                style={crmStyles.input}
                placeholder="Enter your master passphrase"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                required
              />
            </div>

            {error && (
              <div style={{ color: '#B91C1C', background: '#FEF2F2', padding: '0.65rem 0.85rem', borderRadius: '8px', marginBottom: '1rem', fontSize: '0.86rem' }}>
                {error}
              </div>
            )}

            <button type="submit" style={crmStyles.btnPrimary} disabled={busy}>
              {busy ? 'Unlocking (PBKDF2 600k)…' : 'Unlock SSN Vault in Memory'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleCreate}>
            <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', padding: '0.8rem', borderRadius: '8px', fontSize: '0.84rem', color: '#92400E', marginBottom: '1rem' }}>
              <strong>Important:</strong> Generate this file <strong>once</strong> before importing your Point database.
              Keep a backup of the downloaded <code>.key.json</code> file and passphrase in your password manager and
              share both securely with David so you both decode the same SSNs.
            </div>

            <div style={{ marginBottom: '0.85rem' }}>
              <label style={crmStyles.label}>Master Passphrase (min 10 characters)</label>
              <input
                type="password"
                style={crmStyles.input}
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="Choose a strong passphrase"
                required
              />
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <label style={crmStyles.label}>Confirm Passphrase</label>
              <input
                type="password"
                style={crmStyles.input}
                value={confirmPass}
                onChange={(e) => setConfirmPass(e.target.value)}
                placeholder="Re-enter passphrase"
                required
              />
            </div>

            {error && (
              <div style={{ color: '#B91C1C', background: '#FEF2F2', padding: '0.65rem 0.85rem', borderRadius: '8px', marginBottom: '1rem', fontSize: '0.86rem' }}>
                {error}
              </div>
            )}

            {createdNotice && (
              <div style={{ color: '#166534', background: '#F0FDF4', border: '1px solid #BBF7D0', padding: '0.75rem', borderRadius: '8px', marginBottom: '1rem', fontSize: '0.86rem' }}>
                {createdNotice}
              </div>
            )}

            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <button type="submit" style={crmStyles.btnPrimary} disabled={busy}>
                {busy ? 'Generating AES-256-GCM Key…' : 'Generate & Download Key File'}
              </button>
              {createdNotice && (
                <button type="button" style={crmStyles.btnSecondary} onClick={onClose}>
                  Done — Continue
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
