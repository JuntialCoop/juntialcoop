<?php
// Intermediario de juntial.es/tiktok -> escenario de Make «TikTok · Backend web».
// El navegador llama a /api/tiktok y este script reenvía la petición al webhook
// de Make desde el servidor (sin problemas de CORS). Make valida el PIN y es
// quien guarda los tokens de TikTok; aquí no se almacena ningún secreto.

header('Content-Type: application/json; charset=utf-8');
header('X-Robots-Tag: noindex, nofollow');

$makeUrl = getenv('TIKTOK_MAKE_WEBHOOK') ?: 'https://hook.eu1.make.com/8cjbl8mx5wc6059llfqlxvufds36ue6w';

function respond($code, $data) {
  http_response_code($code);
  echo json_encode($data);
  exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
  respond(405, ['error' => 'method_not_allowed']);
}

$raw = file_get_contents('php://input');
if (strlen($raw) > 20000) {
  respond(413, ['error' => 'payload_too_large']);
}
$in = json_decode($raw, true);
if (!is_array($in)) {
  respond(400, ['error' => 'invalid_json']);
}

$str = function ($k, $max) use ($in) {
  return isset($in[$k]) && is_string($in[$k]) ? mb_substr(trim($in[$k]), 0, $max) : '';
};
$bool = function ($k) use ($in) {
  return !empty($in[$k]) && $in[$k] !== 'false';
};

$action = $str('action', 20);
if (!in_array($action, ['creator_info', 'publish', 'status'], true)) {
  respond(400, ['error' => 'invalid_action']);
}
$pin = $str('pin', 20);
if ($pin === '') {
  respond(401, ['error' => 'invalid_pin']);
}

$payload = ['action' => $action, 'pin' => $pin];

if ($action === 'publish') {
  $privacy = $str('privacy_level', 40);
  $allowed = ['PUBLIC_TO_EVERYONE', 'MUTUAL_FOLLOW_FRIENDS', 'FOLLOWER_OF_CREATOR', 'SELF_ONLY'];
  if (!in_array($privacy, $allowed, true)) {
    respond(400, ['error' => 'invalid_privacy_level']);
  }
  $videoUrl = $str('video_url', 2000);
  if (strpos($videoUrl, 'https://') !== 0) {
    respond(400, ['error' => 'invalid_video_url']);
  }
  $payload += [
    'video_url' => $videoUrl,
    'title' => $str('title', 2200),
    'privacy_level' => $privacy,
    'disable_comment' => $bool('disable_comment') ? 'true' : 'false',
    'disable_duet' => $bool('disable_duet') ? 'true' : 'false',
    'disable_stitch' => $bool('disable_stitch') ? 'true' : 'false',
    'brand_content_toggle' => $bool('brand_content_toggle') ? 'true' : 'false',
    'brand_organic_toggle' => $bool('brand_organic_toggle') ? 'true' : 'false',
  ];
}

if ($action === 'status') {
  $publishId = $str('publish_id', 64);
  if ($publishId === '') {
    respond(400, ['error' => 'missing_publish_id']);
  }
  $payload['publish_id'] = $publishId;
}

$ch = curl_init($makeUrl);
curl_setopt_array($ch, [
  CURLOPT_POST => true,
  CURLOPT_POSTFIELDS => json_encode($payload),
  CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
  CURLOPT_RETURNTRANSFER => true,
  CURLOPT_TIMEOUT => 300,
]);
$body = curl_exec($ch);
$status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
$err = curl_error($ch);
curl_close($ch);

if ($body === false) {
  respond(502, ['error' => 'backend_unreachable', 'detail' => $err]);
}

$decoded = json_decode($body, true);
if (!is_array($decoded)) {
  // Make responde texto plano ("Accepted") si el escenario está inactivo.
  respond(502, ['error' => 'backend_not_ready', 'detail' => mb_substr($body, 0, 200)]);
}

http_response_code($status ?: 200);
echo $body;
