<?php
/**
 * Native DreamHost Branded HTML Scenario Emailer for Interactive Active Calculator
 *
 * Dispatches Interactive Active Calculator HTML reports (1 or multiple scenarios)
 * to the user, optional extra recipients, and optionally dsrj@insidermtg.com.
 * Uses authenticated SSL SMTP via smtp.dreamhost.com:465, with fallback to native mail().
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
$rateFile = sys_get_temp_dir() . '/im_iac_email_' . md5($clientIp) . '.json';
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

function fmt_pct($val, $decimals = 3) {
    $formatted = number_format((float)$val, $decimals);
    $formatted = rtrim(rtrim($formatted, '0'), '.');
    return $formatted . '%';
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

$rawScenarios = is_array($data['scenarios'] ?? null) ? array_slice($data['scenarios'], 0, 10) : [];
if (count($rawScenarios) === 0) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => 'Please select at least one scenario to email.']);
    exit;
}

$note = trim((string)($data['note'] ?? ''));
if (strlen($note) > 1500) {
    $note = substr($note, 0, 1500);
}

$scenarioCount = count($rawScenarios);
$firstName = clean_text($rawScenarios[0]['name'] ?? 'Mortgage Scenario');
$subject = $scenarioCount === 1
    ? "Insider Mortgage Scenario: {$firstName}"
    : "Insider Mortgage Comparison: {$scenarioCount} Saved Scenarios";

$noteHtml = '';
if ($note !== '') {
    $safeNote = nl2br(esc($note));
    $noteHtml = "
      <tr>
        <td style=\"padding:0 28px 18px 28px;\">
          <div style=\"background:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;padding:12px 16px;font-size:14px;color:#0F172A;line-height:1.55;\">
            <strong style=\"color:#92400E;\">Note from " . esc($senderEmail) . ":</strong><br/>
            {$safeNote}
          </div>
        </td>
      </tr>";
}

$cardsHtml = '';
foreach ($rawScenarios as $idx => $sc) {
    $name = esc(clean_text($sc['name'] ?? ('Scenario ' . ($idx + 1))));
    $program = esc(clean_text($sc['program'] ?? 'Conventional'));
    $savedDate = esc(clean_text($sc['savedDate'] ?? date('M j, Y')));
    $tabLabel = esc(clean_text($sc['tabLabel'] ?? 'Standard Purchase'));
    $homePrice = (float)($sc['homePrice'] ?? 0);
    $downPaymentPct = (float)($sc['downPaymentPct'] ?? 20);
    $downPaymentAmt = (float)($sc['downPaymentAmount'] ?? 0);
    $loanAmount = (float)($sc['loanAmount'] ?? 0);
    $interestRate = (float)($sc['interestRate'] ?? 0);
    $loanTerm = (int)($sc['loanTerm'] ?? 30);
    $miRatePct = (float)($sc['miRatePct'] ?? 0);
    $monthlyMI = (float)($sc['monthlyMI'] ?? 0);
    $upfrontFeeLabel = esc(clean_text($sc['upfrontFeeLabel'] ?? ''));
    $upfrontFeeAmount = (float)($sc['upfrontFeeAmount'] ?? 0);
    $upfrontFeeFinanced = !empty($sc['upfrontFeeFinanced']);
    $pi = (float)($sc['principalInterest'] ?? 0);
    $monthlyTax = (float)($sc['monthlyTax'] ?? 0);
    $monthlyIns = (float)($sc['monthlyInsurance'] ?? 0);
    $monthlyHoa = (float)($sc['monthlyHoa'] ?? 0);
    $totalPayment = (float)($sc['totalPayment'] ?? 0);
    $closingCosts = (float)($sc['closingCosts'] ?? 0);
    $lenderCredits = (float)($sc['lenderCredits'] ?? 0);
    $cashToClose = (float)($sc['estimatedCashToClose'] ?? 0);
    $isDscr = !empty($sc['isDscr']);
    $monthlyRent = (float)($sc['monthlyRent'] ?? 0);
    $dscrRatio = (float)($sc['dscrRatio'] ?? 0);
    $shareUrl = trim((string)($sc['shareUrl'] ?? ''));

    $miRow = $monthlyMI > 0
        ? "<tr><td style=\"padding:6px 0;color:#475569;border-bottom:1px solid #E2E8F0;\">Mortgage Insurance (" . number_format($miRatePct, 2) . "%)</td><td style=\"padding:6px 0;text-align:right;font-weight:700;color:#0F172A;border-bottom:1px solid #E2E8F0;\">" . fmt_currency($monthlyMI) . "/mo</td></tr>"
        : '';

    $upfrontFeeRow = '';
    if ($upfrontFeeLabel !== '' && ($upfrontFeeAmount > 0 || stripos($upfrontFeeLabel, 'Exempt') !== false)) {
        $feeModeText = $upfrontFeeAmount > 0 ? ($upfrontFeeFinanced ? ' (Financed)' : ' (Paid Upfront)') : '';
        $upfrontFeeRow = "<tr><td style=\"padding:6px 0;color:#475569;border-bottom:1px solid #E2E8F0;\">{$upfrontFeeLabel}{$feeModeText}</td><td style=\"padding:6px 0;text-align:right;font-weight:700;color:#0F172A;border-bottom:1px solid #E2E8F0;\">" . fmt_currency($upfrontFeeAmount) . "</td></tr>";
    }

    $hoaRow = $monthlyHoa > 0
        ? "<tr><td style=\"padding:6px 0;color:#475569;border-bottom:1px solid #E2E8F0;\">Monthly HOA</td><td style=\"padding:6px 0;text-align:right;font-weight:700;color:#0F172A;border-bottom:1px solid #E2E8F0;\">" . fmt_currency($monthlyHoa) . "</td></tr>"
        : '';

    $dscrRows = '';
    if ($isDscr) {
        $dscrRows = "
          <tr><td style=\"padding:6px 0;color:#475569;border-bottom:1px solid #E2E8F0;\">Expected Monthly Rent</td><td style=\"padding:6px 0;text-align:right;font-weight:700;color:#0F172A;border-bottom:1px solid #E2E8F0;\">" . fmt_currency($monthlyRent) . "</td></tr>
          <tr><td style=\"padding:6px 0;color:#475569;border-bottom:1px solid #E2E8F0;\">DSCR Ratio</td><td style=\"padding:6px 0;text-align:right;font-weight:700;color:#0468E9;border-bottom:1px solid #E2E8F0;\">" . number_format($dscrRatio, 2) . "</td></tr>";
    }

    $openBtnHtml = '';
    if ($shareUrl !== '' && preg_match('/^https?:\/\//i', $shareUrl)) {
        $openBtnHtml = "
          <table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"margin-top:14px;border-collapse:separate;\">
            <tr>
              <td align=\"center\" bgcolor=\"#060A2D\" style=\"background-color:#060A2D;border-radius:8px;padding:10px 18px;\">
                <a href=\"" . esc($shareUrl) . "\" target=\"_blank\" rel=\"noopener noreferrer\" style=\"color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:700;font-family:Arial,Helvetica,sans-serif;display:inline-block;\"><span style=\"color:#FFFFFF;text-decoration:none;\">Open Scenario in Calculator &rarr;</span></a>
              </td>
            </tr>
          </table>";
    }

    $cardsHtml .= "
      <tr>
        <td style=\"padding:0 28px 20px 28px;\">
          <div style=\"border:1px solid #CBD5E1;border-radius:12px;overflow:hidden;background:#FFFFFF;\">
            <div style=\"background:#060A2D;padding:14px 18px;color:#FFFFFF;\">
              <div style=\"font-size:11px;text-transform:uppercase;letter-spacing:0.06em;color:#EFB51E;font-weight:700;\">{$program} &middot; {$tabLabel} &middot; Saved {$savedDate}</div>
              <div style=\"font-size:17px;font-weight:800;margin-top:2px;\">{$name}</div>
            </div>
            <div style=\"padding:16px 18px;\">
              <table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"font-size:14px;border-collapse:collapse;\">
                <tr><td style=\"padding:6px 0;color:#475569;border-bottom:1px solid #E2E8F0;\">Property Value</td><td style=\"padding:6px 0;text-align:right;font-weight:700;color:#0F172A;border-bottom:1px solid #E2E8F0;\">" . fmt_currency($homePrice) . "</td></tr>
                <tr><td style=\"padding:6px 0;color:#475569;border-bottom:1px solid #E2E8F0;\">Down Payment (" . fmt_pct($downPaymentPct, 1) . ")</td><td style=\"padding:6px 0;text-align:right;font-weight:700;color:#0F172A;border-bottom:1px solid #E2E8F0;\">" . fmt_currency($downPaymentAmt) . "</td></tr>
                <tr><td style=\"padding:6px 0;color:#475569;border-bottom:1px solid #E2E8F0;\">Loan Amount</td><td style=\"padding:6px 0;text-align:right;font-weight:700;color:#0F172A;border-bottom:1px solid #E2E8F0;\">" . fmt_currency($loanAmount) . "</td></tr>
                <tr><td style=\"padding:6px 0;color:#475569;border-bottom:1px solid #E2E8F0;\">Interest Rate / Term</td><td style=\"padding:6px 0;text-align:right;font-weight:700;color:#0F172A;border-bottom:1px solid #E2E8F0;\">" . fmt_pct($interestRate, 3) . " &middot; {$loanTerm} yrs</td></tr>
                <tr><td style=\"padding:6px 0;color:#475569;border-bottom:1px solid #E2E8F0;\">Principal &amp; Interest</td><td style=\"padding:6px 0;text-align:right;font-weight:700;color:#0F172A;border-bottom:1px solid #E2E8F0;\">" . fmt_currency($pi) . "/mo</td></tr>
                {$miRow}
                <tr><td style=\"padding:6px 0;color:#475569;border-bottom:1px solid #E2E8F0;\">Property Tax &amp; Insurance</td><td style=\"padding:6px 0;text-align:right;font-weight:700;color:#0F172A;border-bottom:1px solid #E2E8F0;\">" . fmt_currency($monthlyTax + $monthlyIns) . "/mo</td></tr>
                {$hoaRow}
                <tr><td style=\"padding:10px 0 8px;color:#060A2D;font-weight:800;font-size:15px;border-bottom:2px solid #060A2D;\">Total Monthly Payment</td><td style=\"padding:10px 0 8px;text-align:right;font-weight:800;font-size:16px;color:#060A2D;border-bottom:2px solid #060A2D;\">" . fmt_currency($totalPayment) . "/mo</td></tr>
                <tr><td style=\"padding:8px 0 6px;color:#475569;border-bottom:1px solid #E2E8F0;\">Closing Costs</td><td style=\"padding:8px 0 6px;text-align:right;font-weight:700;color:#0F172A;border-bottom:1px solid #E2E8F0;\">" . fmt_currency($closingCosts) . "</td></tr>
                {$upfrontFeeRow}
                <tr><td style=\"padding:6px 0;color:#475569;border-bottom:1px solid #E2E8F0;\">Lender Credits</td><td style=\"padding:6px 0;text-align:right;font-weight:700;color:#059669;border-bottom:1px solid #E2E8F0;\">-" . fmt_currency($lenderCredits) . "</td></tr>
                <tr><td style=\"padding:8px 0;color:#060A2D;font-weight:800;\">Estimated Cash to Close</td><td style=\"padding:8px 0;text-align:right;font-weight:800;color:#060A2D;\">" . fmt_currency($cashToClose) . "</td></tr>
                {$dscrRows}
              </table>
              {$openBtnHtml}
            </div>
          </div>
        </td>
      </tr>";
}

$htmlBody = "<!DOCTYPE html>
<html>
<head><meta charset=\"UTF-8\"></head>
<body style=\"margin:0;padding:0;background:#F1F5F9;font-family:Arial,Helvetica,sans-serif;color:#0F172A;\">
  <table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#F1F5F9;padding:24px 12px;\">
    <tr>
      <td align=\"center\">
        <table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:640px;background:#FFFFFF;border-radius:14px;overflow:hidden;border:1px solid #E2E8F0;\">
          <tr>
            <td style=\"background:#060A2D;padding:22px 28px;\">
              <div style=\"font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#EFB51E;font-weight:700;\">Insider Mortgage</div>
              <div style=\"font-size:21px;font-weight:800;color:#FFFFFF;margin-top:4px;\">Interactive Active Calculator Report</div>
            </td>
          </tr>
          <tr>
            <td style=\"padding:20px 28px 14px 28px;font-size:14px;color:#334155;line-height:1.55;\">
              Here is your saved mortgage scenario summary from <strong>insidermortgage.com</strong>. Have questions or want David Sider &amp; Rakesh Jain to run live pricing? Reply directly to this email or call <strong>(858) 848-5653</strong>.
            </td>
          </tr>
          {$noteHtml}
          {$cardsHtml}
          <tr>
            <td style=\"padding:16px 28px 22px 28px;background:#F8FAFC;border-top:1px solid #E2E8F0;font-size:12px;color:#64748B;line-height:1.5;\">
              <strong>Insider Mortgage</strong> (C2 Financial Corporation, NMLS #135622) &middot; David Sider &amp; Rakesh Jain &middot; (858) 848-5653 &middot; dsrj@insidermtg.com<br/>
              Estimates are for illustrative and comparison purposes only and do not constitute a loan commitment or rate lock.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>";

$fromAddress = 'noreply@insidermortgage.com';
$replyTo = $shareWithTeam ? $senderEmail : 'dsrj@insidermtg.com';
$toHeader = implode(', ', $finalRecipients);

$smtpError = '';
$sent = send_smtp_direct($finalRecipients, $toHeader, $subject, $htmlBody, $replyTo, $smtpError);
$transport = $sent ? 'smtp' : '';

if (!$sent) {
    $encodedBody = chunk_split(base64_encode($htmlBody));
    $headers = "MIME-Version: 1.0\r\n";
    $headers .= "Content-Type: text/html; charset=UTF-8\r\n";
    $headers .= "Content-Transfer-Encoding: base64\r\n";
    $headers .= "From: Insider Mortgage <{$fromAddress}>\r\n";
    $headers .= "Reply-To: {$replyTo}\r\n";
    $sent = @mail($toHeader, $subject, $encodedBody, $headers, "-f{$fromAddress}");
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
        error_log('send-calculator-scenario.php: SMTP password file missing or empty');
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
    $msgId = '<iac-' . bin2hex(random_bytes(8)) . '@insidermortgage.com>';
    $msg = "Date: {$dateHeader}\r\n";
    $msg .= "Message-ID: {$msgId}\r\n";
    $msg .= "From: Insider Mortgage <{$user}>\r\n";
    $msg .= "To: {$toHeader}\r\n";
    if ($replyTo) {
        $msg .= "Reply-To: {$replyTo}\r\n";
    }
    $msg .= "Subject: {$subject}\r\n";
    $msg .= "MIME-Version: 1.0\r\n";
    $msg .= "Content-Type: text/html; charset=UTF-8\r\n";
    $msg .= "Content-Transfer-Encoding: base64\r\n\r\n";
    $msg .= chunk_split(base64_encode($htmlBody)) . "\r\n.\r\n";

    $send($msg);
    $res = $read();
    if (substr($res, 0, 3) !== '250') {
        $errorOut = "send_data: {$res}";
    }

    $send("QUIT");
    fclose($socket);

    return (substr($res, 0, 3) === '250');
}
