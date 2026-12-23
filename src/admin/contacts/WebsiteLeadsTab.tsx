'use client';

import React, { useMemo, useState } from 'react';
import {
  convertLeadToContact,
  updateWebsiteLead,
} from '../../lib/crmService';
import type { CrmContact, WebsiteLead } from '../../lib/crmTypes';
import { crmStyles } from './crmStyles';

interface WebsiteLeadsTabProps {
  leads: WebsiteLead[];
  loading: boolean;
  userEmail: string;
  defaultAgent: string;
  onRefreshLeads: () => void;
  onLeadConverted: (contact: CrmContact) => void;
  onOpenContact: (contactId: string) => void;
}

export default function WebsiteLeadsTab({
  leads,
  loading,
  userEmail,
  defaultAgent,
  onRefreshLeads,
  onLeadConverted,
  onOpenContact,
}: WebsiteLeadsTabProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'new' | 'contacted' | 'converted' | 'archived'>('all');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      const st = l.leadStatus || 'new';
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (!q) return true;
      const hay = `${l.name || ''} ${l.email || ''} ${l.phone || ''} ${l.pageName || ''} ${l.category || ''} ${l.propertyAddress || ''} ${l.notes || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [leads, statusFilter, search]);

  const handleStatusChange = async (lead: WebsiteLead, nextStatus: WebsiteLead['leadStatus']) => {
    setBusyId(lead.id);
    try {
      await updateWebsiteLead(lead.id, { leadStatus: nextStatus });
      onRefreshLeads();
    } finally {
      setBusyId(null);
    }
  };

  const handleConvert = async (lead: WebsiteLead) => {
    setBusyId(lead.id);
    try {
      const created = await convertLeadToContact(lead, defaultAgent, userEmail);
      onRefreshLeads();
      onLeadConverted(created);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div style={crmStyles.card}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
        <div>
          <h3 style={{ margin: 0, color: '#060A2D' }}>Website Leads Inbox ({filtered.length})</h3>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: '#64748B' }}>
            Submissions from consultation forms and calculators on insidermortgage.com.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            style={{ ...crmStyles.input, width: '240px' }}
            placeholder="Search leads…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button type="button" style={crmStyles.btnSecondary} onClick={onRefreshLeads}>
            Refresh
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
        {(['all', 'new', 'contacted', 'converted', 'archived'] as const).map((st) => (
          <button
            key={st}
            type="button"
            style={statusFilter === st ? crmStyles.pillActive : crmStyles.pill}
            onClick={() => setStatusFilter(st)}
          >
            {st.charAt(0).toUpperCase() + st.slice(1)}
          </button>
        ))}
      </div>

      {loading ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: '#64748B' }}>Loading website leads…</div>
      ) : filtered.length === 0 ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: '#64748B' }}>
          No website leads match this filter.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {filtered.map((lead) => {
            const st = lead.leadStatus || 'new';
            const expanded = expandedId === lead.id;
            return (
              <div
                key={lead.id}
                style={{
                  border: '1px solid #E2E8F0',
                  borderRadius: '10px',
                  padding: '0.9rem 1rem',
                  background: st === 'archived' ? '#F8FAFC' : '#FFFFFF',
                  opacity: st === 'archived' ? 0.7 : 1,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '1rem', color: '#060A2D' }}>
                        {lead.name || 'Unnamed Lead'}
                      </strong>
                      <span
                        style={{
                          ...crmStyles.badge,
                          background:
                            st === 'new'
                              ? '#DBEAFE'
                              : st === 'converted'
                              ? '#DCFCE7'
                              : st === 'contacted'
                              ? '#FEF3C7'
                              : '#F1F5F9',
                          color:
                            st === 'new'
                              ? '#1D4ED8'
                              : st === 'converted'
                              ? '#166534'
                              : st === 'contacted'
                              ? '#92400E'
                              : '#475569',
                        }}
                      >
                        {st}
                      </span>
                      {lead.category && <span style={crmStyles.badge}>{lead.category}</span>}
                    </div>
                    <div style={{ fontSize: '0.84rem', color: '#475569', marginTop: '0.3rem', display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                      {lead.email && <a href={`mailto:${lead.email}`}>{lead.email}</a>}
                      {lead.phone && <a href={`tel:${lead.phone}`}>{lead.phone}</a>}
                      <span>{lead.pageName || lead.source || 'Website'}</span>
                      {lead.submittedAtIso && (
                        <span>{new Date(lead.submittedAtIso).toLocaleDateString()}</span>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', flexWrap: 'wrap' }}>
                    <select
                      style={crmStyles.select}
                      value={st}
                      disabled={busyId === lead.id}
                      onChange={(e) =>
                        handleStatusChange(lead, e.target.value as WebsiteLead['leadStatus'])
                      }
                    >
                      <option value="new">New</option>
                      <option value="contacted">Contacted</option>
                      <option value="converted">Converted</option>
                      <option value="archived">Archived</option>
                    </select>

                    {lead.convertedContactId ? (
                      <button
                        type="button"
                        style={crmStyles.btnSecondary}
                        onClick={() => onOpenContact(lead.convertedContactId!)}
                      >
                        Open Contact
                      </button>
                    ) : (
                      <button
                        type="button"
                        style={crmStyles.btnPrimary}
                        disabled={busyId === lead.id}
                        onClick={() => handleConvert(lead)}
                      >
                        {busyId === lead.id ? 'Converting…' : 'Convert to Contact'}
                      </button>
                    )}

                    <button
                      type="button"
                      style={crmStyles.btnSecondary}
                      onClick={() => setExpandedId(expanded ? null : lead.id)}
                    >
                      {expanded ? 'Hide' : 'Details'}
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid #E2E8F0', fontSize: '0.84rem', color: '#334155', lineHeight: 1.6 }}>
                    {lead.preferredDay && (
                      <div>
                        <strong>Preferred Call:</strong> {lead.preferredDay}{' '}
                        {lead.preferredTime || ''}
                      </div>
                    )}
                    {lead.propertyAddress && (
                      <div>
                        <strong>Property:</strong> {lead.propertyAddress}
                      </div>
                    )}
                    {lead.referralAndNotes && (
                      <div>
                        <strong>Referral / Notes:</strong> {lead.referralAndNotes}
                      </div>
                    )}
                    {(lead.notes || lead.message) && (
                      <div style={{ whiteSpace: 'pre-wrap' }}>
                        <strong>Submission Details:</strong> {String(lead.notes || lead.message)}
                      </div>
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
