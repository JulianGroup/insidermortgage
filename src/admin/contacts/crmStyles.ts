import type React from 'react';

export const crmStyles: Record<string, React.CSSProperties> = {
  page: {
    maxWidth: '1320px',
    margin: '0 auto',
    padding: '1.5rem 0.5rem 4rem',
    color: '#0F172A',
  },
  card: {
    background: '#FFFFFF',
    borderRadius: '12px',
    border: '1px solid #E2E8F0',
    boxShadow: '0 1px 3px rgba(15, 23, 42, 0.05)',
    padding: '1.25rem',
  },
  input: {
    width: '100%',
    padding: '0.52rem 0.7rem',
    border: '1px solid #CBD5E1',
    borderRadius: '8px',
    fontSize: '0.9rem',
    color: '#0F172A',
    background: '#FFFFFF',
    boxSizing: 'border-box',
  },
  select: {
    padding: '0.52rem 0.7rem',
    border: '1px solid #CBD5E1',
    borderRadius: '8px',
    fontSize: '0.9rem',
    color: '#0F172A',
    background: '#FFFFFF',
  },
  label: {
    display: 'block',
    fontSize: '0.76rem',
    fontWeight: 600,
    color: '#475569',
    marginBottom: '0.25rem',
  },
  btnPrimary: {
    padding: '0.55rem 1rem',
    borderRadius: '8px',
    border: 'none',
    background: '#060A2D',
    color: '#FFFFFF',
    fontWeight: 600,
    fontSize: '0.88rem',
    cursor: 'pointer',
  },
  btnAccent: {
    padding: '0.55rem 1rem',
    borderRadius: '8px',
    border: 'none',
    background: '#B45309',
    color: '#FFFFFF',
    fontWeight: 600,
    fontSize: '0.88rem',
    cursor: 'pointer',
  },
  btnSecondary: {
    padding: '0.52rem 0.9rem',
    borderRadius: '8px',
    border: '1px solid #CBD5E1',
    background: '#FFFFFF',
    color: '#0F172A',
    fontWeight: 600,
    fontSize: '0.86rem',
    cursor: 'pointer',
  },
  btnDanger: {
    padding: '0.52rem 0.9rem',
    borderRadius: '8px',
    border: '1px solid #FECACA',
    background: '#FEF2F2',
    color: '#B91C1C',
    fontWeight: 600,
    fontSize: '0.86rem',
    cursor: 'pointer',
  },
  pill: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.35rem',
    padding: '0.35rem 0.75rem',
    borderRadius: '999px',
    border: '1px solid #CBD5E1',
    background: '#FFFFFF',
    color: '#334155',
    fontSize: '0.82rem',
    fontWeight: 600,
    cursor: 'pointer',
  },
  pillActive: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.35rem',
    padding: '0.35rem 0.75rem',
    borderRadius: '999px',
    border: '1px solid #060A2D',
    background: '#060A2D',
    color: '#FFFFFF',
    fontSize: '0.82rem',
    fontWeight: 600,
    cursor: 'pointer',
  },
  badge: {
    display: 'inline-block',
    padding: '0.15rem 0.55rem',
    borderRadius: '999px',
    fontSize: '0.73rem',
    fontWeight: 600,
    background: '#F1F5F9',
    color: '#334155',
  },
  modalBackdrop: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(15, 23, 42, 0.55)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    padding: '1rem',
  },
  modalBox: {
    background: '#FFFFFF',
    borderRadius: '14px',
    maxWidth: '640px',
    width: '100%',
    maxHeight: '90vh',
    overflowY: 'auto',
    padding: '1.5rem',
    boxShadow: '0 24px 48px rgba(15, 23, 42, 0.25)',
  },
};

export const fmtCurrency = (val: number | null | undefined): string => {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(val);
};

export const fmtNumber = (val: number | null | undefined, maxDecimals = 0): string => {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: maxDecimals,
  }).format(val);
};

/** Mortgage-industry standard 3-decimal percentage format (e.g. 7.000%, 7.125%, 53.480%). */
export const fmtRate = (val: number | null | undefined): string => {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return `${Number(val).toFixed(3)}%`;
};
