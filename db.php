<?php
$config = require __DIR__ . '/.env.php';

if (!is_array($config)) {
  http_response_code(500);
  header('Content-Type: text/plain; charset=utf-8');
  echo "Config inválido: .env.php debe devolver un array PHP (usa '<?php return [ ... ];').";
  exit;
}

/** Conexión PDO singleton */
function db(): PDO {
  static $pdo = null;
  global $config;
  if ($pdo === null) {
    $dsn = "mysql:host={$config['DB_HOST']};dbname={$config['DB_NAME']};charset=utf8mb4";
    $pdo = new PDO($dsn, $config['DB_USER'], $config['DB_PASS'], [
      PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
      PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
  }
  return $pdo;
}

/** CORS para respuestas que SÍ pasan por PHP */
function cors(): void {
  global $config;
  header('Access-Control-Allow-Origin: ' . ($config['ALLOW_ORIGIN'] ?? '*'));
  header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
  header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');
  // Para que el front pueda leer Content-Disposition en descargas
  header('Access-Control-Expose-Headers: Content-Disposition');
}

/** Helper JSON */
function json($data, int $code=200): void {
  http_response_code($code);
  header('Content-Type: application/json; charset=utf-8');
  echo json_encode($data);
  exit;
}

/** Autenticación por Bearer <api_key> */
function auth_user_id(): ?int {
  $hdr = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
  if (stripos($hdr, 'Bearer ') === 0) {
    $token = substr($hdr, 7);
    $pdo = db();
    $stmt = $pdo->prepare('SELECT id FROM users WHERE api_key = ? LIMIT 1');
    $stmt->execute([$token]);
    $u = $stmt->fetch();
    if ($u) return (int)$u['id'];
  }
  return null;
}
