<?php
/**
 * Native DreamHost Branded HTML Scenario Emailer for insidermortgage.com
 *
 * Dispatches California Proposition 19 tax transfer HTML reports to the user,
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
$rateFile = sys_get_temp_dir() . '/im_prop19_email_' . md5($clientIp) . '.json';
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

$scenarioName = clean_text($data['scenarioName'] ?? '');
if ($scenarioName === '') {
    $scenarioName = 'California Prop 19 Scenario';
}
$note = trim((string)($data['note'] ?? ''));
if (strlen($note) > 1000) {
    $note = substr($note, 0, 1000);
}

$rawShareUrl = trim((string)($data['shareUrl'] ?? ''));
$fallbackUrl = 'https://insidermortgage.com/CAprop-19-calculator/';
$shareUrl = (strpos($rawShareUrl, 'https://insidermortgage.com/') === 0) ? $rawShareUrl : $fallbackUrl;

$scenario = is_array($data['scenario'] ?? null) ? $data['scenario'] : [];
$calcs = is_array($data['calculations'] ?? null) ? $data['calculations'] : [];

$address = clean_text($scenario['address'] ?? '');
$replacementZip = preg_replace('/\D/', '', (string)($scenario['replacementZip'] ?? ''));
$replacementCounty = clean_text($scenario['replacementCounty'] ?? '');
$timingMultiplier = (float)($scenario['timingMultiplier'] ?? 1.05);

if (abs($timingMultiplier - 1.0) < 0.001) {
    $timingLabel = 'BEFORE selling current home (100% Cap)';
} elseif (abs($timingMultiplier - 1.10) < 0.001) {
    $timingLabel = '1–2 years AFTER selling (110% Cap)';
} else {
    $timingLabel = 'Within 1 year AFTER selling (105% Cap)';
}

$originalBase = (float)($calcs['originalBase'] ?? 0);
$origSale = (float)($calcs['origSale'] ?? 0);
$newPurchase = (float)($calcs['newPurchase'] ?? 0);
$rateDisplay = clean_text($calcs['rateDisplay'] ?? '1.15');
$melloRoos = (float)($calcs['melloRoos'] ?? 0);
$allowedCap = (float)($calcs['allowedCap'] ?? 0);
$isBuyUp = !empty($calcs['isBuyUp']);
$buyUpDifference = (float)($calcs['buyUpDifference'] ?? 0);
$newAssessedBase = (float)($calcs['newAssessedBase'] ?? 0);
$standardTax = (float)($calcs['standardTax'] ?? 0);
$prop19Tax = (float)($calcs['prop19Tax'] ?? 0);
$annualSavings = (float)($calcs['annualSavings'] ?? 0);
$monthlySavings = (float)($calcs['monthlySavings'] ?? 0);
$cumulativeSavings = (float)($calcs['cumulativeSavings'] ?? 0);

$noteHtml = '';
if ($note !== '') {
    $safeNote = nl2br(esc($note));
    $noteHtml = "<div style=\"margin:0 0 18px;padding:12px 14px;background:#EFF6FF;border-left:4px solid #0468E9;border-radius:0 8px 8px 0;font-size:14px;color:#1E293B;\">"
        . "<strong style=\"color:#060A2D;\">Note from " . esc($senderEmail) . ":</strong><br/>{$safeNote}"
        . "</div>";
}

$locationDetail = "{$rateDisplay}%";
if ($replacementZip !== '' && $replacementCounty !== '') {
    $locationDetail = "{$rateDisplay}% (ZIP " . esc($replacementZip) . " · " . esc($replacementCounty) . ")";
} elseif ($replacementZip !== '') {
    $locationDetail = "{$rateDisplay}% (ZIP " . esc($replacementZip) . ")";
}

$summaryRowsHtml = '';
if ($address !== '') {
    $summaryRowsHtml .= "<tr>"
        . "<td style=\"padding:8px 10px;border-bottom:1px solid #E2E8F0;color:#475569;\">Departing Residence</td>"
        . "<td style=\"padding:8px 10px;border-bottom:1px solid #E2E8F0;text-align:right;font-weight:600;color:#0F172A;\">" . esc($address) . "</td>"
        . "</tr>";
}
$summaryRowsHtml .= "<tr>"
    . "<td style=\"padding:8px 10px;border-bottom:1px solid #E2E8F0;color:#475569;\">Current Net Taxable Value (Prop 13 Base)</td>"
    . "<td style=\"padding:8px 10px;border-bottom:1px solid #E2E8F0;text-align:right;font-weight:600;color:#0F172A;\">" . fmt_currency($originalBase) . "</td>"
    . "</tr>"
    . "<tr>"
    . "<td style=\"padding:8px 10px;border-bottom:1px solid #E2E8F0;color:#475569;\">Timing of Replacement Purchase</td>"
    . "<td style=\"padding:8px 10px;border-bottom:1px solid #E2E8F0;text-align:right;font-weight:600;color:#0F172A;\">" . esc($timingLabel) . "</td>"
    . "</tr>"
    . "<tr>"
    . "<td style=\"padding:8px 10px;border-bottom:1px solid #E2E8F0;color:#475569;\">Original Home Sale Price</td>"
    . "<td style=\"padding:8px 10px;border-bottom:1px solid #E2E8F0;text-align:right;font-weight:600;color:#0F172A;\">" . fmt_currency($origSale) . "</td>"
    . "</tr>"
    . "<tr>"
    . "<td style=\"padding:8px 10px;border-bottom:1px solid #E2E8F0;color:#475569;\">Replacement Purchase Price</td>"
    . "<td style=\"padding:8px 10px;border-bottom:1px solid #E2E8F0;text-align:right;font-weight:600;color:#0F172A;\">" . fmt_currency($newPurchase) . "</td>"
    . "</tr>"
    . "<tr>"
    . "<td style=\"padding:8px 10px;border-bottom:1px solid #E2E8F0;color:#475569;\">Replacement Est. Ad Valorem Tax Rate</td>"
    . "<td style=\"padding:8px 10px;border-bottom:1px solid #E2E8F0;text-align:right;font-weight:600;color:#0F172A;\">{$locationDetail}</td>"
    . "</tr>";

if ($melloRoos > 0) {
    $summaryRowsHtml .= "<tr>"
        . "<td style=\"padding:8px 10px;border-bottom:1px solid #E2E8F0;color:#475569;\">Est. Annual Mello-Roos / Special Assessments</td>"
        . "<td style=\"padding:8px 10px;border-bottom:1px solid #E2E8F0;text-align:right;font-weight:600;color:#0F172A;\">" . fmt_currency($melloRoos) . "/yr</td>"
        . "</tr>";
}

$prop19BaseNote = $isBuyUp
    ? "Adjusted Base: " . fmt_currency($newAssessedBase) . " (" . fmt_currency($originalBase) . " + " . fmt_currency($buyUpDifference) . " buy-up over " . fmt_currency($allowedCap) . " cap)"
    : "100% Transferred Base: " . fmt_currency($newAssessedBase);

$buyFirstNoteHtml = '';
if (abs($timingMultiplier - 1.0) < 0.001) {
    $buyFirstNoteHtml = "<div style=\"margin:0 0 20px;padding:12px 14px;background:#FEFCE8;border:1px solid #FDE68A;border-left:4px solid #D97706;border-radius:0 8px 8px 0;font-size:13px;color:#334155;line-height:1.5;\">"
        . "<strong style=\"color:#060A2D;\">Buying Before Selling Reminder:</strong> Your departing primary residence must sell within <strong>2 years</strong> of buying the replacement home to qualify for Prop 19. Full market-value taxes apply on the new home until the original home sells (no retroactive refund), and Form BOE-19-B is filed after both escrows close."
        . "</div>";
}

$safeScenarioTitle = esc($scenarioName);
$safeShareUrl = esc($shareUrl);

$htmlBody = "<!DOCTYPE html>
<html>
<body style=\"margin:0;padding:0;background-color:#F1F5F9;font-family:Arial,Helvetica,sans-serif;color:#1E293B;\">
  <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background-color:#F1F5F9;padding:24px 12px;\">
    <tr>
      <td align=\"center\">
        <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:660px;background-color:#FFFFFF;border-radius:14px;overflow:hidden;border:1px solid #CBD5E1;\">
          <!-- Header -->
          <tr>
            <td style=\"background-color:#060A2D;padding:24px 26px;border-bottom:4px solid #EFB51E;\">
              <div style=\"font-size:11px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:#EFB51E;margin-bottom:6px;\">
                CALIFORNIA PROPOSITION 19 CALCULATOR
              </div>
              <h1 style=\"margin:0;font-size:22px;line-height:1.25;color:#FFFFFF;\">
                {$safeScenarioTitle}
              </h1>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style=\"padding:24px 26px;\">
              {$noteHtml}

              <h2 style=\"margin:0 0 10px;font-size:15px;color:#060A2D;text-transform:uppercase;letter-spacing:0.5px;\">
                1. Property &amp; Relocation Summary
              </h2>
              <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"border-collapse:collapse;border:1px solid #E2E8F0;font-size:13px;margin-bottom:22px;\">
                <tbody>
                  {$summaryRowsHtml}
                </tbody>
              </table>

              <h2 style=\"margin:0 0 10px;font-size:15px;color:#060A2D;text-transform:uppercase;letter-spacing:0.5px;\">
                2. Estimated Prop 19 Property Tax Savings
              </h2>
              <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"border-collapse:collapse;margin-bottom:20px;\">
                <tr>
                  <td style=\"padding:12px 14px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;\">
                    <div style=\"font-size:12px;font-weight:bold;color:#64748B;text-transform:uppercase;\">Standard Market Reassessment</div>
                    <div style=\"margin-top:4px;font-size:15px;color:#0F172A;\">
                      <strong>" . fmt_currency($standardTax) . " / yr</strong> (" . fmt_currency($standardTax / 12) . "/mo)
                    </div>
                  </td>
                </tr>
                <tr><td style=\"height:10px;\"></td></tr>
                <tr>
                  <td style=\"padding:12px 14px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;\">
                    <div style=\"font-size:12px;font-weight:bold;color:#060A2D;text-transform:uppercase;\">Prop 19 Transferred Property Tax</div>
                    <div style=\"margin-top:4px;font-size:15px;color:#0F172A;\">
                      <strong>" . fmt_currency($prop19Tax) . " / yr</strong> (" . fmt_currency($prop19Tax / 12) . "/mo)
                    </div>
                    <div style=\"margin-top:4px;font-size:12px;color:#475569;\">{$prop19BaseNote}</div>
                  </td>
                </tr>
                <tr><td style=\"height:10px;\"></td></tr>
                <tr>
                  <td style=\"padding:14px;background:#F0FDF4;border:2px solid #86EFAC;border-radius:8px;\">
                    <div style=\"font-size:12px;font-weight:bold;color:#166534;text-transform:uppercase;\">
                      Estimated Prop 19 Tax Savings
                    </div>
                    <div style=\"margin-top:6px;font-size:17px;color:#15803D;\">
                      First-Year Savings: <strong>" . fmt_currency($annualSavings) . " / yr</strong> (" . fmt_currency($monthlySavings) . "/mo)
                    </div>
                    <div style=\"margin-top:4px;font-size:13px;color:#166534;\">
                      10-Year Cumulative Projected Savings (2% Prop 13 cap): <strong>" . fmt_currency($cumulativeSavings) . "</strong>
                    </div>
                  </td>
                </tr>
              </table>

              {$buyFirstNoteHtml}

              <!-- CTA Button -->
              <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\">
                <tr>
                  <td align=\"center\" style=\"padding:8px 0 6px;\">
                    <a href=\"{$safeShareUrl}\" target=\"_blank\" rel=\"noopener noreferrer\" style=\"display:inline-block;background-color:#060A2D;color:#EFB51E;text-decoration:none;font-weight:bold;font-size:15px;padding:13px 26px;border-radius:999px;border:2px solid #EFB51E;\">
                      Open Prop 19 Scenario →
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style=\"background-color:#F8FAFC;padding:16px 26px;border-top:1px solid #E2E8F0;font-size:12px;color:#475569;line-height:1.5;\">
              <strong style=\"color:#060A2D;\">David Sider</strong> (NMLS #254108 · CA DRE #01193796) &amp;
              <strong style=\"color:#060A2D;\">Rakesh Jain</strong> (NMLS #240594 · CA DRE #01336748)<br/>
              Insider Mortgage powered by C2 Financial Corporation (NMLS #135622) · (858) 848-5653 ·
              <a href=\"mailto:dsrj@insidermtg.com\" style=\"color:#0468E9;\">dsrj@insidermtg.com</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>";

$subject = "California Prop 19 Scenario: {$scenarioName}";
$fromAddress = 'noreply@insidermortgage.com';
$replyTo = $shareWithTeam ? $senderEmail : 'dsrj@insidermtg.com';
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
        error_log('send-prop19-scenario.php: SMTP password file missing or empty');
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
    $msgId = '<prop19-' . bin2hex(random_bytes(8)) . '@insidermortgage.com>';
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
