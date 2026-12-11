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

// Llama al webhook de Make y devuelve [status, body].
function callMake($url, $payload) {
  $ch = curl_init($url);
  curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_POSTFIELDS => json_encode($payload),
    CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 120,
  ]);
  $body = curl_exec($ch);
  $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
  $err = curl_error($ch);
  curl_close($ch);
  if ($body === false) {
    respond(502, ['error' => 'backend_unreachable', 'detail' => $err]);
  }
  return [$status, $body];
}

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
  @set_time_limit(600);

  // 1. Descargar el vídeo al servidor (Make no admite archivos grandes en el plan actual).
  $tmp = tempnam(sys_get_temp_dir(), 'ttv');
  $fh = fopen($tmp, 'w+b');
  $dl = curl_init($videoUrl);
  curl_setopt_array($dl, [
    CURLOPT_FILE => $fh,
    CURLOPT_FOLLOWLOCATION => true,
    CURLOPT_MAXREDIRS => 5,
    CURLOPT_TIMEOUT => 300,
    CURLOPT_FAILONERROR => true,
  ]);
  $ok = curl_exec($dl);
  $dlErr = curl_error($dl);
  $dlType = (string) curl_getinfo($dl, CURLINFO_CONTENT_TYPE);
  curl_close($dl);
  fflush($fh);
  clearstatcache(true, $tmp);
  $size = filesize($tmp);
  $cleanup = function () use ($fh, $tmp) {
    if (is_resource($fh)) fclose($fh);
    @unlink($tmp);
  };
  if (!$ok || !$size) {
    $cleanup();
    respond(400, ['error' => 'video_download_failed', 'detail' => $dlErr]);
  }
  if (stripos($dlType, 'text/html') === 0) {
    $cleanup();
    respond(400, ['error' => 'video_url_is_not_a_direct_download']);
  }
  if ($size > 1024 * 1024 * 1024) {
    $cleanup();
    respond(413, ['error' => 'video_too_large']);
  }

  // 2. Trozos según TikTok: hasta 64 MB va entero (un solo trozo del tamaño del vídeo);
  //    si es mayor, trozos de 10 MB y el último absorbe el resto.
  $chunk = 10 * 1024 * 1024;
  if ($size <= 64 * 1024 * 1024) {
    $chunkSize = $size;
    $chunks = 1;
  } else {
    $chunkSize = $chunk;
    $chunks = max(1, intdiv($size, $chunkSize));
  }

  // 3. Make pide a TikTok la URL de subida (con el token guardado allí).
  $payload += [
    'title' => $str('title', 2200),
    'privacy_level' => $privacy,
    'disable_comment' => $bool('disable_comment') ? 'true' : 'false',
    'disable_duet' => $bool('disable_duet') ? 'true' : 'false',
    'disable_stitch' => $bool('disable_stitch') ? 'true' : 'false',
    'brand_content_toggle' => $bool('brand_content_toggle') ? 'true' : 'false',
    'brand_organic_toggle' => $bool('brand_organic_toggle') ? 'true' : 'false',
    'video_size' => $size,
    'chunk_size' => $chunkSize,
    'total_chunk_count' => $chunks,
  ];
  $payload['action'] = 'init_upload';
  [$st, $body] = callMake($makeUrl, $payload);
  $init = json_decode($body, true);
  if (!is_array($init)) {
    $cleanup();
    respond(502, ['error' => 'backend_not_ready', 'detail' => mb_substr($body, 0, 200)]);
  }
  if (($init['error'] ?? '') === 'invalid_pin') {
    $cleanup();
    respond(401, ['error' => 'invalid_pin']);
  }
  $uploadUrl = $init['data']['upload_url'] ?? '';
  $publishId = $init['data']['publish_id'] ?? '';
  if (!$uploadUrl || !$publishId) {
    $cleanup();
    $code = $init['error']['code'] ?? 'init_failed';
    respond(502, ['error' => $code, 'detail' => $init['error']['message'] ?? '']);
  }

  // 4. Subir los trozos directamente a TikTok.
  $mime = preg_match('/\.mov(\?|$)/i', $videoUrl) ? 'video/quicktime' : 'video/mp4';
  for ($i = 0; $i < $chunks; $i++) {
    $start = $i * $chunkSize;
    $end = ($i === $chunks - 1) ? $size - 1 : $start + $chunkSize - 1;
    $len = $end - $start + 1;
    fseek($fh, $start);
    $data = '';
    while (strlen($data) < $len && !feof($fh)) {
      $data .= fread($fh, min(1048576, $len - strlen($data)));
    }
    $up = curl_init($uploadUrl);
    curl_setopt_array($up, [
      CURLOPT_CUSTOMREQUEST => 'PUT',
      CURLOPT_POSTFIELDS => $data,
      CURLOPT_HTTPHEADER => [
        'Content-Type: ' . $mime,
        'Content-Length: ' . $len,
        "Content-Range: bytes $start-$end/$size",
      ],
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_TIMEOUT => 300,
    ]);
    $upBody = curl_exec($up);
    $upStatus = curl_getinfo($up, CURLINFO_HTTP_CODE);
    $upErr = curl_error($up);
    curl_close($up);
    unset($data);
    if ($upBody === false || $upStatus >= 300) {
      $cleanup();
      respond(502, [
        'error' => 'upload_failed',
        'detail' => $upErr ?: ('HTTP ' . $upStatus . ' ' . mb_substr((string) $upBody, 0, 200)),
        'chunk' => $i + 1,
      ]);
    }
  }
  $cleanup();
  respond(200, ['ok' => true, 'publish_id' => $publishId]);
}

if ($action === 'status') {
  $publishId = $str('publish_id', 64);
  if ($publishId === '') {
    respond(400, ['error' => 'missing_publish_id']);
  }
  $payload['publish_id'] = $publishId;
}

[$status, $body] = callMake($makeUrl, $payload);

$decoded = json_decode($body, true);
if (!is_array($decoded)) {
  // Make responde texto plano ("Accepted") si el escenario está inactivo.
  respond(502, ['error' => 'backend_not_ready', 'detail' => mb_substr($body, 0, 200)]);
}

http_response_code($status ?: 200);
echo $body;
