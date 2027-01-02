<?php
/**
 * Native DreamHost Branded HTML Activity Alert Emailer for Insider HomeSearch
 *
 * Sends LO Activity Alerts exclusively to dsrj@insidermtg.com when a buyer or agent:
 *   - Adds a new property
 *   - Lands in "Exceeds Limit" on a property (with exact cash/reserves/DTI shortfall)
 *   - Logs back into HomeSearch after 7+ days of inactivity
 *   - Submits a Pre-Approval Letter request
 *
 * Uses the exact same authenticated SSL SMTP (smtp.dreamhost.com:465) and
 * insidermortgage-secrets/smtp.password setup as send-rental-scenario.php.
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

// Per-IP rate limiting (max 30 alerts per 10 minutes)
$clientIp = preg_replace('/[^a-fA-F0-9\.\:]/', '_', (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown'));
$rateFile = sys_get_temp_dir() . '/im_hs_alert_' . md5($clientIp) . '.json';
$now = time();
$window = 600;
$maxRequests = 30;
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
    echo json_encode(['status' => 'error', 'message' => 'Rate limit exceeded']);
    exit;
}
$timestamps[] = $now;
@file_put_contents($rateFile, json_encode($timestamps));

function hs_clean($val) {
    return trim(str_replace(["\r", "\n"], ' ', (string)$val));
}

function hs_esc($val) {
    return htmlspecialchars((string)$val, ENT_QUOTES, 'UTF-8');
}

// Hardcoded internal LO recipient (never accepts arbitrary external To: addresses)
$recipient = 'dsrj@insidermtg.com';

$alertType = hs_clean($data['alertType'] ?? 'property_added');
$allowedTypes = ['property_added', 'exceeds_limit', 'buyer_returned', 'preapproval_requested'];
if (!in_array($alertType, $allowedTypes, true)) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => 'Invalid alertType']);
    exit;
}

$workspaceName = hs_clean($data['workspaceName'] ?? 'HomeSearch Buyer');
$actorLabel = hs_clean($data['actorLabel'] ?? 'Buyer');
$headline = hs_clean($data['headline'] ?? 'HomeSearch Buyer Activity');
$summary = trim((string)($data['summary'] ?? ''));
$talkingPoint = trim((string)($data['talkingPoint'] ?? ''));
$portalLink = hs_clean($data['portalLink'] ?? 'https://insidermortgage.com/admin/homebuyer-portal/');
if (strpos($portalLink, 'https://insidermortgage.com/') !== 0) {
    $portalLink = 'https://insidermortgage.com/admin/homebuyer-portal/';
}

$metrics = is_array($data['metrics'] ?? null) ? array_slice($data['metrics'], 0, 8) : [];

$badgeMap = [
    'exceeds_limit' => ['label' => 'ACTION NEEDED · EXCEEDS LIMIT', 'bg' => '#FEE2E2', 'fg' => '#B91C1C', 'accent' => '#DC2626'],
    'property_added' => ['label' => 'NEW PROPERTY ADDED', 'bg' => '#DBEAFE', 'fg' => '#1D4ED8', 'accent' => '#0468E9'],
    'buyer_returned' => ['label' => 'BUYER BACK ACTIVE (7+ DAYS)', 'bg' => '#FEF3C7', 'fg' => '#B45309', 'accent' => '#D97706'],
    'preapproval_requested' => ['label' => 'PRE-APPROVAL LETTER REQUESTED', 'bg' => '#DCFCE7', 'fg' => '#15803D', 'accent' => '#16A34A'],
];
$badge = $badgeMap[$alertType];

$subjectPrefix = [
    'exceeds_limit' => '[Action Needed] ',
    'property_added' => '[HomeSearch] ',
    'buyer_returned' => '[Check-In] ',
    'preapproval_requested' => '[Pre-Approval Request] ',
][$alertType];
$subject = $subjectPrefix . $workspaceName . ' — ' . $headline;

$metricsHtml = '';
if (count($metrics) > 0) {
    $rows = '';
    foreach ($metrics as $m) {
        $mLabel = hs_esc($m['label'] ?? '');
        $mValue = hs_esc($m['value'] ?? '');
        if ($mLabel === '' && $mValue === '') continue;
        $rows .= "<tr>"
            . "<td style=\"padding:7px 10px;border-bottom:1px solid #E2E8F0;font-size:13px;color:#475569;font-weight:600;\">{$mLabel}</td>"
            . "<td style=\"padding:7px 10px;border-bottom:1px solid #E2E8F0;font-size:14px;color:#060A2D;font-weight:700;text-align:right;\">{$mValue}</td>"
            . "</tr>";
    }
    if ($rows !== '') {
        $metricsHtml = "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"margin:16px 0;border:1px solid #E2E8F0;border-radius:10px;border-collapse:separate;overflow:hidden;background:#F8FAFC;\">{$rows}</table>";
    }
}

$talkingPointHtml = '';
if ($talkingPoint !== '') {
    $safeTip = nl2br(hs_esc($talkingPoint));
    $talkingPointHtml = "<div style=\"margin:16px 0;padding:13px 16px;background:#EFF6FF;border-left:4px solid #0468E9;border-radius:0 8px 8px 0;font-size:14px;line-height:1.55;color:#1E293B;\">"
        . "<strong style=\"color:#060A2D;\">Suggested Call / Text Talking Point:</strong><br/>&ldquo;{$safeTip}&rdquo;"
        . "</div>";
}

$safeSummary = nl2br(hs_esc($summary));
$safeWorkspace = hs_esc($workspaceName);
$safeActor = hs_esc($actorLabel);
$safeHeadline = hs_esc($headline);
$safePortalLink = hs_esc($portalLink);
$safeBadgeLabel = hs_esc($badge['label']);

$htmlBody = "<!DOCTYPE html><html><head><meta charset=\"UTF-8\"></head><body style=\"margin:0;padding:0;background:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;\">"
    . "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"background:#F1F5F9;padding:24px 12px;\">"
    . "<tr><td align=\"center\">"
    . "<table role=\"presentation\" width=\"600\" cellspacing=\"0\" cellpadding=\"0\" style=\"max-width:600px;width:100%;background:#FFFFFF;border-radius:14px;overflow:hidden;border:1px solid #E2E8F0;\">"
    . "<tr><td style=\"background:#060A2D;padding:20px 24px;border-bottom:4px solid {$badge['accent']};\">"
    . "<div style=\"font-size:12px;font-weight:700;letter-spacing:0.06em;color:#93C5FD;text-transform:uppercase;\">Insider HomeSearch · LO Activity Alert</div>"
    . "<div style=\"font-size:20px;font-weight:800;color:#FFFFFF;margin-top:4px;\">{$safeWorkspace}</div>"
    . "</td></tr>"
    . "<tr><td style=\"padding:22px 24px;\">"
    . "<span style=\"display:inline-block;padding:4px 10px;border-radius:999px;background:{$badge['bg']};color:{$badge['fg']};font-size:11px;font-weight:800;letter-spacing:0.04em;\">{$safeBadgeLabel}</span>"
    . "<h2 style=\"margin:12px 0 6px;font-size:18px;color:#060A2D;\">{$safeHeadline}</h2>"
    . "<div style=\"font-size:13px;color:#64748B;margin-bottom:12px;\">Triggered by: <strong>{$safeActor}</strong></div>"
    . "<div style=\"font-size:14px;line-height:1.55;color:#334155;\">{$safeSummary}</div>"
    . $metricsHtml
    . $talkingPointHtml
    . "<div style=\"margin-top:20px;\">"
    . "<a href=\"{$safePortalLink}\" style=\"display:inline-block;background:#0468E9;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:11px 20px;border-radius:8px;\">Open in LO HomeSearch Desk &rarr;</a>"
    . "</div>"
    . "</td></tr>"
    . "<tr><td style=\"padding:14px 24px;background:#F8FAFC;border-top:1px solid #E2E8F0;font-size:11px;color:#64748B;\">"
    . "Internal Loan Officer notification from Insider HomeSearch (insidermortgage.com). Borrower financial details are never shared with real estate agents."
    . "</td></tr>"
    . "</table></td></tr></table></body></html>";

$smtpError = '';
$sent = hs_send_smtp_direct([$recipient], $recipient, $subject, $htmlBody, 'noreply@insidermortgage.com', $smtpError);
$transport = $sent ? 'smtp' : 'none';

if (!$sent) {
    $fromAddress = 'noreply@insidermortgage.com';
    $encodedBody = chunk_split(base64_encode($htmlBody));
    $headers = "MIME-Version: 1.0\r\n";
    $headers .= "Content-Type: text/html; charset=UTF-8\r\n";
    $headers .= "Content-Transfer-Encoding: base64\r\n";
    $headers .= "From: Insider HomeSearch <{$fromAddress}>\r\n";
    $sent = @mail($recipient, $subject, $encodedBody, $headers, "-f{$fromAddress}");
    if ($sent) {
        $transport = 'mail';
    }
}

if ($sent) {
    echo json_encode(['status' => 'success', 'recipient' => $recipient, 'transport' => $transport]);
} else {
    http_response_code(500);
    echo json_encode([
        'status' => 'error',
        'message' => 'Unable to send LO alert email right now.',
        'detail' => $smtpError,
    ]);
}

function hs_send_smtp_direct($recipientList, $toHeader, $subject, $htmlBody, $replyTo, &$errorOut = '') {
    $host = 'smtp.dreamhost.com';
    $port = 465;
    $user = 'noreply@insidermortgage.com';
    $passFile = dirname(__DIR__) . '/insidermortgage-secrets/smtp.password';
    $pass = is_readable($passFile) ? trim((string) file_get_contents($passFile)) : '';
    if ($pass === '') {
        $errorOut = 'smtp.password missing or unreadable';
        error_log('send-homesearch-alert.php: SMTP password file missing or empty');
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
    $msgId = '<hs-alert-' . bin2hex(random_bytes(8)) . '@insidermortgage.com>';
    $msg = "Date: {$dateHeader}\r\n";
    $msg .= "Message-ID: {$msgId}\r\n";
    $msg .= "From: Insider HomeSearch <{$user}>\r\n";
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
