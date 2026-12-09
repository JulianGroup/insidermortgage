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
    $noteHtml = "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"border-collapse:collapse;\">"
        . "<tr><td style=\"padding:12px 14px;background-color:#EFF6FF;border-left:4px solid #0468E9;font-size:13px;line-height:1.5;color:#1E293B;\">"
        . "<div style=\"font-size:11px;font-weight:bold;letter-spacing:0.6px;text-transform:uppercase;color:#060A2D;margin-bottom:4px;\">Personal Note</div>"
        . "{$safeNote}"
        . "</td></tr>"
        . "<tr><td height=\"18\" style=\"font-size:0;line-height:0;\">&nbsp;</td></tr>"
        . "</table>";
}

$locationDetail = "{$rateDisplay}%";
if ($replacementZip !== '' && $replacementCounty !== '') {
    $locationDetail = "{$rateDisplay}% (ZIP " . esc($replacementZip) . " &middot; " . esc($replacementCounty) . ")";
} elseif ($replacementZip !== '') {
    $locationDetail = "{$rateDisplay}% (ZIP " . esc($replacementZip) . ")";
}

$summaryItems = [];
if ($address !== '') {
    $summaryItems[] = ['Departing Residence', esc($address)];
}
$summaryItems[] = ['Current Net Taxable Value (Prop 13 Base)', fmt_currency($originalBase)];
$summaryItems[] = ['Timing of Replacement Purchase', esc($timingLabel)];
$summaryItems[] = ['Est. / Actual Sale Price', fmt_currency($origSale)];
$summaryItems[] = ['Est. / Actual Purchase Price', fmt_currency($newPurchase)];
$summaryItems[] = ['Replacement Est. Ad Valorem Tax Rate', $locationDetail];
if ($melloRoos > 0) {
    $summaryItems[] = ['Est. Annual Mello-Roos / Special Assessments', fmt_currency($melloRoos) . '/yr'];
}

$summaryRowsHtml = '';
$totalRows = count($summaryItems);
foreach ($summaryItems as $idx => $item) {
    $rowBg = ($idx % 2 === 0) ? '#FFFFFF' : '#F8FAFC';
    $borderBottom = ($idx < $totalRows - 1) ? 'border-bottom:1px solid #E2E8F0;' : '';
    $summaryRowsHtml .= "<tr bgcolor=\"{$rowBg}\" style=\"background-color:{$rowBg};\">"
        . "<td style=\"padding:8px 12px;{$borderBottom}color:#475569;font-size:13px;line-height:1.35;\">{$item[0]}</td>"
        . "<td align=\"right\" style=\"padding:8px 12px;{$borderBottom}text-align:right;font-weight:bold;color:#0F172A;font-size:13px;line-height:1.35;\">{$item[1]}</td>"
        . "</tr>";
}

$prop19BaseNote = $isBuyUp
    ? "Adjusted Base: " . fmt_currency($newAssessedBase) . " (" . fmt_currency($originalBase) . " + " . fmt_currency($buyUpDifference) . " buy-up)"
    : "100% Transferred Base: " . fmt_currency($newAssessedBase);

$buyFirstNoteHtml = '';
if (abs($timingMultiplier - 1.0) < 0.001) {
    $buyFirstNoteHtml = "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"border-collapse:collapse;\">"
        . "<tr><td height=\"14\" style=\"font-size:0;line-height:0;\">&nbsp;</td></tr>"
        . "<tr><td bgcolor=\"#FEFCE8\" style=\"padding:12px 14px;background-color:#FEFCE8;border:1px solid #FDE68A;border-left:4px solid #D97706;font-size:12.5px;color:#334155;line-height:1.5;\">"
        . "<strong style=\"color:#060A2D;\">Buying Before Selling Reminder:</strong> Your departing primary residence must sell within <strong>2 years</strong> of buying the replacement home to qualify for Prop 19. Full market-value taxes apply on the new home until the original home sells (no retroactive refund), and Form BOE-19-B is filed after both escrows close."
        . "</td></tr>"
        . "</table>";
}

$safeScenarioTitle = esc($scenarioName);
$safeShareUrl = esc($shareUrl);
$logoUrl = 'https://insidermortgage.com/images/logo-white.png';

$htmlBody = "<!DOCTYPE html>
<html>
<head>
  <meta charset=\"UTF-8\" />
  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\" />
</head>
<body style=\"margin:0;padding:0;background-color:#F1F5F9;font-family:Arial,Helvetica,sans-serif;color:#1E293B;\">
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
                    <div style=\"font-size:19px;font-weight:bold;letter-spacing:0.6px;line-height:1.2;text-transform:uppercase;color:#EFB51E;margin-bottom:6px;font-family:Arial,Helvetica,sans-serif;\">
                      CALIFORNIA PROPOSITION 19<br/>CALCULATOR
                    </div>
                    <div style=\"margin:0;font-size:15px;font-weight:bold;line-height:1.3;color:#FFFFFF;font-family:Arial,Helvetica,sans-serif;\">
                      Scenario: {$safeScenarioTitle}
                    </div>
                  </td>
                  <td valign=\"middle\" align=\"right\" width=\"180\" style=\"width:180px;text-align:right;\">
                    <a href=\"https://insidermortgage.com/\" target=\"_blank\" rel=\"noopener noreferrer\" style=\"text-decoration:none;\">
                      <img src=\"{$logoUrl}\" alt=\"Insider Mortgage\" width=\"175\" height=\"38\" border=\"0\" style=\"display:block;width:175px;height:38px;border:0;outline:none;text-decoration:none;margin-left:auto;\" />
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style=\"padding:22px 24px 24px;\">
              <!-- Intro -->
              <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"border-collapse:collapse;\">
                <tr>
                  <td style=\"font-size:14px;line-height:1.55;color:#334155;\">
                    Here is your customized <strong style=\"color:#060A2D;\">California Proposition 19</strong> property tax transfer estimate from Insider Mortgage. Below you&rsquo;ll find your property assumptions, estimated first-year and 10-year tax savings, and a button to reopen or adjust these numbers anytime.
                  </td>
                </tr>
                <tr><td height=\"16\" style=\"font-size:0;line-height:0;\">&nbsp;</td></tr>
              </table>

              {$noteHtml}

              <!-- Section 1: Summary -->
              <div style=\"font-size:13px;font-weight:bold;color:#060A2D;text-transform:uppercase;letter-spacing:0.6px;margin:0 0 8px;\">
                1. Property &amp; Relocation Summary
              </div>
              <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"border-collapse:collapse;border:1px solid #CBD5E1;\">
                <tbody>
                  {$summaryRowsHtml}
                </tbody>
              </table>

              <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\">
                <tr><td height=\"20\" style=\"font-size:0;line-height:0;\">&nbsp;</td></tr>
              </table>

              <!-- Section 2: Side-by-Side Comparison + Hero Savings -->
              <div style=\"font-size:13px;font-weight:bold;color:#060A2D;text-transform:uppercase;letter-spacing:0.6px;margin:0 0 10px;\">
                2. Estimated Prop 19 Property Tax Savings
              </div>

              <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"border-collapse:collapse;\">
                <tr>
                  <td width=\"48.5%\" valign=\"top\" bgcolor=\"#F8FAFC\" style=\"width:48.5%;padding:12px 14px;background-color:#F8FAFC;border:1px solid #CBD5E1;\">
                    <div style=\"font-size:11px;font-weight:bold;color:#64748B;text-transform:uppercase;letter-spacing:0.4px;\">Without Prop 19</div>
                    <div style=\"font-size:12px;color:#475569;margin-top:2px;\">Standard Market Reassessment</div>
                    <div style=\"margin-top:8px;font-size:18px;font-weight:bold;color:#0F172A;\">" . fmt_currency($standardTax) . " <span style=\"font-size:13px;font-weight:normal;color:#475569;\">/ yr</span></div>
                    <div style=\"margin-top:2px;font-size:12px;color:#64748B;\">(" . fmt_currency($standardTax / 12) . "/mo)</div>
                  </td>
                  <td width=\"3%\" style=\"width:3%;font-size:0;line-height:0;\">&nbsp;</td>
                  <td width=\"48.5%\" valign=\"top\" bgcolor=\"#F8FAFC\" style=\"width:48.5%;padding:12px 14px;background-color:#F8FAFC;border:1px solid #060A2D;\">
                    <div style=\"font-size:11px;font-weight:bold;color:#060A2D;text-transform:uppercase;letter-spacing:0.4px;\">With Prop 19</div>
                    <div style=\"font-size:12px;color:#475569;margin-top:2px;\">Transferred Property Tax</div>
                    <div style=\"margin-top:8px;font-size:18px;font-weight:bold;color:#060A2D;\">" . fmt_currency($prop19Tax) . " <span style=\"font-size:13px;font-weight:normal;color:#475569;\">/ yr</span></div>
                    <div style=\"margin-top:2px;font-size:12px;color:#64748B;\">(" . fmt_currency($prop19Tax / 12) . "/mo)</div>
                    <div style=\"margin-top:6px;font-size:11.5px;color:#475569;line-height:1.35;\">{$prop19BaseNote}</div>
                  </td>
                </tr>
              </table>

              <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\">
                <tr><td height=\"12\" style=\"font-size:0;line-height:0;\">&nbsp;</td></tr>
              </table>

              <!-- Highlighted Green Savings Box -->
              <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"border-collapse:collapse;\">
                <tr>
                  <td bgcolor=\"#F0FDF4\" style=\"padding:14px 16px;background-color:#F0FDF4;border:2px solid #86EFAC;\">
                    <div style=\"font-size:11px;font-weight:bold;color:#166534;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:8px;\">
                      Estimated Prop 19 Tax Savings
                    </div>
                    <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"border-collapse:collapse;\">
                      <tr>
                        <td width=\"50%\" valign=\"top\" style=\"width:50%;padding-right:10px;\">
                          <div style=\"font-size:12px;color:#166534;\">First-Year Savings</div>
                          <div style=\"font-size:20px;font-weight:bold;color:#15803D;margin-top:2px;\">" . fmt_currency($annualSavings) . " <span style=\"font-size:13px;font-weight:normal;\">/ yr</span></div>
                          <div style=\"font-size:12px;color:#166534;margin-top:2px;\">(" . fmt_currency($monthlySavings) . "/mo)</div>
                        </td>
                        <td width=\"50%\" valign=\"top\" style=\"width:50%;padding-left:12px;border-left:1px solid #BBF7D0;\">
                          <div style=\"font-size:12px;color:#166534;\">10-Year Projected Savings</div>
                          <div style=\"font-size:20px;font-weight:bold;color:#15803D;margin-top:2px;\">" . fmt_currency($cumulativeSavings) . "</div>
                          <div style=\"font-size:11.5px;color:#166534;margin-top:2px;\">With 2% annual Prop 13 cap</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              {$buyFirstNoteHtml}

              <!-- Bulletproof CTA Button -->
              <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\">
                <tr><td height=\"22\" style=\"font-size:0;line-height:0;\">&nbsp;</td></tr>
                <tr>
                  <td align=\"center\">
                    <table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" style=\"border-collapse:separate;\">
                      <tr>
                        <td align=\"center\" bgcolor=\"#060A2D\" style=\"background-color:#060A2D;border:2px solid #EFB51E;border-radius:8px;padding:12px 28px;\">
                          <a href=\"{$safeShareUrl}\" target=\"_blank\" rel=\"noopener noreferrer\" style=\"font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;color:#EFB51E;text-decoration:none;display:inline-block;\">
                            <span style=\"color:#EFB51E;text-decoration:none;\">Open Prop 19 Scenario &rarr;</span>
                          </a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td bgcolor=\"#F8FAFC\" style=\"background-color:#F8FAFC;padding:16px 24px;border-top:1px solid #E2E8F0;font-size:12px;color:#475569;line-height:1.55;\">
              <strong style=\"color:#060A2D;\">David Sider</strong> (NMLS #254108 &middot; CA DRE #01193796) &amp;
              <strong style=\"color:#060A2D;\">Rakesh Jain</strong> (NMLS #240594 &middot; CA DRE #01336748)<br/>
              Insider Mortgage powered by C2 Financial Corporation (NMLS #135622) &middot; (858) 848-5653 &middot;
              <a href=\"mailto:dsrj@insidermtg.com\" style=\"color:#0468E9;text-decoration:underline;\">dsrj@insidermtg.com</a>
              <div style=\"margin-top:8px;font-size:11px;color:#64748B;line-height:1.45;\">
                Estimates are for informational purposes only based on California Proposition 19 guidelines. Confirm final eligibility and property tax assessment with your County Assessor or a qualified California tax advisor.
              </div>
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
