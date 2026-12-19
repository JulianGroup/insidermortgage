'use client';

import React from 'react';
import Link from 'next/link';
import AdminGuard from '../../../src/admin/AdminGuard';
import { ClientInterviewsPanel } from '../../../src/components/client-interview/ClientInterviewsPanel';
import { db } from '../../../src/lib/firebase';

export default function AdminClientInterviewsPage() {
  return (
    <AdminGuard moduleId="client-interviews">
      <div style={{ maxWidth: '72rem', margin: '0 auto', padding: '1.5rem 1.25rem 4rem' }}>
        <div style={{ marginBottom: '1rem' }}>
          <Link
            href="/admin/"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              color: 'var(--primary)',
              fontWeight: 600,
              fontSize: '0.9rem',
              textDecoration: 'none',
            }}
          >
            ← Back to Admin Portal
          </Link>
        </div>
        <ClientInterviewsPanel
          firestore={db}
          reviewBaseUrl="https://insidermortgage.com/review/"
        />
      </div>
    </AdminGuard>
  );
}
