<?php
/**
 * Native DreamHost Branded HTML Scenario Emailer for insidermortgage.com
 *
 * Dispatches Blended Rate & Consolidation HTML reports to the user,
 * optional extra recipients, and optionally dsrj@insidermtg.com.
 * Uses authenticated SSL SMTP via smtp.dreamhost.com:465, and automatically
 * falls back to native PHP mail() with -fnoreply@insidermortgage.com.
 */

header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['status' => 'error', 'message' => 'Method not allowed']);
    exit;
}

$raw = file_get_contents('php://input');
$data = json_decode($raw, true);

if (!is_array($data)) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => 'Invalid JSON payload']);
    exit;
}

// Honeypot check: silently succeed for bots
if (!empty($data['website'])) {
    echo json_encode(['status' => 'success']);
    exit;
}

// Basic per-IP rate limiting (max 10 requests per 10 minutes)
$clientIp = preg_replace('/[^a-fA-F0-9\.\:]/', '_', (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown'));
$rateFile = sys_get_temp_dir() . '/im_wa_email_' . md5($clientIp) . '.json';
$now = time();
$window = 600;
$maxRequests = 10;
$timestamps = [];
if (is_readable($rateFile)) {
    $decoded = json_decode((string)file_get_contents($rateFile), true);
    if (is_array($decoded)) {
        $timestamps = array_values(array_filter($decoded, function ($ts) use ($now, $window) {
            return is_int($ts) && ($now - $ts) < $window;
        }));
    }
}
if (count($timestamps) >= $maxRequests) {
    http_response_code(429);
    echo json_encode(['status' => 'error', 'message' => 'Too many email requests. Please wait a few minutes and try again.']);
    exit;
}
$timestamps[] = $now;
@file_put_contents($rateFile, json_encode($timestamps));

function clean_text($val) {
    return trim(str_replace(["\r", "\n"], ' ', (string)$val));
}

function esc($val) {
    return htmlspecialchars((string)$val, ENT_QUOTES, 'UTF-8');
}

function fmt_currency($val) {
    $num = (float)$val;
    if ($num < 0) {
        return '-$' . number_format(abs($num), 0);
    }
    return '$' . number_format($num, 0);
}

$senderEmail = filter_var(clean_text($data['senderEmail'] ?? ''), FILTER_VALIDATE_EMAIL);
if (!$senderEmail) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => 'Please enter a valid email address.']);
    exit;
}

$recipients = [$senderEmail];

if (!empty($data['otherEmails']) && is_array($data['otherEmails'])) {
    foreach ($data['otherEmails'] as $rawOther) {
        $cleaned = clean_text($rawOther);
        if ($cleaned === '') continue;
        $validOther = filter_var($cleaned, FILTER_VALIDATE_EMAIL);
        if (!$validOther) {
            http_response_code(400);
            echo json_encode(['status' => 'error', 'message' => "Invalid recipient email: {$cleaned}"]);
            exit;
        }
        $recipients[] = $validOther;
    }
}

$shareWithTeam = !empty($data['shareWithTeam']);
if ($shareWithTeam) {
    $recipients[] = 'dsrj@insidermtg.com';
}

// Deduplicate (case-insensitive) and cap at 5 recipients
$uniqueMap = [];
foreach ($recipients as $rcpt) {
    $key = strtolower($rcpt);
    if (!isset($uniqueMap[$key])) {
        $uniqueMap[$key] = $rcpt;
    }
}
$finalRecipients = array_values($uniqueMap);

if (count($finalRecipients) > 5) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => 'Maximum of 5 recipients per email.']);
    exit;
}

$preparedFor = clean_text($data['preparedFor'] ?? '');
$note = trim((string)($data['note'] ?? ''));
if (strlen($note) > 1000) {
    $note = substr($note, 0, 1000);
}

$rawShareUrl = trim((string)($data['shareUrl'] ?? ''));
$fallbackUrl = 'https://insidermortgage.com/geek-out/weighted-average/';
$shareUrl = (strpos($rawShareUrl, 'https://insidermortgage.com/') === 0) ? $rawShareUrl : $fallbackUrl;
$scheduleUrl = 'https://insidermortgage.com/#contact';

$rows = is_array($data['rows'] ?? null) ? array_slice($data['rows'], 0, 10) : [];
$rawLoanType = $data['loanType'] ?? 'heloc';
$loanType = in_array($rawLoanType, ['heloc', 'fixed', 'fixed-1st'], true) ? $rawLoanType : 'heloc';
if ($loanType === 'fixed') {
    $loanTypeLabel = 'Fixed 2nd (30-Yr Amort P&amp;I)';
    $loanBadgeText = 'Fixed 2nd';
} elseif ($loanType === 'fixed-1st') {
    $loanTypeLabel = 'Fixed 1st (30-Yr Amort P&amp;I)';
    $loanBadgeText = 'Fixed 1st';
} else {
    $loanTypeLabel = 'HELOC 2nd (Interest-Only)';
    $loanBadgeText = 'HELOC Payoff';
}
$helocRate = (float)($data['helocRate'] ?? 0);
$totals = is_array($data['totals'] ?? null) ? $data['totals'] : [];

$totalPayment = (float)($totals['totalPayment'] ?? 0);
$weightedAvgRate = (float)($totals['weightedAverageRate'] ?? 0);
$totalBalance = (float)($totals['totalBalance'] ?? 0);
$payoffPayment = (float)($totals['payoffPayment'] ?? 0);
$payoffWeightedRate = (float)($totals['payoffWeightedAverageRate'] ?? 0);
$helocBalance = (float)($totals['helocBalance'] ?? 0);
$helocPayment = (float)($totals['helocPayment'] ?? 0);
$newTotalPayment = (float)($totals['newTotalPayment'] ?? 0);
$newWeightedRate = (float)($totals['newWeightedAverageRate'] ?? 0);
$monthlySavings = $totalPayment - $newTotalPayment;
$annualSavings = $monthlySavings * 12;
$rateDrop = $weightedAvgRate - $newWeightedRate;
$unchangedPayment = max(0, $totalPayment - $payoffPayment);
$helocRateStr = number_format($helocRate, 3);

// Client-facing header subtitle (hides internal scenario filename)
date_default_timezone_set('America/Los_Angeles');
$preparedDate = date('F j, Y');
$headerSubtitle = ($preparedFor !== '')
    ? 'Prepared for ' . esc($preparedFor) . ' &middot; ' . $preparedDate
    : 'Prepared ' . $preparedDate;

// High-converting subject line & hidden preheader
if ($helocBalance > 0 && $monthlySavings > 0) {
    $subject = ($preparedFor !== '')
        ? "Blended Rate Estimate for {$preparedFor}: Save " . fmt_currency($monthlySavings) . "/mo with Consolidation"
        : "Your Blended Rate Estimate: Save " . fmt_currency($monthlySavings) . "/mo (" . fmt_currency($annualSavings) . "/yr)";
    $preheaderText = "Lower your monthly payments by " . fmt_currency($monthlySavings) . "/mo (" . fmt_currency($annualSavings) . "/yr) — view your full debt breakdown and interactive calculator.";
} else {
    $subject = ($preparedFor !== '')
        ? "Blended Rate Summary for {$preparedFor}: " . number_format($weightedAvgRate, 3) . "% Blended Rate"
        : "Your Blended Rate Summary: " . number_format($weightedAvgRate, 3) . "% Across " . fmt_currency($totalBalance);
    $preheaderText = "Total balance " . fmt_currency($totalBalance) . " at " . number_format($weightedAvgRate, 3) . "% blended rate (" . fmt_currency($totalPayment) . "/mo) — open to model HELOC or Fixed 2nd options.";
}

// Identify sharing LO for footer & Reply-To (always routes replies to a live LO inbox, never noreply@)
$senderLower = strtolower($senderEmail);
if ($senderLower === 'rjain@insidermtg.com') {
    $loFooterHtml = "<strong style=\"color:#060A2D;\">Rakesh Jain</strong> &middot; Licensed Loan Officer (NMLS #240594 &middot; CA DRE #01336748)<br/>"
        . "Direct: <a href=\"tel:+18588485653\" style=\"color:#0468E9;text-decoration:none;\">(858) 848-5653</a> &middot; "
        . "<a href=\"mailto:Rjain@insidermtg.com\" style=\"color:#0468E9;text-decoration:underline;\">Rjain@insidermtg.com</a>";
    $replyTo = 'Rjain@insidermtg.com';
} elseif (strpos($senderLower, 'dsider@') === 0 || strpos($senderLower, 'david@') === 0) {
    $loFooterHtml = "<strong style=\"color:#060A2D;\">David Sider</strong> &middot; Managing Partner (NMLS #254108 &middot; CA DRE #01193796)<br/>"
        . "Direct: <a href=\"tel:+18588485653\" style=\"color:#0468E9;text-decoration:none;\">(858) 848-5653</a> &middot; "
        . "<a href=\"mailto:" . esc($senderEmail) . "\" style=\"color:#0468E9;text-decoration:underline;\">" . esc($senderEmail) . "</a>";
    $replyTo = $senderEmail;
} else {
    $loFooterHtml = "<strong style=\"color:#060A2D;\">David Sider</strong> (NMLS #254108 &middot; CA DRE #01193796) &amp; "
        . "<strong style=\"color:#060A2D;\">Rakesh Jain</strong> (NMLS #240594 &middot; CA DRE #01336748)<br/>"
        . "Direct: <a href=\"tel:+18588485653\" style=\"color:#0468E9;text-decoration:none;\">(858) 848-5653</a> &middot; "
        . "<a href=\"mailto:DSRJ@insidermtg.com\" style=\"color:#0468E9;text-decoration:underline;\">DSRJ@insidermtg.com</a>";
    $replyTo = (substr($senderLower, -15) === '@insidermtg.com') ? $senderEmail : 'DSRJ@insidermtg.com';
}

$fontStack = "font-family:Arial,Helvetica,sans-serif;";

$noteHtml = '';
if ($note !== '') {
    $safeNote = nl2br(esc($note));
    $noteHtml = "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"border-collapse:collapse;\">"
        . "<tr><td bgcolor=\"#EFF6FF\" style=\"padding:12px 14px;background-color:#EFF6FF;border-left:4px solid #0468E9;{$fontStack}font-size:13px;line-height:1.5;color:#1E293B;\">"
        . "<div style=\"{$fontStack}font-size:11px;font-weight:bold;letter-spacing:0.6px;text-transform:uppercase;color:#060A2D;margin-bottom:4px;\">Personal Note</div>"
        . "{$safeNote}"
        . "</td></tr>"
        . "<tr><td height=\"18\" bgcolor=\"#FFFFFF\" style=\"background-color:#FFFFFF;font-size:0;line-height:0;\">&nbsp;</td></tr>"
        . "</table>";
}

// Build Debt Table Rows HTML (explicit font, nowrap on numbers, subtle alternating shading)
$validRows = [];
foreach ($rows as $idx => $r) {
    if (!is_array($r)) continue;
    $bal = (float)($r['balance'] ?? 0);
    $pmt = (float)($r['payment'] ?? 0);
    $rate = (float)($r['rate'] ?? 0);
    $desc = clean_text($r['description'] ?? '');
    if ($desc === '' && $bal <= 0 && $pmt <= 0) continue;
    if ($desc === '') $desc = 'Debt ' . ($idx + 1);
    $validRows[] = [
        'desc' => $desc,
        'bal' => $bal,
        'pmt' => $pmt,
        'rate' => $rate,
        'payoff' => !empty($r['payoff']),
    ];
}

$debtRowsHtml = '';
$totalValidRows = count($validRows);
foreach ($validRows as $i => $r) {
    $isPayoff = $r['payoff'];
    $rowBg = $isPayoff ? '#FEF2F2' : (($i % 2 === 0) ? '#FFFFFF' : '#F8FAFC');
    $borderBottom = ($i < $totalValidRows - 1) ? 'border-bottom:1px solid #E2E8F0;' : '';
    $badgeHtml = $isPayoff
        ? "<span style=\"display:inline-block;background-color:#EFB51E;color:#060A2D;{$fontStack}font-size:11px;font-weight:bold;padding:2px 7px;border-radius:999px;white-space:nowrap;\">{$loanBadgeText}</span>"
        : "<span style=\"color:#64748B;{$fontStack}font-size:12px;white-space:nowrap;\">Keep</span>";

    $debtRowsHtml .= "<tr bgcolor=\"{$rowBg}\" style=\"background-color:{$rowBg};\">"
        . "<td bgcolor=\"{$rowBg}\" style=\"padding:8px 10px;{$borderBottom}background-color:{$rowBg};font-weight:bold;color:#0F172A;{$fontStack}font-size:13px;line-height:1.35;\">" . esc($r['desc']) . "</td>"
        . "<td align=\"right\" bgcolor=\"{$rowBg}\" style=\"padding:8px 10px;{$borderBottom}background-color:{$rowBg};text-align:right;font-weight:bold;color:#0F172A;{$fontStack}font-size:13px;white-space:nowrap;\">" . fmt_currency($r['bal']) . "</td>"
        . "<td align=\"right\" bgcolor=\"{$rowBg}\" style=\"padding:8px 10px;{$borderBottom}background-color:{$rowBg};text-align:right;color:#334155;{$fontStack}font-size:13px;white-space:nowrap;\">" . fmt_currency($r['pmt']) . "/mo</td>"
        . "<td align=\"right\" bgcolor=\"{$rowBg}\" style=\"padding:8px 10px;{$borderBottom}background-color:{$rowBg};text-align:right;color:#334155;{$fontStack}font-size:13px;white-space:nowrap;\">" . number_format($r['rate'], 3) . "%</td>"
        . "<td align=\"center\" bgcolor=\"{$rowBg}\" style=\"padding:8px 10px;{$borderBottom}background-color:{$rowBg};text-align:center;white-space:nowrap;\">{$badgeHtml}</td>"
        . "</tr>";
}

if ($debtRowsHtml === '') {
    $debtRowsHtml = "<tr><td colspan=\"5\" bgcolor=\"#FFFFFF\" style=\"padding:12px;text-align:center;color:#64748B;{$fontStack}font-size:13px;\">No debt rows entered.</td></tr>";
}

// Section 2: Smart Comparison (Consolidation Active vs. Blended Rate Only)
if ($helocBalance > 0) {
    $rateDropNote = ($rateDrop > 0.001)
        ? "Blended rate drops by <strong>" . number_format($rateDrop, 2) . "%</strong>"
        : "Blended rate: <strong>" . number_format($newWeightedRate, 3) . "%</strong>";

    $savingsBannerHtml = '';
    if ($monthlySavings > 0) {
        $savingsBannerHtml = "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"border-collapse:collapse;\">"
            . "<tr><td height=\"12\" bgcolor=\"#FFFFFF\" style=\"background-color:#FFFFFF;font-size:0;line-height:0;\">&nbsp;</td></tr>"
            . "<tr><td bgcolor=\"#F0FDF4\" style=\"padding:14px 16px;background-color:#F0FDF4;border:2px solid #86EFAC;{$fontStack}\">"
            . "<div style=\"{$fontStack}font-size:11px;font-weight:bold;color:#166534;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:8px;\">Estimated Consolidation Savings</div>"
            . "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"border-collapse:collapse;\">"
            . "<tr>"
            . "<td width=\"50%\" valign=\"top\" bgcolor=\"#F0FDF4\" style=\"width:50%;padding-right:10px;background-color:#F0FDF4;{$fontStack}\">"
            . "<div style=\"{$fontStack}font-size:12px;color:#166534;\">Monthly Payment Savings</div>"
            . "<div style=\"{$fontStack}font-size:20px;font-weight:bold;color:#15803D;margin-top:2px;\">" . fmt_currency($monthlySavings) . " <span style=\"font-size:13px;font-weight:normal;\">/ mo</span></div>"
            . "<div style=\"{$fontStack}font-size:12px;color:#166534;margin-top:2px;\">{$rateDropNote}</div>"
            . "</td>"
            . "<td width=\"50%\" valign=\"top\" bgcolor=\"#F0FDF4\" style=\"width:50%;padding-left:12px;background-color:#F0FDF4;border-left:1px solid #BBF7D0;{$fontStack}\">"
            . "<div style=\"{$fontStack}font-size:12px;color:#166534;\">Estimated Annual Savings</div>"
            . "<div style=\"{$fontStack}font-size:20px;font-weight:bold;color:#15803D;margin-top:2px;\">" . fmt_currency($annualSavings) . " <span style=\"font-size:13px;font-weight:normal;\">/ yr</span></div>"
            . "<div style=\"{$fontStack}font-size:11.5px;color:#166534;margin-top:2px;\">{$loanTypeLabel} @ {$helocRateStr}%</div>"
            . "</td>"
            . "</tr></table>"
            . "</td></tr></table>";
    }

    $section2Html = "<div style=\"{$fontStack}font-size:13px;font-weight:bold;color:#060A2D;text-transform:uppercase;letter-spacing:0.6px;margin:0 0 10px;\">"
        . "2. Before &amp; After Consolidation"
        . "</div>"
        . "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"border-collapse:collapse;\">"
        . "<tr>"
        . "<td width=\"48.5%\" valign=\"top\" bgcolor=\"#F8FAFC\" style=\"width:48.5%;padding:12px 14px;background-color:#F8FAFC;border:1px solid #CBD5E1;{$fontStack}\">"
        . "<div style=\"{$fontStack}font-size:11px;font-weight:bold;color:#64748B;text-transform:uppercase;letter-spacing:0.4px;\">Current Debt</div>"
        . "<div style=\"margin-top:8px;{$fontStack}font-size:18px;font-weight:bold;color:#0F172A;\">" . fmt_currency($totalPayment) . " <span style=\"font-size:13px;font-weight:normal;color:#475569;\">/ mo</span></div>"
        . "<div style=\"margin-top:4px;{$fontStack}font-size:12px;color:#475569;\">Blended Rate: <strong>" . number_format($weightedAvgRate, 3) . "%</strong></div>"
        . "<div style=\"margin-top:2px;{$fontStack}font-size:12px;color:#64748B;\">Total Balance: " . fmt_currency($totalBalance) . "</div>"
        . "</td>"
        . "<td width=\"3%\" bgcolor=\"#FFFFFF\" style=\"width:3%;background-color:#FFFFFF;font-size:0;line-height:0;\">&nbsp;</td>"
        . "<td width=\"48.5%\" valign=\"top\" bgcolor=\"#F8FAFC\" style=\"width:48.5%;padding:12px 14px;background-color:#F8FAFC;border:1px solid #060A2D;{$fontStack}\">"
        . "<div style=\"{$fontStack}font-size:11px;font-weight:bold;color:#060A2D;text-transform:uppercase;letter-spacing:0.4px;\">After Consolidation</div>"
        . "<div style=\"margin-top:8px;{$fontStack}font-size:18px;font-weight:bold;color:#060A2D;\">" . fmt_currency($newTotalPayment) . " <span style=\"font-size:13px;font-weight:normal;color:#475569;\">/ mo</span></div>"
        . "<div style=\"margin-top:4px;{$fontStack}font-size:12px;color:#060A2D;\">New Blended Rate: <strong>" . number_format($newWeightedRate, 3) . "%</strong></div>"
        . "<div style=\"margin-top:2px;{$fontStack}font-size:12px;color:#64748B;\">Total Balance: " . fmt_currency($totalBalance) . "</div>"
        . "</td>"
        . "</tr></table>"
        . $savingsBannerHtml
        . "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"border-collapse:collapse;\">"
        . "<tr><td height=\"14\" bgcolor=\"#FFFFFF\" style=\"background-color:#FFFFFF;font-size:0;line-height:0;\">&nbsp;</td></tr>"
        . "<tr><td bgcolor=\"#F8FAFC\" style=\"padding:12px 14px;background-color:#F8FAFC;border:1px solid #E2E8F0;border-left:4px solid #D97706;{$fontStack}font-size:12.5px;color:#334155;line-height:1.55;\">"
        . "<div style=\"{$fontStack}font-size:11px;font-weight:bold;color:#060A2D;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:5px;\">How This Was Calculated</div>"
        . "<div style=\"margin-bottom:4px;\"><strong style=\"color:#060A2D;\">Debts Consolidated:</strong> " . fmt_currency($helocBalance) . " at " . number_format($payoffWeightedRate, 3) . "% blended rate (currently " . fmt_currency($payoffPayment) . "/mo)</div>"
        . "<div><strong style=\"color:#060A2D;\">New Payment Breakdown:</strong> " . fmt_currency($unchangedPayment) . "/mo kept debts + " . fmt_currency($helocPayment) . "/mo new {$loanTypeLabel} @ {$helocRateStr}% = <strong>" . fmt_currency($newTotalPayment) . "/mo</strong></div>"
        . "</td></tr></table>";
} else {
    $section2Html = "<div style=\"{$fontStack}font-size:13px;font-weight:bold;color:#060A2D;text-transform:uppercase;letter-spacing:0.6px;margin:0 0 10px;\">"
        . "2. Current Blended Rate Summary"
        . "</div>"
        . "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"border-collapse:collapse;\">"
        . "<tr><td bgcolor=\"#F8FAFC\" style=\"padding:14px 16px;background-color:#F8FAFC;border:1px solid #060A2D;{$fontStack}\">"
        . "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"border-collapse:collapse;\">"
        . "<tr>"
        . "<td width=\"33%\" valign=\"top\" bgcolor=\"#F8FAFC\" style=\"width:33%;background-color:#F8FAFC;{$fontStack}\">"
        . "<div style=\"{$fontStack}font-size:11px;font-weight:bold;color:#64748B;text-transform:uppercase;\">Total Balance</div>"
        . "<div style=\"{$fontStack}font-size:18px;font-weight:bold;color:#060A2D;margin-top:3px;\">" . fmt_currency($totalBalance) . "</div>"
        . "</td>"
        . "<td width=\"34%\" valign=\"top\" bgcolor=\"#F8FAFC\" style=\"width:34%;padding-left:10px;background-color:#F8FAFC;border-left:1px solid #E2E8F0;{$fontStack}\">"
        . "<div style=\"{$fontStack}font-size:11px;font-weight:bold;color:#64748B;text-transform:uppercase;\">Total Monthly Payment</div>"
        . "<div style=\"{$fontStack}font-size:18px;font-weight:bold;color:#060A2D;margin-top:3px;\">" . fmt_currency($totalPayment) . "/mo</div>"
        . "</td>"
        . "<td width=\"33%\" valign=\"top\" bgcolor=\"#F8FAFC\" style=\"width:33%;padding-left:10px;background-color:#F8FAFC;border-left:1px solid #E2E8F0;{$fontStack}\">"
        . "<div style=\"{$fontStack}font-size:11px;font-weight:bold;color:#64748B;text-transform:uppercase;\">Blended Rate</div>"
        . "<div style=\"{$fontStack}font-size:18px;font-weight:bold;color:#060A2D;margin-top:3px;\">" . number_format($weightedAvgRate, 3) . "%</div>"
        . "</td>"
        . "</tr></table>"
        . "<div style=\"margin-top:10px;padding-top:10px;border-top:1px solid #E2E8F0;{$fontStack}font-size:12.5px;color:#475569;line-height:1.5;\">"
        . "Open the interactive scenario below to check which debts to pay off and compare <strong style=\"color:#060A2D;\">HELOC</strong> vs. <strong style=\"color:#060A2D;\">Fixed 2nd</strong> consolidation payments side by side."
        . "</div>"
        . "</td></tr></table>";
}

$safeShareUrl = esc($shareUrl);
$safeScheduleUrl = esc($scheduleUrl);
$logoUrl = 'https://insidermortgage.com/images/insider-mortgage-logo-white.png';

$htmlBody = "<!DOCTYPE html>
<html>
<head>
  <meta charset=\"UTF-8\" />
  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\" />
</head>
<body style=\"margin:0;padding:0;background-color:#F1F5F9;{$fontStack}color:#1E293B;\">
  <!-- Hidden Preview Text (Preheader) -->
  <div style=\"display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#F1F5F9;opacity:0;\">
    " . esc($preheaderText) . "
  </div>

  <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" bgcolor=\"#F1F5F9\" style=\"background-color:#F1F5F9;padding:24px 12px;\">
    <tr>
      <td align=\"center\">
        <table role=\"presentation\" width=\"640\" cellpadding=\"0\" cellspacing=\"0\" bgcolor=\"#FFFFFF\" style=\"width:100%;max-width:640px;background-color:#FFFFFF;border:1px solid #CBD5E1;border-collapse:collapse;\">
          <!-- Branded Header with Insider Mortgage Logo -->
          <tr>
            <td bgcolor=\"#060A2D\" style=\"background-color:#060A2D;padding:20px 24px;border-bottom:4px solid #EFB51E;\">
              <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"border-collapse:collapse;\">
                <tr>
                  <td valign=\"middle\" align=\"left\" style=\"padding-right:12px;\">
                    <div style=\"{$fontStack}font-size:19px;font-weight:bold;letter-spacing:0.6px;line-height:1.2;text-transform:uppercase;color:#EFB51E;margin-bottom:6px;\">
                      BLENDED RATE &amp;<br/>CONSOLIDATION CALCULATOR
                    </div>
                    <div style=\"margin:0;{$fontStack}font-size:14px;font-weight:bold;line-height:1.3;color:#FFFFFF;\">
                      {$headerSubtitle}
                    </div>
                  </td>
                  <td valign=\"middle\" align=\"right\" width=\"176\" style=\"width:176px;text-align:right;\">
                    <a href=\"https://insidermortgage.com/\" target=\"_blank\" rel=\"noopener noreferrer\" style=\"text-decoration:none;\">
                      <img src=\"{$logoUrl}\" alt=\"Insider Mortgage\" width=\"170\" height=\"46\" border=\"0\" style=\"display:block;width:170px;height:46px;border:0;outline:none;text-decoration:none;margin-left:auto;\" />
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td bgcolor=\"#FFFFFF\" style=\"background-color:#FFFFFF;padding:22px 24px 24px;\">
              <!-- Intro -->
              <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"border-collapse:collapse;\">
                <tr>
                  <td bgcolor=\"#FFFFFF\" style=\"background-color:#FFFFFF;{$fontStack}font-size:14px;line-height:1.55;color:#334155;\">
                    Here is your customized <strong style=\"color:#060A2D;\">Blended Rate &amp; Debt Consolidation</strong> analysis from Insider Mortgage. Below is a breakdown of your current debts, how consolidation impacts your monthly payment and blended interest rate, and a link to reopen or adjust these numbers anytime.
                  </td>
                </tr>
                <tr><td height=\"16\" bgcolor=\"#FFFFFF\" style=\"background-color:#FFFFFF;font-size:0;line-height:0;\">&nbsp;</td></tr>
              </table>

              {$noteHtml}

              <!-- Section 1: Debt Schedule -->
              <div style=\"{$fontStack}font-size:13px;font-weight:bold;color:#060A2D;text-transform:uppercase;letter-spacing:0.6px;margin:0 0 8px;\">
                1. Debt Schedule Breakdown
              </div>
              <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"border-collapse:collapse;border:1px solid #CBD5E1;\">
                <thead>
                  <tr bgcolor=\"#F8FAFC\" style=\"background-color:#F8FAFC;\">
                    <th align=\"left\" bgcolor=\"#F8FAFC\" style=\"padding:8px 10px;text-align:left;border-bottom:2px solid #CBD5E1;background-color:#F8FAFC;color:#060A2D;{$fontStack}font-size:12px;\">Description</th>
                    <th align=\"right\" bgcolor=\"#F8FAFC\" style=\"padding:8px 10px;text-align:right;border-bottom:2px solid #CBD5E1;background-color:#F8FAFC;color:#060A2D;{$fontStack}font-size:12px;white-space:nowrap;\">Balance</th>
                    <th align=\"right\" bgcolor=\"#F8FAFC\" style=\"padding:8px 10px;text-align:right;border-bottom:2px solid #CBD5E1;background-color:#F8FAFC;color:#060A2D;{$fontStack}font-size:12px;white-space:nowrap;\">Payment /mo</th>
                    <th align=\"right\" bgcolor=\"#F8FAFC\" style=\"padding:8px 10px;text-align:right;border-bottom:2px solid #CBD5E1;background-color:#F8FAFC;color:#060A2D;{$fontStack}font-size:12px;white-space:nowrap;\">Rate</th>
                    <th align=\"center\" bgcolor=\"#F8FAFC\" style=\"padding:8px 10px;text-align:center;border-bottom:2px solid #CBD5E1;background-color:#F8FAFC;color:#060A2D;{$fontStack}font-size:12px;white-space:nowrap;\">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {$debtRowsHtml}
                </tbody>
              </table>

              <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"border-collapse:collapse;\">
                <tr><td height=\"20\" bgcolor=\"#FFFFFF\" style=\"background-color:#FFFFFF;font-size:0;line-height:0;\">&nbsp;</td></tr>
              </table>

              <!-- Section 2: Comparison / Blended Rate Summary -->
              {$section2Html}

              <!-- Dual Bulletproof CTA Buttons -->
              <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"border-collapse:collapse;\">
                <tr><td height=\"22\" bgcolor=\"#FFFFFF\" style=\"background-color:#FFFFFF;font-size:0;line-height:0;\">&nbsp;</td></tr>
                <tr>
                  <td align=\"center\" bgcolor=\"#FFFFFF\" style=\"background-color:#FFFFFF;\">
                    <table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" style=\"border-collapse:separate;\">
                      <tr>
                        <td align=\"center\" bgcolor=\"#060A2D\" style=\"background-color:#060A2D;border:2px solid #EFB51E;border-radius:8px;padding:11px 22px;\">
                          <a href=\"{$safeShareUrl}\" target=\"_blank\" rel=\"noopener noreferrer\" style=\"{$fontStack}font-size:14px;font-weight:bold;color:#EFB51E;text-decoration:none;display:inline-block;\">
                            <span style=\"color:#EFB51E;text-decoration:none;\">Open Blended Rate Scenario &rarr;</span>
                          </a>
                        </td>
                        <td width=\"12\" bgcolor=\"#FFFFFF\" style=\"width:12px;background-color:#FFFFFF;font-size:0;line-height:0;\">&nbsp;</td>
                        <td align=\"center\" bgcolor=\"#EFB51E\" style=\"background-color:#EFB51E;border:2px solid #060A2D;border-radius:8px;padding:11px 22px;\">
                          <a href=\"{$safeScheduleUrl}\" target=\"_blank\" rel=\"noopener noreferrer\" style=\"{$fontStack}font-size:14px;font-weight:bold;color:#060A2D;text-decoration:none;display:inline-block;\">
                            <span style=\"color:#060A2D;text-decoration:none;\">Schedule a Call</span>
                          </a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr><td height=\"12\" bgcolor=\"#FFFFFF\" style=\"background-color:#FFFFFF;font-size:0;line-height:0;\">&nbsp;</td></tr>
                <tr>
                  <td align=\"center\" bgcolor=\"#FFFFFF\" style=\"background-color:#FFFFFF;{$fontStack}font-size:13px;color:#475569;\">
                    Questions about HELOC or debt consolidation options? Call or text
                    <a href=\"tel:+18588485653\" style=\"color:#060A2D;font-weight:bold;text-decoration:underline;\">(858) 848-5653</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td bgcolor=\"#F8FAFC\" style=\"background-color:#F8FAFC;padding:16px 24px;border-top:1px solid #E2E8F0;{$fontStack}font-size:12px;color:#334155;line-height:1.55;\">
              {$loFooterHtml}<br/>
              Insider Mortgage powered by C2 Financial Corporation (NMLS #135622 &middot; CA DRE #01821025) &middot;
              Equal Housing Opportunity &middot;
              <a href=\"https://www.nmlsconsumeraccess.org/\" target=\"_blank\" rel=\"noopener noreferrer\" style=\"color:#0468E9;text-decoration:underline;\">NMLS Consumer Access</a>
              <div style=\"margin-top:8px;{$fontStack}font-size:12px;color:#475569;line-height:1.5;\">
                Estimates are for educational and illustrative purposes only and are not a commitment to lend. Actual loan rates, APR, terms, and closing costs depend on your individual credit profile, equity, and lender underwriting guidelines.
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>";

$fromAddress = 'noreply@insidermortgage.com';
$toHeader = implode(', ', $finalRecipients);

// 1. Prefer authenticated SSL SMTP via smtp.dreamhost.com:465 (proper SPF/DKIM & real 250 delivery)
$smtpError = '';
$sent = send_smtp_direct($finalRecipients, $toHeader, $subject, $htmlBody, $replyTo, $smtpError);
$transport = $sent ? 'smtp' : '';

// 2. Fallback to native PHP mail() if SMTP password is unavailable
if (!$sent) {
    $headers = "MIME-Version: 1.0\r\n";
    $headers .= "Content-Type: text/html; charset=UTF-8\r\n";
    $headers .= "From: Insider Mortgage <{$fromAddress}>\r\n";
    $headers .= "Reply-To: {$replyTo}\r\n";
    $sent = @mail($toHeader, $subject, $htmlBody, $headers, "-f{$fromAddress}");
    if ($sent) {
        $transport = 'mail';
    }
}

if ($sent) {
    echo json_encode(['status' => 'success', 'recipients' => $finalRecipients, 'transport' => $transport]);
} else {
    http_response_code(500);
    echo json_encode([
        'status' => 'error',
        'message' => 'Unable to send email right now. Please try again.',
        'detail' => $smtpError,
    ]);
}

function send_smtp_direct($recipientList, $toHeader, $subject, $htmlBody, $replyTo, &$errorOut = '') {
    $host = 'smtp.dreamhost.com';
    $port = 465;
    $user = 'noreply@insidermortgage.com';
    $passFile = dirname(__DIR__) . '/insidermortgage-secrets/smtp.password';
    $pass = is_readable($passFile) ? trim((string) file_get_contents($passFile)) : '';
    if ($pass === '') {
        $errorOut = 'smtp.password missing or unreadable';
        error_log('send-scenario.php: SMTP password file missing or empty');
        return false;
    }

    $ctx = stream_context_create([
        'ssl' => [
            'verify_peer' => true,
            'verify_peer_name' => true,
        ]
    ]);

    $socket = @stream_socket_client("ssl://{$host}:{$port}", $errno, $errstr, 12, STREAM_CLIENT_CONNECT, $ctx);
    if (!$socket) {
        $errorOut = "connect failed: {$errstr}";
        return false;
    }

    $read = function() use ($socket) {
        $res = '';
        while ($line = fgets($socket, 512)) {
            $res .= $line;
            if (substr($line, 3, 1) === ' ') break;
        }
        return $res;
    };

    $send = function($cmd) use ($socket) {
        fputs($socket, $cmd . "\r\n");
    };

    $res = $read();
    if (substr($res, 0, 3) !== '220') { $errorOut = "banner: {$res}"; fclose($socket); return false; }

    $send("EHLO insidermortgage.com");
    $read();

    $send("AUTH LOGIN");
    $res = $read();
    if (substr($res, 0, 3) !== '334') { $errorOut = "auth: {$res}"; fclose($socket); return false; }

    $send(base64_encode($user));
    $res = $read();
    if (substr($res, 0, 3) !== '334') { $errorOut = "user: {$res}"; fclose($socket); return false; }

    $send(base64_encode($pass));
    $res = $read();
    if (substr($res, 0, 3) !== '235') { $errorOut = "pass: {$res}"; fclose($socket); return false; }

    $send("MAIL FROM:<{$user}>");
    $res = $read();
    if (substr($res, 0, 3) !== '250') { $errorOut = "mail_from: {$res}"; fclose($socket); return false; }

    $acceptedRcpts = 0;
    foreach ($recipientList as $rcpt) {
        $send("RCPT TO:<{$rcpt}>");
        $rcptRes = $read();
        $code = substr($rcptRes, 0, 3);
        if ($code === '250' || $code === '251') {
            $acceptedRcpts++;
        } else {
            $errorOut = "rcpt_to ({$rcpt}): {$rcptRes}";
        }
    }
    if ($acceptedRcpts === 0) {
        fclose($socket);
        return false;
    }

    $send("DATA");
    $res = $read();
    if (substr($res, 0, 3) !== '354') { $errorOut = "data: {$res}"; fclose($socket); return false; }

    $dateHeader = gmdate('D, d M Y H:i:s +0000');
    $msgId = '<wa-' . bin2hex(random_bytes(8)) . '@insidermortgage.com>';
    $msg = "Date: {$dateHeader}\r\n";
    $msg .= "Message-ID: {$msgId}\r\n";
    $msg .= "From: Insider Mortgage <{$user}>\r\n";
    $msg .= "To: {$toHeader}\r\n";
    if ($replyTo) {
        $msg .= "Reply-To: {$replyTo}\r\n";
    }
    $msg .= "Subject: {$subject}\r\n";
    $msg .= "MIME-Version: 1.0\r\n";
    $msg .= "Content-Type: text/html; charset=UTF-8\r\n\r\n";
    $msg .= $htmlBody . "\r\n.\r\n";

    $send($msg);
    $res = $read();
    if (substr($res, 0, 3) !== '250') {
        $errorOut = "send_data: {$res}";
    }

    $send("QUIT");
    fclose($socket);

    return (substr($res, 0, 3) === '250');
}
