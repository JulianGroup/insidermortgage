import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import {
  computeSsnHmac,
  createVaultKeyFile,
  decryptSsn,
  encryptSsn,
  formatSsn,
  maskSsn,
  unlockVaultKeyFile,
} from '../crmCrypto';
import {
  buildIndexEntry,
  computeAge,
  createEmptyContact,
  createEmptyHoa,
  createEmptyPerson,
  estimateCurrentLoanBalance,
  getHoaState,
  getNoteDisplayDate,
  isAge55Plus,
  normalizeAgentName,
  sortNotesNewestFirst,
} from '../crmTypes';
import { parsePointWorkbook } from '../crmPointParser';
import { buildAllEmailsCsv } from '../crmService';
import { fmtCurrency, fmtRate } from '../../admin/contacts/crmStyles';
import { getGuidesForUser, searchLocalGuides } from '../../admin/contacts/crmHelpKnowledge';

describe('crmCrypto — Zero-Knowledge AES-256-GCM SSN Vault', () => {
  it('generates a passphrase-wrapped key file, unlocks, encrypts & decrypts SSNs accurately', async () => {
    const pass = 'Correct-Horse-Battery-Staple-2026!';
    const { keyFile, unlocked } = await createVaultKeyFile(pass, 'test-v1');

    expect(keyFile.app).toBe('insider-mortgage-ssn-vault');
    expect(keyFile.cipher.alg).toBe('AES-256-GCM');
    expect(keyFile.kdf.iterations).toBe(600_000);

    // Unlock from serialized JSON (simulating reload on David's computer)
    const reloaded = await unlockVaultKeyFile(JSON.parse(JSON.stringify(keyFile)), pass);
    expect(reloaded.keyId).toBe('test-v1');

    // Encrypt the same SSN twice -> unique IVs/ciphertexts, identical HMAC
    const blob1 = await encryptSsn('123-45-6789', unlocked);
    const blob2 = await encryptSsn('123456789', reloaded);

    expect(blob1.iv).not.toBe(blob2.iv);
    expect(blob1.ct).not.toBe(blob2.ct);
    expect(blob1.hmac).toBe(blob2.hmac);
    expect(blob1.hmac).toBe(await computeSsnHmac('123-45-6789', reloaded));

    // Decrypt back to 9 digits
    const dec = await decryptSsn(blob1, reloaded);
    expect(dec).toBe('123456789');
    expect(formatSsn(dec)).toBe('123-45-6789');
    expect(maskSsn(dec)).toBe('XXX-XX-6789');

    // Wrong passphrase must fail
    await expect(unlockVaultKeyFile(keyFile, 'wrong-passphrase-1234')).rejects.toThrow(
      /Incorrect passphrase/i
    );
  }, 15_000);
});

describe('crmTypes — Agent Normalization & Age 55+', () => {
  it('assigns all /DS and /DRN LOA combinations to David Sider', () => {
    expect(normalizeAgentName('RAKESH JAIN/DS')).toBe('David Sider');
    expect(normalizeAgentName('Rakesh Jain/DS')).toBe('David Sider');
    expect(normalizeAgentName('RAKESH JAIN\\DS')).toBe('David Sider');
    expect(normalizeAgentName('MIKE DALE/DS')).toBe('David Sider');
    expect(normalizeAgentName('MIKE DALE/ds')).toBe('David Sider');
    expect(normalizeAgentName('Mike Dale/ DS')).toBe('David Sider');
    expect(normalizeAgentName('CW/DS')).toBe('David Sider');
    expect(normalizeAgentName('MD/DRN')).toBe('David Sider');
    expect(normalizeAgentName('MD/DS')).toBe('David Sider');
    expect(normalizeAgentName('RJ/DS')).toBe('David Sider');
    expect(normalizeAgentName('RK/DS')).toBe('David Sider');
    expect(normalizeAgentName('RK/DRN')).toBe('David Sider');
    expect(normalizeAgentName('DS/DRN')).toBe('David Sider');
    expect(normalizeAgentName('YF/DS')).toBe('David Sider');
    expect(normalizeAgentName('DAVID SIDER')).toBe('David Sider');
    expect(normalizeAgentName('David Sterling Sider')).toBe('David Sider');
  });

  it('normalizes Rakesh Jain and other historical LO variants cleanly', () => {
    expect(normalizeAgentName('Rakesh Kumar Jain')).toBe('Rakesh Jain');
    expect(normalizeAgentName('RAKESH JAIN')).toBe('Rakesh Jain');
    expect(normalizeAgentName('Rakesh K Jain')).toBe('Rakesh Jain');
    expect(normalizeAgentName('Chris Wood / RJ')).toBe('Rakesh Jain');
    expect(normalizeAgentName('Michael David Dale')).toBe('Mike Dale');
    expect(normalizeAgentName('MIKE DALE')).toBe('Mike Dale');
    expect(normalizeAgentName('Yale Richard Fowler')).toBe('Yale Fowler');
    expect(normalizeAgentName('RON KAUFMAN')).toBe('Ron Kaufmann');
    expect(normalizeAgentName('')).toBe('Unassigned');
  });

  it('accurately computes age and 55+ Reverse HELOC eligibility', () => {
    const ref = new Date('2026-12-22T12:00:00Z');
    expect(computeAge('1970-06-15', ref)).toBe(56);
    expect(isAge55Plus('1970-06-15', ref)).toBe(true);
    expect(computeAge('1980-01-01', ref)).toBe(46);
    expect(isAge55Plus('1980-01-01', ref)).toBe(false);
  });

  it('distinguishes Unknown, Confirmed No HOA, and Has HOA states', () => {
    const empty = createEmptyHoa();
    expect(getHoaState(empty)).toBe('unknown');
    expect(getHoaState({ ...empty, noHoa: true })).toBe('no_hoa');
    expect(getHoaState({ ...empty, name: 'Rancho Bernardo HOA' })).toBe('has_hoa');
    expect(getHoaState({ ...empty, monthlyDues: 275 })).toBe('has_hoa');
  });

  it('formats mortgage numbers with commas and percentages to x.xxx%', () => {
    expect(fmtCurrency(1825000)).toBe('$1,825,000');
    expect(fmtCurrency(976040)).toBe('$976,040');
    expect(fmtRate(7)).toBe('7.000%');
    expect(fmtRate(7.25)).toBe('7.250%');
    expect(fmtRate(7.374)).toBe('7.374%');
    expect(fmtRate(53.48)).toBe('53.480%');
  });

  it('sorts back-dated notes chronologically newest-first', () => {
    const notes = sortNotesNewestFirst([
      {
        id: 'n1',
        text: 'Backdated 2022 call',
        noteDate: '2022-05-10',
        authorEmail: 'rjain@insidermtg.com',
        authorName: 'Rakesh',
        createdAt: '2026-12-23T19:00:00.000Z',
      },
      {
        id: 'n2',
        text: 'Recent 2026 call',
        noteDate: '2026-12-20',
        authorEmail: 'dsider@insidermtg.com',
        authorName: 'David',
        createdAt: '2026-12-20T12:00:00.000Z',
      },
      {
        id: 'n3',
        text: 'Legacy note without noteDate',
        authorEmail: 'rjain@insidermtg.com',
        authorName: 'Rakesh',
        createdAt: '2024-08-15T10:00:00.000Z',
      },
    ]);
    expect(notes.map((n) => n.id)).toEqual(['n2', 'n3', 'n1']);
    expect(getNoteDisplayDate(notes[1])).toBe('2024-08-15');
  });

  it('allows authorized Staff to unlock SSNs while keeping Point import & Bulk Cleanup Owner-only', () => {
    const ownerGuides = getGuidesForUser(true);
    const staffGuides = getGuidesForUser(false);
    expect(ownerGuides.some((g) => g.ownerOnly)).toBe(true);
    expect(staffGuides.some((g) => g.ownerOnly)).toBe(false);

    // Authorized Staff CAN unlock SSNs
    const staffSsn = searchLocalGuides('How do I unlock the SSN vault?', false, true);
    expect(staffSsn.actions.some((a) => a.id === 'open_ssn_vault')).toBe(true);

    // Bulk Cleanup / Point Import remain Owner-only
    const staffBulk = searchLocalGuides('How do I run Bulk Cleanup mass archive?', false, false);
    expect(staffBulk.answer.toLowerCase()).toContain('owner');
    expect(staffBulk.actions).toEqual([]);

    const ownerBulk = searchLocalGuides('How do I run Bulk Cleanup mass archive?', true, false);
    expect(ownerBulk.actions.some((a) => a.id === 'open_cleanup_tab')).toBe(true);

    // CSV export question matches the CSV export guide accurately
    const csvRes = searchLocalGuides('can I export a list of names and email address in a csv format', true, false);
    expect(csvRes.answer.toLowerCase()).toContain('export csv');
    expect(csvRes.actions.some((a) => a.id === 'export_csv')).toBe(true);
  });
});

describe('crmPointParser — Household Grouping, Maiden Names, Unfunded & Active Loans', () => {
  it('groups couples across maiden name changes, LOA agent attribution, and unfunded rows', async () => {
    const sampleRows = [
      {
        Filename: 'Smith, John (1)',
        Agent: 'RAKESH JAIN/DS',
        'Borrower First Name': 'John',
        'Borrower Last Name': 'Smith',
        'Borrower SSN': '111-22-3333',
        'Borrower DOB': '05/05/1965',
        'Borrower Email': 'cell 858-555-0101',
        'Present Address': '100 Main St',
        'Present Address City': 'San Diego',
        'Present Address State': 'CA',
        'Present Address Zip Code': '92130',
        'Co-Borrower First Name': 'Jane',
        'Co-Borrower Last Name': 'Doe',
        'Co-Borrower SSN': '444-55-6666',
        'Subject Property Address': '100 Main St',
        'Subject Property City': 'San Diego',
        'Subject Property State': 'CA',
        'Subject Property Zip Code': '92130',
        'Loan Amount': 500000,
        Rate: 6.5,
        Program: '30 Year Fix Conforming',
        'A/V Value': 750000,
        LTV: 66.67,
        'Fund Date': '4/15/2010 7:00',
        'Impounds (y/n)': 'X',
      },
      {
        Filename: 'Smith, John (2)',
        Agent: 'Rakesh Kumar Jain',
        'Borrower First Name': 'John',
        'Borrower Last Name': 'Smith',
        'Borrower SSN': '111-22-3333',
        'Borrower DOB': '05/05/1965',
        'Borrower Email': 'john.smith@example.com',
        'Co-Borrower First Name': 'Jane',
        'Co-Borrower Last Name': 'Smith',
        'Co-Borrower SSN': '444-55-6666',
        'Subject Property Address': '100 Main Street',
        'Subject Property City': 'San Diego',
        'Subject Property State': 'CA',
        'Subject Property Zip Code': '92130',
        'Loan Amount': 480000,
        Rate: 3.75,
        Program: '30 Year Fix Conforming',
        'A/V Value': 900000,
        'Fund Date': '6/1/2020 7:00',
      },
      {
        Filename: 'Smith, John (Cancelled)',
        Agent: 'Rakesh Kumar Jain',
        'Borrower First Name': 'John',
        'Borrower Last Name': 'Smith',
        'Borrower SSN': '111-22-3333',
        'Subject Property Address': '100 Main St',
        'Subject Property City': 'San Diego',
        'Subject Property State': 'CA',
        'Subject Property Zip Code': '92130',
        'Loan Amount': 520000,
        Rate: 7.25,
        Program: 'HELOC: P+0 (Chase)',
        'Fund Date': '',
        'Application Date': '2/1/2024 8:00',
      },
    ];

    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data');
    const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

    const { unlocked } = await createVaultKeyFile('UnitTest-Passphrase-999!', 'ut-v1');
    const result = await parsePointWorkbook(buf, unlocked);

    expect(result.contacts).toHaveLength(1);
    const hh = result.contacts[0];
    expect(hh.displayName).toBe('John & Jane Smith');
    expect(hh.members).toHaveLength(2);
    expect(hh.properties).toHaveLength(1);
    expect(hh.transactions).toHaveLength(3);

    // Check maiden name capture on Jane
    const jane = hh.members.find((m) => m.firstName === 'Jane')!;
    expect(jane.formerNames).toContain('Jane Doe');

    // Check phone-in-email cleanup on John & nickname indexing
    const john = hh.members.find((m) => m.firstName === 'John')!;
    john.nickname = 'Johnny';
    expect(john.phones).toContain('858-555-0101');
    expect(john.emails).toContain('john.smith@example.com');

    // Check SSNs encrypted (and decryptable!)
    expect(john.ssnVault?.alg).toBe('AES-256-GCM');
    expect(await decryptSsn(john.ssnVault!, unlocked)).toBe('111223333');

    // Check agent attribution on oldest loan (`RAKESH JAIN/DS` -> David Sider)
    const oldLoan = hh.transactions.find((t) => t.sourceFilename === 'Smith, John (1)')!;
    expect(oldLoan.agent).toBe('David Sider');
    expect(oldLoan.isActiveLoan).toBe(false);

    // Most recent funded loan is active; cancelled row is unfunded_cancelled
    const newestFunded = hh.transactions.find((t) => t.sourceFilename === 'Smith, John (2)')!;
    expect(newestFunded.isActiveLoan).toBe(true);
    expect(newestFunded.agent).toBe('Rakesh Jain');

    const cancelled = hh.transactions.find((t) => t.sourceFilename === 'Smith, John (Cancelled)')!;
    expect(cancelled.status).toBe('unfunded_cancelled');
    expect(cancelled.isActiveLoan).toBe(false);

    // Index entry reflects active rate 3.75% (not 7.25% cancelled or 6.5% paid-off) and includes nickname
    const idx = buildIndexEntry(hh);
    expect(idx.memberNames).toContain('Johnny Smith');
    expect(idx.fundedCount).toBe(2);
    expect(idx.outsideLoanCount).toBeUndefined();
    expect(idx.unfundedCount).toBe(1);
    expect(idx.maxActiveRate).toBe(3.75);

    // Adding an active Outside Lender loan (held elsewhere) should feed Rate Watch & ARM/HELOC
    // without inflating Insider Mortgage's fundedCount
    hh.transactions.push({
      id: 'tx_outside_1',
      sourceFilename: 'Outside Lender',
      status: 'outside_lender',
      agent: 'Outside Lender',
      agentRaw: 'Outside Lender',
      propertyId: 'prop_primary_other',
      propertyAddress: '200 Oak Ave, San Diego, CA, 92130',
      lender: 'Chase',
      loanAmount: 950000,
      rate: 7.125,
      program: '7/6 SOFR ARM',
      loanCategory: 'ARM',
      piPayment: 6400,
      appraisedValue: 1400000,
      ltv: 67.86,
      fundDate: '2025-11-15',
      applicationDate: '',
      impounds: false,
      borrowerNames: hh.displayName,
      isActiveLoan: true,
      notes: 'Refinanced primary elsewhere',
    });

    const idxWithOutside = buildIndexEntry(hh);
    expect(idxWithOutside.fundedCount).toBe(2);
    expect(idxWithOutside.outsideLoanCount).toBe(1);
    expect(idxWithOutside.unfundedCount).toBe(1);
    expect(idxWithOutside.maxActiveRate).toBe(7.125);
    expect(idxWithOutside.hasActiveArmOrHeloc).toBe(true);
  }, 15_000);

  it('estimates current balance from P&I (amortizing & I/O), fallback term, and skips HELOCs', () => {
    const refDate = new Date(2026, 11, 25); // Dec 25, 2026

    // 1. Exact 30-yr amortizing 5yr ARM from P&I ($980k @ 2.500%, P&I $3,872, funded 2022-07-13)
    const armEst = estimateCurrentLoanBalance(
      {
        status: 'outside_lender',
        isActiveLoan: true,
        loanCategory: 'ARM',
        loanAmount: 980_000,
        rate: 2.5,
        piPayment: 3872,
        fundDate: '2022-07-13',
        program: '5yr ARM',
      },
      refDate
    );
    expect(armEst).not.toBeNull();
    expect(armEst!.paymentsMade).toBe(52);
    expect(armEst!.firstPaymentDate).toBe('2022-09-01');
    expect(armEst!.method).toBe('from_pi');
    expect(armEst!.scheduleLabel).toBe('30-yr schedule');
    expect(armEst!.armResetPassed).toBe(false);
    expect(armEst!.balance).toBeGreaterThan(878_000);
    expect(armEst!.balance).toBeLessThan(881_000);

    // 2. Interest-Only auto-detected when P&I matches monthly interest ($2,042)
    const ioEst = estimateCurrentLoanBalance(
      {
        status: 'outside_lender',
        isActiveLoan: true,
        loanCategory: 'Fixed',
        loanAmount: 980_000,
        rate: 2.5,
        piPayment: 2042,
        fundDate: '2022-07-13',
        program: '30 yr I/O',
      },
      refDate
    );
    expect(ioEst?.method).toBe('interest_only');
    expect(ioEst?.balance).toBe(980_000);

    // 3. Blank P&I falls back to program term (15-yr Fixed)
    const fifteenEst = estimateCurrentLoanBalance(
      {
        status: 'funded',
        isActiveLoan: true,
        loanCategory: 'Fixed',
        loanAmount: 500_000,
        rate: 3.0,
        piPayment: null,
        fundDate: '2021-10-15',
        program: '15 Year Fix Conforming',
      },
      refDate
    );
    expect(fifteenEst?.method).toBe('assumed_term');
    expect(fifteenEst?.scheduleLabel).toBe('15-yr est.');
    expect(fifteenEst!.balance).toBeLessThan(375_000);

    // 4. ARM past initial 5-yr fixed period flags armResetPassed
    const oldArm = estimateCurrentLoanBalance(
      {
        status: 'outside_lender',
        isActiveLoan: true,
        loanCategory: 'ARM',
        loanAmount: 600_000,
        rate: 3.25,
        piPayment: null,
        fundDate: '2020-01-15',
        program: '5/1 ARM',
      },
      refDate
    );
    expect(oldArm?.armResetPassed).toBe(true);
    expect(oldArm?.scheduleLabel).toBe('30-yr est.');

    // 5. HELOC & inactive loans return null
    expect(
      estimateCurrentLoanBalance(
        {
          status: 'funded',
          isActiveLoan: true,
          loanCategory: 'HELOC',
          loanAmount: 200_000,
          rate: 8.5,
          piPayment: 1417,
          fundDate: '2024-01-10',
          program: 'HELOC',
        },
        refDate
      )
    ).toBeNull();

    expect(
      estimateCurrentLoanBalance(
        {
          status: 'funded',
          isActiveLoan: false,
          loanCategory: 'Fixed',
          loanAmount: 500_000,
          rate: 4.0,
          piPayment: 2387,
          fundDate: '2018-05-01',
          program: '30 Year Fixed',
        },
        refDate
      )
    ).toBeNull();
  });

  it('exports 3-column All Emails CSV with nickname, multi-email rows, shared couple names, and includes people without email', () => {
    const couple = createEmptyContact('Rakesh Jain', 'test@insidermtg.com');
    couple.status = 'active';
    couple.members = [
      {
        ...createEmptyPerson('primary'),
        firstName: 'Anthony',
        nickname: 'Tony',
        lastName: 'Smith',
        emails: ['tony.work@example.com', 'tony.personal@example.com', 'not-an-email'],
      },
      {
        ...createEmptyPerson('co_borrower'),
        firstName: 'Mary',
        lastName: 'Smith',
        emails: ['mary@example.com'],
      },
    ];

    // Archived household with a shared couple email + extended family members (1 with email, 1 without)
    const sharedHh = createEmptyContact('David Sider', 'test@insidermtg.com');
    sharedHh.status = 'archived';
    sharedHh.members = [
      {
        ...createEmptyPerson('primary'),
        firstName: 'John',
        lastName: 'Jones',
        emails: ['JonesFamily@Example.com'],
      },
      {
        ...createEmptyPerson('co_borrower'),
        firstName: 'Mary',
        lastName: 'Jones',
        emails: ['jonesfamily@example.com'],
      },
    ];
    sharedHh.extendedFamily = [
      {
        id: 'ext_1',
        name: 'Sam',
        relationship: 'Son',
        dob: '',
        phone: '',
        email: 'sam.jones@example.com',
        notes: '',
      },
      {
        id: 'ext_2',
        name: 'NoEmail Kid',
        relationship: 'Daughter',
        dob: '',
        phone: '',
        email: 'none',
        notes: '',
      },
    ];

    // Vendor with no valid email (should still be included with blank Email Address)
    const vendorNoEmail = createEmptyContact('Rakesh Jain', 'test@insidermtg.com');
    vendorNoEmail.roles = ['real_estate_agent'];
    vendorNoEmail.members = [
      {
        ...createEmptyPerson('primary'),
        firstName: 'Bob',
        lastName: 'Broker',
        emails: ['call 858-555-1212', ''],
      },
    ];

    const res = buildAllEmailsCsv([couple, sharedHh, vendorNoEmail]);
    const lines = res.csv.split('\r\n');

    expect(lines[0]).toBe('Email Address,First Name,Last Name');
    expect(res.rowCount).toBe(7);
    expect(res.noEmailRowCount).toBe(2);
    expect(res.sharedEmailCount).toBe(1);
    expect(lines).toContain('jonesfamily@example.com,John and Mary,Jones');
    expect(lines).toContain('sam.jones@example.com,Sam,Jones');
    expect(lines).toContain('tony.work@example.com,Tony,Smith');
    expect(lines).toContain('tony.personal@example.com,Tony,Smith');
    expect(lines).toContain('mary@example.com,Mary,Smith');
    expect(lines).toContain(',Bob,Broker');
    expect(lines).toContain(',NoEmail,Kid');
    expect(res.csv).not.toContain('Anthony');
  });
});
