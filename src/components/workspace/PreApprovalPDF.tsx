'use client';

import React from 'react';
import { Document, Page, Text, View, StyleSheet, Image } from '@react-pdf/renderer';
import type { LoanProgramTerms, WorkspaceProperty } from '../../../lib/homebuyer-types';
import { calculatePropertyPitia, DEFAULT_PREAPPROVAL_CONDITIONS } from '../../../lib/homebuyer-engine';

const styles = StyleSheet.create({
  page: {
    paddingTop: 30,
    paddingBottom: 60,
    paddingLeft: 40,
    paddingRight: 40,
    fontFamily: 'Helvetica',
    fontSize: 10,
    color: '#000000',
    lineHeight: 1.35,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 20,
  },
  orangeFlag: {
    backgroundColor: '#f97316',
    padding: 14,
    borderRadius: 8,
    width: 220,
    alignItems: 'center',
  },
  orangeFlagText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  orangeFlagSubText: {
    color: '#ffffff',
    fontSize: 11,
  },
  date: {
    marginBottom: 10,
  },
  infoBlock: {
    marginBottom: 10,
  },
  paragraph: {
    marginBottom: 10,
    textAlign: 'justify',
  },
  list: {
    marginLeft: 20,
    marginBottom: 10,
  },
  listItem: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  bullet: {
    width: 15,
  },
  listItemText: {
    flex: 1,
  },
  signOff: {
    marginTop: 5,
    marginBottom: 15,
  },
  signatureSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  repColumn: {
    width: '31%',
  },
  badgesColumn: {
    width: '32%',
    alignItems: 'flex-end',
    justifyContent: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  repName: {
    fontWeight: 'bold',
    fontSize: 10,
    marginTop: 5,
  },
  repContact: {
    fontSize: 9,
    color: '#2563eb',
    textDecoration: 'underline',
  },
  repDetail: {
    fontSize: 9,
  },
  footer: {
    position: 'absolute',
    bottom: 18,
    left: 40,
    right: 40,
    textAlign: 'center',
    fontSize: 7,
    color: '#1e293b',
    alignItems: 'center',
  },
});

export interface PreApprovalPDFProps {
  borrowerNames: string;
  property: Pick<
    WorkspaceProperty,
    'address' | 'city' | 'state' | 'zip' | 'purchasePrice' | 'hoaDues' | 'propertyTaxRate' | 'melloRoosMonthly' | 'annualInsurance'
  >;
  program: LoanProgramTerms;
  includeOrangeFlag?: boolean;
  contingencyDays?: number;
  closingDays?: number;
  customConditions?: string[];
  includeAssetsSentence?: boolean;
  assetsAmount?: number;
  expirationDate?: string;
}

export const PreApprovalPDF = ({
  borrowerNames,
  property,
  program,
  includeOrangeFlag,
  contingencyDays = 15,
  closingDays = 25,
  customConditions,
  includeAssetsSentence,
  assetsAmount,
  expirationDate,
}: PreApprovalPDFProps) => {
  const fullAddress = [property.address, property.city, property.state, property.zip]
    .filter((s) => Boolean(s && s.trim()))
    .join(', ');
  const isTbd = !property.address || property.address.trim().toLowerCase() === 'tbd';
  const pitia = calculatePropertyPitia(property, program);
  const ltv = Math.round(pitia.ltv);
  const approvalType =
    program.loanType === 'FHA' ? 'automated FHA approval' : 'automated underwriting approval';
  const conditionsToRender =
    customConditions && customConditions.length > 0 ? customConditions : DEFAULT_PREAPPROVAL_CONDITIONS;

  return (
    <Document>
      <Page size="LETTER" style={styles.page}>
        {/* Header */}
        <View style={styles.headerRow}>
          <View>
            <Image src="/preapproval/c2-logo.png" style={{ width: 220, marginBottom: 10 }} />
          </View>
          <View style={{ alignItems: 'flex-end', justifyContent: 'center' }}>
            <View style={{ alignItems: 'center' }}>
              <Image src="/preapproval/Quote-C2-number1.png" style={{ width: 220, marginBottom: 5 }} />
              <Text style={{ color: '#0070C0', fontSize: 20, fontWeight: 'bold', letterSpacing: 1 }}>
                TEAM INSIDER
              </Text>
            </View>
          </View>
        </View>

        {includeOrangeFlag && (
          <View style={[styles.orangeFlag, { position: 'absolute', top: 125, right: 40 }]}>
            <Text style={styles.orangeFlagText}>Qualified for:</Text>
            <Text style={styles.orangeFlagSubText}>{contingencyDays}-day loan contingency</Text>
            <Text style={styles.orangeFlagSubText}>{closingDays}-day closing</Text>
          </View>
        )}

        {/* Date */}
        <Text style={styles.date}>
          {new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
        </Text>

        {/* Borrower & Property Info */}
        <View style={styles.infoBlock}>
          <Text style={{ marginBottom: 10 }}>To Whom It May Concern;</Text>
          <Text>Borrowers: {borrowerNames}</Text>
          <Text>Property: {isTbd ? 'TBD' : fullAddress}</Text>
          <Text style={{ marginTop: 10 }}>
            Loan Type: {program.loanType} Financing ({program.label})
          </Text>
          {expirationDate ? <Text>Valid Through: {expirationDate}</Text> : null}
        </View>

        {/* Paragraph 1 */}
        <Text style={styles.paragraph}>
          The above-mentioned buyer(s) have been pre-approved to purchase a primary residence with the
          conditions outlined below. This approval is based on a completed Uniform Residential Loan
          Application and verification of income and credit as well as having received an{' '}
          {approvalType} and initial underwrite.
        </Text>

        {/* Paragraph 2 */}
        <Text style={styles.paragraph}>
          This loan approval is based on a purchase price of ${Math.round(property.purchasePrice).toLocaleString()} and
          a loan amount of ${Math.round(pitia.finalLoanAmount).toLocaleString()} for a {ltv}% LTV (Loan to
          Value). Current approval is for a {Math.round(program.loanTermMonths / 12)} Year Fixed Rate mortgage.
          {includeAssetsSentence && assetsAmount !== undefined
            ? ` Assets / Reserves of $${Math.round(assetsAmount).toLocaleString()} have been verified.`
            : ''}
        </Text>

        {/* Conditions */}
        <Text style={{ marginBottom: 5 }}>Conditions prior to loan documents are:</Text>
        <View style={styles.list}>
          {conditionsToRender.map((cond, idx) => (
            <View style={styles.listItem} key={idx}>
              <Text style={styles.bullet}>{idx + 1}.</Text>
              <Text style={styles.listItemText}>{cond}</Text>
            </View>
          ))}
        </View>

        {/* Closing Paragraphs */}
        <Text style={styles.paragraph}>
          Funding conditions also apply, but are technical in nature such as termite clearance if
          needed, proof of insurance, executed loan documents, re-verification of employment, etc.
          Credit documentation may be provided as part of our approval process. We will need to be
          informed of any material changes in the terms of the purchase transaction.
        </Text>

        <Text style={styles.paragraph}>
          Please do not hesitate to contact us. We look forward to a smooth and successful
          transaction.
        </Text>

        <View style={styles.signOff}>
          <Text>Thank you,</Text>
        </View>

        {/* Signatures & Badges */}
        <View style={styles.signatureSection}>
          <View style={styles.repColumn}>
            <Image src="/preapproval/rakesh-sig.jpg" style={{ width: 100, height: 35, marginBottom: 5 }} />
            <Text style={styles.repName}>Rakesh Jain</Text>
            <Text style={styles.repContact}>RJain@InsiderMtg.com</Text>
            <Text style={styles.repDetail}>858-848-5653</Text>
            <Text style={styles.repDetail}>CA DRE # 01336748</Text>
            <Text style={styles.repDetail}>NMLS #240594</Text>
          </View>

          <View style={styles.repColumn}>
            <Image src="/preapproval/david-sig.jpg" style={{ width: 70, height: 35, marginBottom: 5 }} />
            <Text style={styles.repName}>David Sider</Text>
            <Text style={styles.repContact}>DSider@InsiderMtg.com</Text>
            <Text style={styles.repDetail}>858-876-5363</Text>
            <Text style={styles.repDetail}>CA DRE # 01193796</Text>
            <Text style={styles.repDetail}>NMLS #254108</Text>
          </View>

          <View style={styles.badgesColumn}>
            <Image src="/preapproval/Badge-C2Top10.jpg" style={{ width: 58, height: 58, objectFit: 'contain' }} />
            <Image src="/preapproval/Badge-Scotsman2022.jpg" style={{ width: 58, height: 58, objectFit: 'contain' }} />
            <Image src="/preapproval/Badge-Scotsman2024.jpg" style={{ width: 58, height: 58, objectFit: 'contain' }} />
            <Image
              src="/preapproval/Badge-UWM2023FastestCloser.png"
              style={{ width: 58, height: 58, objectFit: 'contain' }}
            />
          </View>
        </View>

        {/* Footer */}
        <View style={styles.footer}>
          <Text>
            C2 Financial Corporation dba Insider Mortgage | CA DRE Broker # 01821025 | NMLS # 135622 | AZ BK-2009362 | FL MLD2635 | UT 13748829 | WA MB135622
          </Text>
          <Text>12230 El Camino Real #100, San Diego, CA 92130</Text>
        </View>
      </Page>
    </Document>
  );
};
