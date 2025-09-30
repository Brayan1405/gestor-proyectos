<?php
require __DIR__ . '/db.php';

/* PDF via Composer (setasign/fpdf) */
require __DIR__ . '/vendor/autoload.php';

cors(); // CORS para todas las respuestas que pasan por PHP

$pdo    = db();
$path   = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$method = $_SERVER['REQUEST_METHOD'];
$body   = json_decode(file_get_contents('php://input'), true) ?? [];

/* ---- Normaliza $path quitando el directorio base dinámicamente ---- */
$base = rtrim(dirname($_SERVER['SCRIPT_NAME']), '/');
if ($base && strpos($path, $base) === 0) {
  $path = substr($path, strlen($base));
}

/* ========================= Helpers ========================= */
function is_valid_date($s) {
  $d = DateTime::createFromFormat('Y-m-d', $s);
  return $d && $d->format('Y-m-d') === $s;
}
function default_range(&$from, &$to) {
  if (!$from || !is_valid_date($from)) $from = date('Y-m-01');
  if (!$to   || !is_valid_date($to))   $to   = date('Y-m-t');
}
function qget($key) { // '', 'undefined', 'null' => null
  if (!isset($_GET[$key])) return null;
  $v = trim((string)$_GET[$key]);
  $lv = strtolower($v);
  if ($v === '' || $lv === 'undefined' || $lv === 'null') return null;
  return $v;
}
function ym_bounds($ym) {
  if (!preg_match('/^\d{4}-\d{2}$/', $ym)) return null;
  try {
    $d1 = new DateTime($ym . '-01');
    return [$d1->format('Y-m-01'), $d1->format('Y-m-t')];
  } catch (Exception $e) { return null; }
}
// Asegura categorías "Transferencia" IN y OUT
function ensure_transfer_categories(PDO $pdo, int $user_id): array {
  $color = '#6c757d';
  // OUT
  $stmt = $pdo->prepare("SELECT id FROM categories WHERE user_id=? AND name='Transferencia' AND kind='OUT' LIMIT 1");
  $stmt->execute([$user_id]);
  $out_id = $stmt->fetchColumn();
  if (!$out_id) {
    $pdo->prepare("INSERT INTO categories (user_id,name,kind,color) VALUES (?,?,?,?)")
        ->execute([$user_id,'Transferencia','OUT',$color]);
    $out_id = (int)$pdo->lastInsertId();
  }
  // IN
  $stmt = $pdo->prepare("SELECT id FROM categories WHERE user_id=? AND name='Transferencia' AND kind='IN' LIMIT 1");
  $stmt->execute([$user_id]);
  $in_id = $stmt->fetchColumn();
  if (!$in_id) {
    $pdo->prepare("INSERT INTO categories (user_id,name,kind,color) VALUES (?,?,?,?)")
        ->execute([$user_id,'Transferencia','IN',$color]);
    $in_id = (int)$pdo->lastInsertId();
  }
  return ['OUT'=>(int)$out_id, 'IN'=>(int)$in_id];
}

/* ========================= Salud ========================= */
if ($path === '/api/health' && $method==='GET') json(['ok'=>true]);

/* ========================= Registro ========================= */
if ($path === '/api/register' && $method==='POST') {
  $name = trim((string)($body['name'] ?? ''));
  $email = trim((string)($body['email'] ?? ''));
  $password = (string)($body['password'] ?? '');

  if ($name==='' || strlen($name)>100) json(['error'=>'Nombre requerido (1-100)'], 400);
  if (!filter_var($email, FILTER_VALIDATE_EMAIL)) json(['error'=>'Email inválido'], 400);
  if (strlen($password) < 6) json(['error'=>'Password mínimo 6'], 400);

  $stmt=$pdo->prepare('SELECT id FROM users WHERE email=? LIMIT 1');
  $stmt->execute([$email]);
  if ($stmt->fetch()) json(['error'=>'Email ya registrado'], 409);

  $hash = password_hash($password, PASSWORD_DEFAULT);
  $api  = bin2hex(random_bytes(24));
  $pdo->prepare('INSERT INTO users (name,email,password_hash,api_key) VALUES (?,?,?,?)')
      ->execute([$name,$email,$hash,$api]);

  json(['api_key'=>$api,'user'=>[
    'id'=>$pdo->lastInsertId(),'name'=>$name,'email'=>$email,
    'currency'=>'PEN','date_format'=>'DD/MM/YYYY','timezone'=>'America/Lima'
  ]],201);
}

/* ========================= Login ========================= */
if ($path === '/api/login' && $method==='POST') {
  $email = trim((string)($body['email'] ?? ''));
  $password = (string)($body['password'] ?? '');
  if (!$email || !$password) json(['error'=>'Email y password requeridos'], 400);

  $stmt = $pdo->prepare('SELECT id,name,email,password_hash,api_key,currency,date_format,timezone FROM users WHERE email=? LIMIT 1');
  $stmt->execute([$email]);
  $u = $stmt->fetch();
  $ok = false;
  if ($u) {
    $ok = password_verify($password, $u['password_hash']) || (hash('sha256',$password) === strtolower($u['password_hash']));
  }
  if (!$u || !$ok) json(['error'=>'Credenciales inválidas'], 401);

  if (empty($u['api_key'])) {
    $api = bin2hex(random_bytes(24));
    $pdo->prepare('UPDATE users SET api_key=? WHERE id=?')->execute([$api,$u['id']]);
    $u['api_key'] = $api;
  }

  json(['api_key'=>$u['api_key'],'user'=>[
    'id'=>(int)$u['id'],'name'=>$u['name'],'email'=>$u['email'],
    'currency'=>$u['currency'],'date_format'=>$u['date_format'],'timezone'=>$u['timezone']
  ]]);
}

/* ========================= Rutas protegidas ========================= */
$user_id = auth_user_id();
if (!$user_id && str_starts_with($path, '/api/')) json(['error'=>'Unauthorized'], 401);

/* ========================= Logout ========================= */
if ($path === '/api/logout' && $method==='POST') {
  $pdo->prepare('UPDATE users SET api_key=NULL WHERE id=?')->execute([$user_id]);
  json(['ok'=>true]);
}

/* ========================= Perfil ========================= */
if ($path === '/api/me' && $method==='GET') {
  $stmt = $pdo->prepare('SELECT id,name,email,currency,date_format,timezone FROM users WHERE id=?');
  $stmt->execute([$user_id]);
  json(['user'=>$stmt->fetch()]);
}
if ($path === '/api/me' && $method==='PUT') {
  $name = trim((string)($body['name'] ?? ''));
  $currency = strtoupper(substr((string)($body['currency'] ?? 'PEN'),0,3));
  $date_format = (string)($body['date_format'] ?? 'DD/MM/YYYY');
  $timezone = (string)($body['timezone'] ?? 'America/Lima');

  if ($name==='' || strlen($name)>100) json(['error'=>'Nombre requerido (1-100)'], 400);
  if (!preg_match('/^[A-Z]{3}$/',$currency)) json(['error'=>'Moneda inválida'], 400);

  $pdo->prepare('UPDATE users SET name=?, currency=?, date_format=?, timezone=? WHERE id=?')
      ->execute([$name,$currency,$date_format,$timezone,$user_id]);
  json(['ok'=>true]);
}

/* ========================= Cuentas (accounts) ========================= */
if ($path === '/api/accounts' && $method === 'GET') {
  $stmt = $pdo->prepare('SELECT id, name, type, initial_balance, created_at FROM accounts WHERE user_id=? ORDER BY id DESC');
  $stmt->execute([$user_id]);
  json(['items' => $stmt->fetchAll()]);
}
if ($path === '/api/accounts' && $method === 'POST') {
  $name = trim((string)($body['name'] ?? ''));
  $type = (string)($body['type'] ?? 'cash');
  $initial = (float)($body['initial_balance'] ?? 0);

  if ($name === '' || strlen($name) > 100) json(['error'=>'Nombre requerido (1-100)'], 400);
  if (!in_array($type, ['cash','bank','card','other'], true)) json(['error'=>'Tipo inválido'], 400);

  $pdo->prepare('INSERT INTO accounts (user_id,name,type,initial_balance) VALUES (?,?,?,?)')
      ->execute([$user_id,$name,$type,$initial]);
  json(['id' => (int)$pdo->lastInsertId()], 201);
}
if (preg_match('#^/api/accounts/(\d+)$#', $path, $m) && $method === 'PUT') {
  $id = (int)$m[1];
  $name = trim((string)($body['name'] ?? ''));
  $type = (string)($body['type'] ?? 'cash');
  $initial = (float)($body['initial_balance'] ?? 0);

  if ($name === '' || strlen($name) > 100) json(['error'=>'Nombre requerido (1-100)'], 400);
  if (!in_array($type, ['cash','bank','card','other'], true)) json(['error'=>'Tipo inválido'], 400);

  $ok = $pdo->prepare('UPDATE accounts SET name=?, type=?, initial_balance=? WHERE id=? AND user_id=?')
            ->execute([$name,$type,$initial,$id,$user_id]);
  json(['ok' => (bool)$ok]);
}
if (preg_match('#^/api/accounts/(\d+)$#', $path, $m) && $method === 'DELETE') {
  $id = (int)$m[1];
  $pdo->prepare('DELETE FROM accounts WHERE id=? AND user_id=?')->execute([$id,$user_id]);
  json(['ok'=>true]);
}

/* ========================= Categorías (categories) ========================= */
if ($path === '/api/categories' && $method === 'GET') {
  $kind = qget('kind'); $kind = $kind ? strtoupper($kind) : null;
  if ($kind && !in_array($kind, ['IN','OUT'], true)) json(['error'=>'Parámetro kind inválido'], 400);

  if ($kind) {
    $stmt = $pdo->prepare('SELECT id, name, kind, color, created_at FROM categories WHERE user_id=? AND kind=? ORDER BY name');
    $stmt->execute([$user_id, $kind]);
  } else {
    $stmt = $pdo->prepare('SELECT id, name, kind, color, created_at FROM categories WHERE user_id=? ORDER BY kind, name');
    $stmt->execute([$user_id]);
  }
  json(['items' => $stmt->fetchAll()]);
}
if ($path === '/api/categories' && $method === 'POST') {
  $name = trim((string)($body['name'] ?? ''));
  $kind = strtoupper((string)($body['kind'] ?? ''));
  $color = (string)($body['color'] ?? '#0d6efd');

  if ($name === '' || strlen($name) > 100) json(['error'=>'Nombre requerido (1-100)'], 400);
  if (!in_array($kind, ['IN','OUT'], true)) json(['error'=>'Tipo inválido. Use IN u OUT'], 400);
  if (!preg_match('/^#[0-9A-Fa-f]{6}$/', $color)) json(['error'=>'Color inválido (usa #RRGGBB)'], 400);

  try {
    $pdo->prepare('INSERT INTO categories (user_id, name, kind, color) VALUES (?,?,?,?)')
        ->execute([$user_id, $name, $kind, $color]);
    json(['id' => (int)$pdo->lastInsertId()], 201);
  } catch (PDOException $e) {
    if (($e->errorInfo[1] ?? null) == 1062) json(['error'=>'Ya existe una categoría con ese nombre y tipo'], 409);
    throw $e;
  }
}
if (preg_match('#^/api/categories/(\d+)$#', $path, $m) && $method === 'PUT') {
  $id = (int)$m[1];
  $name = trim((string)($body['name'] ?? ''));
  $kind = strtoupper((string)($body['kind'] ?? ''));
  $color = (string)($body['color'] ?? '#0d6efd');

  if ($name === '' || strlen($name) > 100) json(['error'=>'Nombre requerido (1-100)'], 400);
  if (!in_array($kind, ['IN','OUT'], true)) json(['error'=>'Tipo inválido. Use IN u OUT'], 400);
  if (!preg_match('/^#[0-9A-Fa-f]{6}$/', $color)) json(['error'=>'Color inválido (usa #RRGGBB)'], 400);

  try {
    $pdo->prepare('UPDATE categories SET name=?, kind=?, color=? WHERE id=? AND user_id=?')
        ->execute([$name, $kind, $color, $id, $user_id]);
    json(['ok' => true]);
  } catch (PDOException $e) {
    if (($e->errorInfo[1] ?? null) == 1062) json(['error'=>'Ya existe una categoría con ese nombre y tipo'], 409);
    throw $e;
  }
}
if (preg_match('#^/api/categories/(\d+)$#', $path, $m) && $method === 'DELETE') {
  $id = (int)$m[1];

  $q = $pdo->prepare('SELECT COUNT(*) AS c FROM transactions WHERE user_id=? AND category_id=?');
  $q->execute([$user_id, $id]);
  if ((int)$q->fetch()['c'] > 0) json(['error' => 'No se puede eliminar: hay transacciones vinculadas'], 409);

  $pdo->prepare('DELETE FROM categories WHERE id=? AND user_id=?')->execute([$id, $user_id]);
  json(['ok' => true]);
}

/* ========================= Transacciones (transactions) ========================= */
if ($path === '/api/transactions' && $method === 'GET') {
  $where = ['t.user_id = ?'];
  $params = [$user_id];

  if ($from = qget('from')) { if (!is_valid_date($from)) json(['error'=>'from inválido'], 400); $where[]='t.tdate >= ?'; $params[]=$from; }
  if ($to   = qget('to'))   { if (!is_valid_date($to))   json(['error'=>'to inválido'],   400); $where[]='t.tdate <= ?'; $params[]=$to;   }
  if (($acc=qget('account_id')) !== null) { $where[]='t.account_id=?'; $params[]=(int)$acc; }
  if (($cat=qget('category_id')) !== null){ $where[]='t.category_id=?'; $params[]=(int)$cat; }
  if (($tp=qget('type')) !== null) {
    $tp=strtoupper($tp); if (!in_array($tp,['IN','OUT'],true)) json(['error'=>'type inválido'],400);
    $where[]='t.ttype=?'; $params[]=$tp;
  }

  $limit  = isset($_GET['limit'])  ? max(1, min(500, (int)$_GET['limit'])) : 200;
  $offset = isset($_GET['offset']) ? max(0, (int)$_GET['offset']) : 0;

  $sql = "SELECT t.id, t.tdate, t.ttype, t.amount, t.note,
                 t.account_id, a.name AS account_name,
                 t.category_id, c.name AS category_name, c.kind AS category_kind
          FROM transactions t
          JOIN accounts a  ON a.id=t.account_id  AND a.user_id=t.user_id
          JOIN categories c ON c.id=t.category_id AND c.user_id=t.user_id
          WHERE " . implode(' AND ', $where) . "
          ORDER BY t.tdate DESC, t.id DESC
          LIMIT $limit OFFSET $offset";
  $stmt = $pdo->prepare($sql);
  $stmt->execute($params);
  $rows = $stmt->fetchAll();

  $tot_in = 0; $tot_out = 0;
  foreach ($rows as $r) {
    if ($r['ttype']==='IN') $tot_in += (float)$r['amount']; else $tot_out += (float)$r['amount'];
  }

  json(['items'=>$rows, 'summary'=>['in'=>$tot_in, 'out'=>$tot_out, 'net'=>$tot_in - $tot_out]]);
}
if ($path === '/api/transactions' && $method === 'POST') {
  $tdate = (string)($body['tdate'] ?? '');
  $ttype = strtoupper((string)($body['ttype'] ?? ''));
  $account_id = (int)($body['account_id'] ?? 0);
  $category_id = (int)($body['category_id'] ?? 0);
  $amount = (float)($body['amount'] ?? 0);
  $note = trim((string)($body['note'] ?? ''));

  if (!is_valid_date($tdate)) json(['error'=>'Fecha inválida (YYYY-MM-DD)'], 400);
  if (!in_array($ttype, ['IN','OUT'], true)) json(['error'=>'ttype inválido (IN/OUT)'], 400);
  if ($account_id<=0) json(['error'=>'account_id requerido'], 400);
  if ($category_id<=0) json(['error'=>'category_id requerido'], 400);
  if (!($amount > 0)) json(['error'=>'amount debe ser > 0'], 400);

  $acc = $pdo->prepare('SELECT id FROM accounts WHERE id=? AND user_id=?');
  $acc->execute([$account_id, $user_id]);
  if (!$acc->fetch()) json(['error'=>'Cuenta inválida'], 400);

  $cat = $pdo->prepare('SELECT id, kind FROM categories WHERE id=? AND user_id=?');
  $cat->execute([$category_id, $user_id]);
  $c = $cat->fetch();
  if (!$c) json(['error'=>'Categoría inválida'], 400);
  if ($c['kind'] !== $ttype) json(['error'=>'La categoría no coincide con el tipo (IN/OUT)'], 400);

  $pdo->prepare('INSERT INTO transactions (user_id, account_id, category_id, tdate, ttype, amount, note) VALUES (?,?,?,?,?,?,?)')
      ->execute([$user_id, $account_id, $category_id, $tdate, $ttype, $amount, $note ?: null]);

  json(['id'=>(int)$pdo->lastInsertId()], 201);
}
if (preg_match('#^/api/transactions/(\d+)$#', $path, $m) && $method === 'PUT') {
  $id = (int)$m[1];
  $tdate = (string)($body['tdate'] ?? '');
  $ttype = strtoupper((string)($body['ttype'] ?? ''));
  $account_id = (int)($body['account_id'] ?? 0);
  $category_id = (int)($body['category_id'] ?? 0);
  $amount = (float)($body['amount'] ?? 0);
  $note = trim((string)($body['note'] ?? ''));

  if (!is_valid_date($tdate)) json(['error'=>'Fecha inválida (YYYY-MM-DD)'], 400);
  if (!in_array($ttype, ['IN','OUT'], true)) json(['error'=>'ttype inválido (IN/OUT)'], 400);
  if ($account_id<=0) json(['error'=>'account_id requerido'], 400);
  if ($category_id<=0) json(['error'=>'category_id requerido'], 400);
  if (!($amount > 0)) json(['error'=>'amount debe ser > 0'], 400);

  $own = $pdo->prepare('SELECT id FROM transactions WHERE id=? AND user_id=?');
  $own->execute([$id, $user_id]);
  if (!$own->fetch()) json(['error'=>'Transacción no encontrada'], 404);

  $acc = $pdo->prepare('SELECT id FROM accounts WHERE id=? AND user_id=?');
  $acc->execute([$account_id, $user_id]);
  if (!$acc->fetch()) json(['error'=>'Cuenta inválida'], 400);

  $cat = $pdo->prepare('SELECT id, kind FROM categories WHERE id=? AND user_id=?');
  $cat->execute([$category_id, $user_id]);
  $c = $cat->fetch();
  if (!$c) json(['error'=>'Categoría inválida'], 400);
  if ($c['kind'] !== $ttype) json(['error'=>'La categoría no coincide con el tipo (IN/OUT)'], 400);

  $pdo->prepare('UPDATE transactions SET tdate=?, ttype=?, account_id=?, category_id=?, amount=?, note=? WHERE id=? AND user_id=?')
      ->execute([$tdate, $ttype, $account_id, $category_id, $amount, $note ?: null, $id, $user_id]);

  json(['ok'=>true]);
}
if (preg_match('#^/api/transactions/(\d+)$#', $path, $m) && $method === 'DELETE') {
  $id = (int)$m[1];
  $pdo->prepare('DELETE FROM transactions WHERE id=? AND user_id=?')->execute([$id, $user_id]);
  json(['ok'=>true]);
}

/* ========================= Dashboard ========================= */
if ($path === '/api/dashboard' && $method === 'GET') {
  $ym = qget('ym') ?: date('Y-m');
  $bounds = ym_bounds($ym);
  if (!$bounds) json(['error'=>'Parámetro ym inválido. Use YYYY-MM'], 400);
  [$from, $to] = $bounds;

  // Balances
  try {
    $stmt = $pdo->prepare("SELECT account_id, account_name, type, current_balance
                           FROM v_account_balance
                           WHERE user_id=? ORDER BY account_name");
    $stmt->execute([$user_id]);
    $balances = $stmt->fetchAll();
  } catch (PDOException $e) {
    $stmt = $pdo->prepare("
      SELECT a.id AS account_id, a.name AS account_name, a.type,
             (a.initial_balance
               + COALESCE(SUM(CASE WHEN t.ttype='IN' THEN t.amount ELSE 0 END),0)
               - COALESCE(SUM(CASE WHEN t.ttype='OUT' THEN t.amount ELSE 0 END),0)
             ) AS current_balance
      FROM accounts a
      LEFT JOIN transactions t ON t.account_id=a.id AND t.user_id=a.user_id
      WHERE a.user_id=?
      GROUP BY a.id, a.name, a.type, a.initial_balance
      ORDER BY a.name
    ");
    $stmt->execute([$user_id]);
    $balances = $stmt->fetchAll();
  }

  // Totales mes
  try {
    $stmt = $pdo->prepare("SELECT ttype, total FROM v_monthly_summary WHERE user_id=? AND ym=?");
    $stmt->execute([$user_id, $ym]);
    $rows = $stmt->fetchAll();
    $tot_in = 0; $tot_out = 0;
    foreach ($rows as $r) { if ($r['ttype']==='IN') $tot_in=(float)$r['total']; if ($r['ttype']==='OUT') $tot_out=(float)$r['total']; }
  } catch (PDOException $e) {
    $stmt = $pdo->prepare("SELECT ttype, SUM(amount) AS total FROM transactions WHERE user_id=? AND tdate BETWEEN ? AND ? GROUP BY ttype");
    $stmt->execute([$user_id, $from, $to]);
    $rows = $stmt->fetchAll();
    $tot_in = 0; $tot_out = 0;
    foreach ($rows as $r) { if ($r['ttype']==='IN') $tot_in=(float)$r['total']; if ($r['ttype']==='OUT') $tot_out=(float)$r['total']; }
  }
  $summary = ['ym'=>$ym, 'in'=>$tot_in, 'out'=>$tot_out, 'net'=>$tot_in - $tot_out];

  // Top categorías del mes
  $stmt = $pdo->prepare("
    SELECT c.id AS category_id, c.name AS category_name, t.ttype, SUM(t.amount) AS total
    FROM transactions t
    JOIN categories c ON c.id=t.category_id AND c.user_id=t.user_id
    WHERE t.user_id=? AND t.tdate BETWEEN ? AND ?
    GROUP BY c.id, c.name, t.ttype
    ORDER BY total DESC
  ");
  $stmt->execute([$user_id, $from, $to]);
  $catRows = $stmt->fetchAll();
  $top_in = []; $top_out = [];
  foreach ($catRows as $r) {
    $entry = ['category_id'=>(int)$r['category_id'],'category_name'=>$r['category_name'],'total'=>(float)$r['total']];
    if ($r['ttype']==='IN') $top_in[] = $entry; else $top_out[] = $entry;
  }
  $top_in = array_slice($top_in, 0, 5);
  $top_out = array_slice($top_out, 0, 5);

  // Recientes
  $stmt = $pdo->prepare("
    SELECT t.id, t.tdate, t.ttype, t.amount, t.note,
           a.name AS account_name, c.name AS category_name
    FROM transactions t
    JOIN accounts a ON a.id=t.account_id AND a.user_id=t.user_id
    JOIN categories c ON c.id=t.category_id AND c.user_id=t.user_id
    WHERE t.user_id=? AND t.tdate BETWEEN ? AND ?
    ORDER BY t.tdate DESC, t.id DESC
    LIMIT 10
  ");
  $stmt->execute([$user_id, $from, $to]);
  $recent = $stmt->fetchAll();
  if (!$recent) {
    $stmt = $pdo->prepare("
      SELECT t.id, t.tdate, t.ttype, t.amount, t.note,
             a.name AS account_name, c.name AS category_name
      FROM transactions t
      JOIN accounts a ON a.id=t.account_id AND a.user_id=t.user_id
      JOIN categories c ON c.id=t.category_id AND c.user_id=t.user_id
      WHERE t.user_id=?
      ORDER BY t.tdate DESC, t.id DESC
      LIMIT 10
    ");
    $stmt->execute([$user_id]);
    $recent = $stmt->fetchAll();
  }

  json([
    'summary'  => $summary,
    'balances' => $balances,
    'top_in'   => $top_in,
    'top_out'  => $top_out,
    'recent'   => $recent
  ]);
}

/* ========================= Presupuestos (budgets) ========================= */
if ($path === '/api/budgets' && $method === 'GET') {
  $ym = qget('ym') ?: date('Y-m');
  $bounds = ym_bounds($ym);
  if (!$bounds) json(['error'=>'Parámetro ym inválido. Use YYYY-MM'], 400);
  [$from, $to] = $bounds;

  $type = qget('type'); $type = $type ? strtoupper($type) : null;
  if ($type && !in_array($type, ['IN','OUT'], true)) json(['error'=>'type inválido (IN/OUT)'], 400);

  $sql = "
    SELECT b.id, b.category_id, b.ym, b.amount,
           c.name AS category_name, c.kind AS category_kind,
           COALESCE((
             SELECT SUM(t.amount) FROM transactions t
             WHERE t.user_id = b.user_id
               AND t.category_id = b.category_id
               AND t.ttype = c.kind
               AND t.tdate BETWEEN ? AND ?
           ),0) AS actual
    FROM budgets b
    JOIN categories c ON c.id=b.category_id AND c.user_id=b.user_id
    WHERE b.user_id = ? AND b.ym = ?
  ";
  $params = [$from, $to, $user_id, $ym];
  if ($type) { $sql .= " AND c.kind = ? "; $params[] = $type; }
  $sql .= " ORDER BY c.kind, c.name";
  $stmt = $pdo->prepare($sql);
  $stmt->execute($params);
  $rows = $stmt->fetchAll();

  foreach ($rows as &$r) {
    $r['amount'] = (float)$r['amount'];
    $r['actual'] = (float)$r['actual'];
    $r['diff']   = $r['amount'] - $r['actual'];
    $r['overspend'] = $r['actual'] > $r['amount'];
  }

  json(['items'=>$rows, 'ym'=>$ym]);
}
if ($path === '/api/budgets' && $method === 'POST') {
  $ym = (string)($body['ym'] ?? '');
  $category_id = (int)($body['category_id'] ?? 0);
  $amount = (float)($body['amount'] ?? 0);

  if (!ym_bounds($ym)) json(['error'=>'Parámetro ym inválido (YYYY-MM)'], 400);
  if ($category_id <= 0) json(['error'=>'category_id requerido'], 400);
  if (!($amount > 0)) json(['error'=>'amount debe ser > 0'], 400);

  $stmt = $pdo->prepare('SELECT id FROM categories WHERE id=? AND user_id=?');
  $stmt->execute([$category_id, $user_id]);
  if (!$stmt->fetch()) json(['error'=>'Categoría inválida'], 400);

  try {
    $pdo->prepare('INSERT INTO budgets (user_id, category_id, ym, amount) VALUES (?,?,?,?)')
        ->execute([$user_id, $category_id, $ym, $amount]);
    json(['id'=>(int)$pdo->lastInsertId()], 201);
  } catch (PDOException $e) {
    if (($e->errorInfo[1] ?? null) == 1062) json(['error'=>'Ya existe un presupuesto para esa categoría en ese mes'], 409);
    throw $e;
  }
}
if (preg_match('#^/api/budgets/(\d+)$#', $path, $m) && $method === 'PUT') {
  $id = (int)$m[1];
  $amount = (float)($body['amount'] ?? 0);
  if (!($amount > 0)) json(['error'=>'amount debe ser > 0'], 400);

  $own = $pdo->prepare('SELECT id FROM budgets WHERE id=? AND user_id=?');
  $own->execute([$id, $user_id]);
  if (!$own->fetch()) json(['error'=>'Presupuesto no encontrado'], 404);

  $pdo->prepare('UPDATE budgets SET amount=? WHERE id=? AND user_id=?')->execute([$amount, $id, $user_id]);
  json(['ok'=>true]);
}
if (preg_match('#^/api/budgets/(\d+)$#', $path, $m) && $method === 'DELETE') {
  $id = (int)$m[1];
  $pdo->prepare('DELETE FROM budgets WHERE id=? AND user_id=?')->execute([$id,$user_id]);
  json(['ok'=>true]);
}
if ($path === '/api/budgets/summary' && $method === 'GET') {
  $ym = qget('ym') ?: date('Y-m');
  $bounds = ym_bounds($ym);
  if (!$bounds) json(['error'=>'Parámetro ym inválido. Use YYYY-MM'], 400);
  [$from, $to] = $bounds;

  $stmt = $pdo->prepare("
    SELECT c.kind AS ttype, COALESCE(SUM(b.amount),0) AS planned
    FROM budgets b
    JOIN categories c ON c.id=b.category_id AND c.user_id=b.user_id
    WHERE b.user_id=? AND b.ym=?
    GROUP BY c.kind
  ");
  $stmt->execute([$user_id, $ym]);
  $planned = ['IN'=>0.0,'OUT'=>0.0];
  foreach ($stmt->fetchAll() as $r) { $planned[$r['ttype']] = (float)$r['planned']; }

  $stmt = $pdo->prepare("
    SELECT ttype, COALESCE(SUM(amount),0) AS actual
    FROM transactions
    WHERE user_id=? AND tdate BETWEEN ? AND ?
    GROUP BY ttype
  ");
  $stmt->execute([$user_id, $from, $to]);
  $actual = ['IN'=>0.0,'OUT'=>0.0];
  foreach ($stmt->fetchAll() as $r) { $actual[$r['ttype']] = (float)$r['actual']; }

  $stmt = $pdo->prepare("
    SELECT c.name AS category_name, c.kind AS ttype, b.amount,
           COALESCE((
             SELECT SUM(t.amount) FROM transactions t
             WHERE t.user_id=b.user_id AND t.category_id=b.category_id
               AND t.ttype=c.kind AND t.tdate BETWEEN ? AND ?
           ),0) AS actual
    FROM budgets b
    JOIN categories c ON c.id=b.category_id AND c.user_id=b.user_id
    WHERE b.user_id=? AND b.ym=?
    HAVING actual > amount
    ORDER BY (actual-amount) DESC
  ");
  $stmt->execute([$from,$to,$user_id,$ym]);
  $alerts = $stmt->fetchAll();

  json([
    'ym' => $ym,
    'planned' => $planned,
    'actual'  => $actual,
    'net_planned' => $planned['IN'] - $planned['OUT'],
    'net_actual'  => $actual['IN'] - $actual['OUT'],
    'alerts' => array_map(function($a){
      return [
        'category_name'=>$a['category_name'],
        'type'=>$a['ttype'],
        'planned'=>(float)$a['amount'],
        'actual'=>(float)$a['actual'],
        'diff'=>(float)$a['actual'] - (float)$a['amount'],
      ];
    }, $alerts),
  ]);
}

/* ========================= Transferencias ========================= */
if ($path === '/api/transfers' && $method === 'GET') {
  $from = qget('from'); $to = qget('to'); default_range($from,$to);
  $limit = max(1, min(200, (int)($_GET['limit'] ?? 50)));

  $sql = "SELECT tr.id, tr.tdate, tr.amount, tr.note,
                 a1.name AS from_account, a2.name AS to_account
          FROM transfers tr
          JOIN accounts a1 ON a1.id=tr.from_account_id AND a1.user_id=tr.user_id
          JOIN accounts a2 ON a2.id=tr.to_account_id   AND a2.user_id=tr.user_id
          WHERE tr.user_id=? AND tr.tdate BETWEEN ? AND ?
          ORDER BY tr.tdate DESC, tr.id DESC
          LIMIT $limit";
  $st=$pdo->prepare($sql);
  $st->execute([$user_id,$from,$to]);
  json(['items'=>$st->fetchAll()]);
}
if ($path === '/api/transfers' && $method === 'POST') {
  $tdate = (string)($body['tdate'] ?? '');
  $from_id = (int)($body['from_account_id'] ?? 0);
  $to_id   = (int)($body['to_account_id'] ?? 0);
  $amount  = (float)($body['amount'] ?? 0);
  $note    = trim((string)($body['note'] ?? ''));

  if (!is_valid_date($tdate)) json(['error'=>'Fecha inválida (YYYY-MM-DD)'], 400);
  if ($from_id<=0 || $to_id<=0) json(['error'=>'from_account_id y to_account_id son requeridos'], 400);
  if ($from_id === $to_id) json(['error'=>'Las cuentas deben ser distintas'], 400);
  if (!($amount > 0)) json(['error'=>'amount debe ser > 0'], 400);

  $chk = $pdo->prepare("SELECT id FROM accounts WHERE id IN (?,?) AND user_id=?");
  $chk->execute([$from_id,$to_id,$user_id]);
  if ($chk->rowCount() < 2) json(['error'=>'Cuenta inválida'], 400);

  $cats = ensure_transfer_categories($pdo, $user_id);
  $cat_out = $cats['OUT']; $cat_in = $cats['IN'];

  try {
    $pdo->beginTransaction();

    $pdo->prepare("INSERT INTO transactions (user_id, account_id, category_id, tdate, ttype, amount, note)
                   VALUES (?,?,?,?,?,?,?)")
        ->execute([$user_id, $from_id, $cat_out, $tdate, 'OUT', $amount, $note ?: 'Transferencia']);
    $out_tx_id = (int)$pdo->lastInsertId();

    $pdo->prepare("INSERT INTO transactions (user_id, account_id, category_id, tdate, ttype, amount, note)
                   VALUES (?,?,?,?,?,?,?)")
        ->execute([$user_id, $to_id, $cat_in, $tdate, 'IN', $amount, $note ?: 'Transferencia']);
    $in_tx_id = (int)$pdo->lastInsertId();

    $pdo->prepare("INSERT INTO transfers (user_id, from_account_id, to_account_id, amount, tdate, note, out_tx_id, in_tx_id)
                   VALUES (?,?,?,?,?,?,?,?)")
        ->execute([$user_id, $from_id, $to_id, $amount, $tdate, $note ?: null, $out_tx_id, $in_tx_id]);

    $pdo->commit();
    json(['id'=>(int)$pdo->lastInsertId()], 201);
  } catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    json(['error'=>'No se pudo crear la transferencia'], 500);
  }
}
if (preg_match('#^/api/transfers/(\d+)$#', $path, $m) && $method === 'DELETE') {
  $id = (int)$m[1];

  $st = $pdo->prepare("SELECT out_tx_id, in_tx_id FROM transfers WHERE id=? AND user_id=? LIMIT 1");
  $st->execute([$id,$user_id]);
  $tr = $st->fetch();
  if (!$tr) json(['error'=>'Transferencia no encontrada'], 404);

  try {
    $pdo->beginTransaction();
    $pdo->prepare("DELETE FROM transactions WHERE id IN (?,?) AND user_id=?")
        ->execute([$tr['out_tx_id'],$tr['in_tx_id'],$user_id]);
    $pdo->prepare("DELETE FROM transfers WHERE id=? AND user_id=?")
        ->execute([$id,$user_id]);
    $pdo->commit();
    json(['ok'=>true]);
  } catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    json(['error'=>'No se pudo eliminar'], 500);
  }
}
/* ========================= Recurrentes ========================= */
/* Helpers */
function validate_schedule($s) {
  $s = strtoupper(trim((string)$s));
  return in_array($s, ['DAILY','WEEKLY','MONTHLY'], true) ? $s : null;
}
function next_run_after($schedule, $date) {
  try {
    $d = new DateTime($date);
  } catch (Throwable $e) { $d = new DateTime(); }
  switch ($schedule) {
    case 'DAILY':   $d->modify('+1 day'); break;
    case 'WEEKLY':  $d->modify('+1 week'); break;
    case 'MONTHLY': default: $d->modify('+1 month'); break;
  }
  return $d->format('Y-m-d');
}

/* LIST */
if ($path === '/api/recurrings' && $method === 'GET') {
  $stmt = $pdo->prepare("
    SELECT id, name, schedule, next_run, ttype, amount, account_id, category_id, note, active, created_at
    FROM recurring_templates
    WHERE user_id = ?
    ORDER BY active DESC, next_run ASC, id DESC
  ");
  $stmt->execute([$user_id]);
  json(['items'=>$stmt->fetchAll()]);
}

/* CREATE */
if ($path === '/api/recurrings' && $method === 'POST') {
  $name   = trim((string)($body['name'] ?? ''));
  $sched  = validate_schedule($body['schedule'] ?? '');
  $next   = (string)($body['next_run'] ?? '');
  $ttype  = strtoupper((string)($body['ttype'] ?? ''));
  $amount = (float)($body['amount'] ?? 0);
  $acc    = (int)($body['account_id'] ?? 0);
  $cat    = (int)($body['category_id'] ?? 0);
  $note   = trim((string)($body['note'] ?? ''));
  $active = (int)!!($body['active'] ?? 1);

  if ($name==='' || strlen($name)>120) json(['error'=>'Nombre requerido (1-120)'],400);
  if (!$sched) json(['error'=>'schedule inválido (DAILY/WEEKLY/MONTHLY)'],400);
  if (!is_valid_date($next)) json(['error'=>'next_run inválido (YYYY-MM-DD)'],400);
  if (!in_array($ttype,['IN','OUT'],true)) json(['error'=>'ttype inválido (IN/OUT)'],400);
  if (!($amount>0)) json(['error'=>'amount debe ser > 0'],400);

  $q=$pdo->prepare('SELECT id FROM accounts WHERE id=? AND user_id=?'); $q->execute([$acc,$user_id]);
  if(!$q->fetch()) json(['error'=>'Cuenta inválida'],400);

  $q=$pdo->prepare('SELECT id,kind FROM categories WHERE id=? AND user_id=?'); $q->execute([$cat,$user_id]);
  $c=$q->fetch();
  if(!$c) json(['error'=>'Categoría inválida'],400);
  if($c['kind'] !== $ttype) json(['error'=>'La categoría no coincide con el tipo (IN/OUT)'],400);

  $pdo->prepare("INSERT INTO recurring_templates
    (user_id,name,schedule,next_run,ttype,amount,account_id,category_id,note,active)
    VALUES (?,?,?,?,?,?,?,?,?,?)")
    ->execute([$user_id,$name,$sched,$next,$ttype,$amount,$acc,$cat,$note?:null,$active]);

  json(['id'=>(int)$pdo->lastInsertId()],201);
}

/* UPDATE */
if (preg_match('#^/api/recurrings/(\d+)$#',$path,$m) && $method==='PUT') {
  $id=(int)$m[1];
  $own=$pdo->prepare('SELECT id FROM recurring_templates WHERE id=? AND user_id=?'); $own->execute([$id,$user_id]);
  if(!$own->fetch()) json(['error'=>'Plantilla no encontrada'],404);

  $name   = isset($body['name']) ? trim((string)$body['name']) : null;
  $sched  = isset($body['schedule']) ? validate_schedule($body['schedule']) : null;
  $next   = isset($body['next_run']) ? (string)$body['next_run'] : null;
  $ttype  = isset($body['ttype']) ? strtoupper((string)$body['ttype']) : null;
  $amount = isset($body['amount']) ? (float)$body['amount'] : null;
  $acc    = isset($body['account_id']) ? (int)$body['account_id'] : null;
  $cat    = isset($body['category_id']) ? (int)$body['category_id'] : null;
  $note   = array_key_exists('note',$body) ? trim((string)$body['note']) : null;
  $active = isset($body['active']) ? (int)!!$body['active'] : null;

  $fields=[]; $params=[];
  if($name!==null){ if($name===''||strlen($name)>120) json(['error'=>'Nombre inválido'],400); $fields[]='name=?'; $params[]=$name; }
  if($sched!==null){ if(!$sched) json(['error'=>'schedule inválido'],400); $fields[]='schedule=?'; $params[]=$sched; }
  if($next!==null){ if(!is_valid_date($next)) json(['error'=>'next_run inválido'],400); $fields[]='next_run=?'; $params[]=$next; }
  if($ttype!==null){ if(!in_array($ttype,['IN','OUT'],true)) json(['error'=>'ttype inválido'],400); $fields[]='ttype=?'; $params[]=$ttype; }
  if($amount!==null){ if(!($amount>0)) json(['error'=>'amount debe ser > 0'],400); $fields[]='amount=?'; $params[]=$amount; }
  if($acc!==null){
    $q=$pdo->prepare('SELECT id FROM accounts WHERE id=? AND user_id=?'); $q->execute([$acc,$user_id]);
    if(!$q->fetch()) json(['error'=>'Cuenta inválida'],400);
    $fields[]='account_id=?'; $params[]=$acc;
  }
  if($cat!==null){
    $q=$pdo->prepare('SELECT id,kind FROM categories WHERE id=? AND user_id=?'); $q->execute([$cat,$user_id]);
    $c=$q->fetch(); if(!$c) json(['error'=>'Categoría inválida'],400);
    if($ttype!==null && $c['kind']!==$ttype) json(['error'=>'La categoría no coincide con el tipo'],400);
    $fields[]='category_id=?'; $params[]=$cat;
  }
  if($note!==null){ $fields[]='note=?'; $params[] = ($note===''?null:$note); }
  if($active!==null){ $fields[]='active=?'; $params[]=$active; }

  if(!$fields) json(['ok'=>true]); // nada que actualizar
  $params[]=$id; $params[]=$user_id;
  $pdo->prepare('UPDATE recurring_templates SET '.implode(',',$fields).' WHERE id=? AND user_id=?')->execute($params);
  json(['ok'=>true]);
}

/* DELETE */
if (preg_match('#^/api/recurrings/(\d+)$#',$path,$m) && $method==='DELETE') {
  $id=(int)$m[1];
  $pdo->prepare('DELETE FROM recurring_templates WHERE id=? AND user_id=?')->execute([$id,$user_id]);
  json(['ok'=>true]);
}

/* RUN (generar transacción y avanzar next_run) */
if (preg_match('#^/api/recurrings/(\d+)/run$#',$path,$m) && $method==='POST') {
  $id=(int)$m[1];
  $st=$pdo->prepare("SELECT * FROM recurring_templates WHERE id=? AND user_id=? LIMIT 1");
  $st->execute([$id,$user_id]); $tpl=$st->fetch();
  if(!$tpl) json(['error'=>'Plantilla no encontrada'],404);
  if(!(int)$tpl['active']) json(['error'=>'Plantilla inactiva'],400);

  $tdate = (string)($body['tdate'] ?? $tpl['next_run']);
  if(!is_valid_date($tdate)) json(['error'=>'tdate inválida (YYYY-MM-DD)'],400);

  // Validaciones de cuenta/categoría por si cambiaron
  $q=$pdo->prepare('SELECT id FROM accounts WHERE id=? AND user_id=?'); $q->execute([$tpl['account_id'],$user_id]);
  if(!$q->fetch()) json(['error'=>'Cuenta inválida'],400);
  $q=$pdo->prepare('SELECT id,kind FROM categories WHERE id=? AND user_id=?'); $q->execute([$tpl['category_id'],$user_id]);
  $c=$q->fetch(); if(!$c) json(['error'=>'Categoría inválida'],400);
  if($c['kind']!==$tpl['ttype']) json(['error'=>'Tipo/categoría no coinciden'],400);

  // Crear transacción
  $pdo->beginTransaction();
  try{
    $pdo->prepare("INSERT INTO transactions (user_id,account_id,category_id,tdate,ttype,amount,note)
                   VALUES (?,?,?,?,?,?,?)")
        ->execute([$user_id,$tpl['account_id'],$tpl['category_id'],$tdate,$tpl['ttype'],$tpl['amount'],$tpl['note']?:'Recurrente']);

    // Avanzar next_run
    $next = next_run_after($tpl['schedule'], $tpl['next_run']);
    $pdo->prepare('UPDATE recurring_templates SET next_run=? WHERE id=? AND user_id=?')->execute([$next,$id,$user_id]);

    $pdo->commit();
    json(['ok'=>true,'next_run'=>$next,'tx_id'=>(int)$pdo->lastInsertId()]);
  }catch(Throwable $e){
    if($pdo->inTransaction()) $pdo->rollBack();
    json(['error'=>'No se pudo ejecutar'],500);
  }
}

/* RUN-DUE (procesa todas las vencidas hoy o antes) */
if ($path === '/api/recurrings/run-due' && $method==='POST') {
  $today = date('Y-m-d');
  $st=$pdo->prepare("SELECT * FROM recurring_templates WHERE user_id=? AND active=1 AND next_run<=? ORDER BY next_run ASC");
  $st->execute([$user_id,$today]);
  $tpls = $st->fetchAll();
  $count=0; $done=[];
  foreach($tpls as $tpl){
    try{
      $pdo->beginTransaction();
      $pdo->prepare("INSERT INTO transactions (user_id,account_id,category_id,tdate,ttype,amount,note)
                     VALUES (?,?,?,?,?,?,?)")
          ->execute([$user_id,$tpl['account_id'],$tpl['category_id'],$tpl['next_run'],$tpl['ttype'],$tpl['amount'],$tpl['note']?:'Recurrente']);
      $next = next_run_after($tpl['schedule'],$tpl['next_run']);
      $pdo->prepare("UPDATE recurring_templates SET next_run=? WHERE id=? AND user_id=?")->execute([$next,$tpl['id'],$user_id]);
      $pdo->commit();
      $count++; $done[]=['id'=>(int)$tpl['id'],'next_run'=>$next];
    }catch(Throwable $e){ if($pdo->inTransaction()) $pdo->rollBack(); }
  }
  json(['processed'=>$count,'items'=>$done]);
}



/* ========================= Reportes ========================= */
if ($path === '/api/reports/summary' && $method === 'GET') {
  $from = qget('from') ?? null;
  $to   = qget('to')   ?? null;
  default_range($from, $to);

  $where = ['t.user_id = ?','t.tdate BETWEEN ? AND ?'];
  $params = [$user_id, $from, $to];

  if (($acc=qget('account_id')) !== null) { $where[]='t.account_id=?'; $params[]=(int)$acc; }
  if (($cat=qget('category_id')) !== null) { $where[]='t.category_id=?'; $params[]=(int)$cat; }
  if (($tp=qget('type')) !== null) {
    $tp = strtoupper($tp);
    if (!in_array($tp, ['IN','OUT'], true)) json(['error'=>'type inválido'], 400);
    $where[]='t.ttype=?'; $params[]=$tp;
  }

  $stmt=$pdo->prepare("SELECT ttype, SUM(amount) total FROM transactions t WHERE ".implode(' AND ',$where)." GROUP BY ttype");
  $stmt->execute($params);
  $tot_in=0; $tot_out=0;
  foreach ($stmt->fetchAll() as $r) { if ($r['ttype']==='IN') $tot_in=(float)$r['total']; else $tot_out=(float)$r['total']; }

  $stmt=$pdo->prepare("SELECT t.tdate,
      SUM(CASE WHEN t.ttype='IN' THEN t.amount ELSE 0 END) AS in_total,
      SUM(CASE WHEN t.ttype='OUT' THEN t.amount ELSE 0 END) AS out_total
    FROM transactions t
    WHERE ".implode(' AND ',$where)."
    GROUP BY t.tdate
    ORDER BY t.tdate ASC");
  $stmt->execute($params);
  $series = $stmt->fetchAll();

  $stmt=$pdo->prepare("SELECT c.id category_id, c.name category_name, c.kind ttype, SUM(t.amount) total
    FROM transactions t
    JOIN categories c ON c.id=t.category_id AND c.user_id=t.user_id
    WHERE ".implode(' AND ',$where)."
    GROUP BY c.id, c.name, c.kind
    ORDER BY total DESC");
  $stmt->execute($params);
  $cats = $stmt->fetchAll();
  $by_in  = array_values(array_filter($cats, fn($x)=>$x['ttype']==='IN'));
  $by_out = array_values(array_filter($cats, fn($x)=>$x['ttype']==='OUT'));

  $stmt=$pdo->prepare("SELECT a.id account_id, a.name account_name, a.type,
    SUM(CASE WHEN t.ttype='IN'  THEN t.amount ELSE 0 END) as total_in,
    SUM(CASE WHEN t.ttype='OUT' THEN t.amount ELSE 0 END) as total_out
    FROM transactions t
    JOIN accounts a ON a.id=t.account_id AND a.user_id=t.user_id
    WHERE ".implode(' AND ',$where)."
    GROUP BY a.id, a.name, a.type
    ORDER BY a.name");
  $stmt->execute($params);
  $accs = $stmt->fetchAll();
  foreach ($accs as &$a) { $a['net'] = (float)$a['total_in'] - (float)$a['total_out']; }

  json([
    'range'   => ['from'=>$from,'to'=>$to],
    'totals'  => ['in'=>$tot_in,'out'=>$tot_out,'net'=>$tot_in - $tot_out],
    'series'  => $series,
    'by_cat'  => ['IN'=>$by_in,'OUT'=>$by_out],
    'by_acc'  => $accs
  ]);
}

/* ---------- Export CSV ---------- */
if ($path === '/api/reports/export/transactions.csv' && $method === 'GET') {
  $from = qget('from') ?? null;
  $to   = qget('to')   ?? null;
  default_range($from, $to);

  $where = ['t.user_id = ?','t.tdate BETWEEN ? AND ?'];
  $params = [$user_id, $from, $to];

  if (($acc=qget('account_id')) !== null) { $where[]='t.account_id=?'; $params[]=(int)$acc; }
  if (($cat=qget('category_id')) !== null) { $where[]='t.category_id=?'; $params[]=(int)$cat; }
  if (($tp=qget('type')) !== null) {
    $tp = strtoupper($tp);
    if (!in_array($tp, ['IN','OUT'], true)) json(['error'=>'type inválido'], 400);
    $where[]='t.ttype=?'; $params[]=$tp;
  }

  $sql = "SELECT t.tdate, t.ttype, a.name AS account, c.name AS category, t.amount, t.note
          FROM transactions t
          JOIN accounts a  ON a.id=t.account_id  AND a.user_id=t.user_id
          JOIN categories c ON c.id=t.category_id AND c.user_id=t.user_id
          WHERE ".implode(' AND ',$where)."
          ORDER BY t.tdate ASC, t.id ASC";

  // CORS + headers de descarga
  cors();
  header('Content-Type: text/csv; charset=utf-8');
  $fname = "transactions_{$from}_{$to}.csv";
  header('Content-Disposition: attachment; filename="'.$fname.'"');

  $out = fopen('php://output', 'w');
  fputcsv($out, ['Fecha','Tipo','Cuenta','Categoría','Monto','Nota']);
  $stmt = $pdo->prepare($sql);
  $stmt->execute($params);
  while ($r = $stmt->fetch(PDO::FETCH_ASSOC)) {
    fputcsv($out, [$r['tdate'], $r['ttype'], $r['account'], $r['category'], $r['amount'], $r['note']]);
  }
  fclose($out);
  exit;
}

/* ---------- Export PDF ---------- */
if ($path === '/api/reports/export/transactions.pdf' && $method === 'GET') {
  $from = qget('from') ?? null;
  $to   = qget('to')   ?? null;
  default_range($from, $to);

  $where = ['t.user_id = ?','t.tdate BETWEEN ? AND ?'];
  $params = [$user_id, $from, $to];

  if (($acc=qget('account_id')) !== null) { $where[]='t.account_id=?'; $params[]=(int)$acc; }
  if (($cat=qget('category_id')) !== null) { $where[]='t.category_id=?'; $params[]=(int)$cat; }
  if (($tp=qget('type')) !== null) {
    $tp = strtoupper($tp);
    if (!in_array($tp, ['IN','OUT'], true)) json(['error'=>'type inválido'], 400);
    $where[]='t.ttype=?'; $params[]=$tp;
  }

  $sql = "SELECT t.tdate, t.ttype, a.name AS account, c.name AS category, t.amount, t.note
          FROM transactions t
          JOIN accounts a  ON a.id=t.account_id  AND a.user_id=t.user_id
          JOIN categories c ON c.id=t.category_id AND c.user_id=t.user_id
          WHERE ".implode(' AND ',$where)."
          ORDER BY t.tdate ASC, t.id ASC";

  $stmt = $pdo->prepare($sql);
  $stmt->execute($params);
  $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

  // Usar clase global \FPDF (setasign/fpdf)
  $pdf = new \FPDF();
  $pdf->AddPage();
  $pdf->SetFont('Arial','B',14);
  $pdf->Cell(0,10,utf8_decode("Reporte de Transacciones"),0,1,'C');
  $pdf->SetFont('Arial','',10);
  $pdf->Cell(0,10,"Periodo: $from a $to",0,1,'C');
  $pdf->Ln(5);

  $pdf->SetFont('Arial','B',9);
  $pdf->Cell(25,8,"Fecha",1);
  $pdf->Cell(15,8,"Tipo",1);
  $pdf->Cell(35,8,"Cuenta",1);
  $pdf->Cell(35,8,"Categoría",1);
  $pdf->Cell(25,8,"Monto",1,0,'R');
  $pdf->Cell(55,8,"Nota",1,1);

  $pdf->SetFont('Arial','',9);
  $total_in=0; $total_out=0;
  foreach($rows as $r){
    $pdf->Cell(25,7,$r['tdate'],1);
    $pdf->Cell(15,7,$r['ttype'],1);
    $pdf->Cell(35,7,utf8_decode($r['account']),1);
    $pdf->Cell(35,7,utf8_decode($r['category']),1);
    $pdf->Cell(25,7,number_format((float)$r['amount'],2),1,0,'R');
    $pdf->Cell(55,7,utf8_decode((string)$r['note']),1,1);
    if ($r['ttype']==='IN') $total_in += (float)$r['amount']; else $total_out += (float)$r['amount'];
  }

  $pdf->Ln(5);
  $pdf->SetFont('Arial','B',10);
  $pdf->Cell(0,8,"Total Ingresos: ".number_format($total_in,2),0,1);
  $pdf->Cell(0,8,"Total Egresos: ".number_format($total_out,2),0,1);
  $pdf->Cell(0,8,"Neto: ".number_format($total_in-$total_out,2),0,1);

  // CORS + headers de descarga
  cors();
  header('Content-Type: application/pdf');
  $fname = "transactions_{$from}_{$to}.pdf";
  header('Content-Disposition: inline; filename="'.$fname.'"');

  $pdf->Output('I', $fname);
  exit;
}/* ========================= Metas / Objetivos ========================= */
/* LISTAR */
if ($path === '/api/goals' && $method === 'GET') {
  $status = qget('status'); // active|completed|overdue|all
  $today = date('Y-m-d');

  $sql = "SELECT id, name, target_amount, current_amount, deadline, priority, note, created_at, updated_at
          FROM goals WHERE user_id=? ";
  $params = [$user_id];

  if ($status && $status !== 'all') {
    if ($status === 'completed') {
      $sql .= " AND current_amount >= target_amount ";
    } elseif ($status === 'overdue') {
      $sql .= " AND deadline IS NOT NULL AND deadline < ? AND current_amount < target_amount ";
      $params[] = $today;
    } elseif ($status === 'active') {
      $sql .= " AND (current_amount < target_amount) AND (deadline IS NULL OR deadline >= ?) ";
      $params[] = $today;
    }
  }

  $sql .= " ORDER BY created_at DESC, id DESC";
  $st = $pdo->prepare($sql);
  $st->execute($params);
  $rows = $st->fetchAll();

  foreach ($rows as &$r) {
    $r['target_amount']  = (float)$r['target_amount'];
    $r['current_amount'] = (float)$r['current_amount'];
    $r['progress']       = $r['target_amount'] > 0 ? min(100, round(($r['current_amount']/$r['target_amount'])*100, 2)) : 0.0;
    $r['state'] = ($r['current_amount'] >= $r['target_amount']) ? 'completed'
                 : (($r['deadline'] && $r['deadline'] < $today) ? 'overdue' : 'active');
  }
  json(['items'=>$rows]);
}

/* CREAR */
if ($path === '/api/goals' && $method === 'POST') {
  $name = trim((string)($body['name'] ?? ''));
  $target_amount = (float)($body['target_amount'] ?? 0);
  $deadline = (string)($body['deadline'] ?? '');
  $priority = strtoupper((string)($body['priority'] ?? 'MED'));
  $note = trim((string)($body['note'] ?? ''));

  if ($name === '' || strlen($name) > 100) json(['error'=>'Nombre requerido (1-100)'], 400);
  if (!($target_amount > 0)) json(['error'=>'Monto objetivo > 0'], 400);
  if ($deadline !== '' && !is_valid_date($deadline)) json(['error'=>'Fecha inválida (YYYY-MM-DD)'], 400);
  if (!in_array($priority, ['LOW','MED','HIGH'], true)) json(['error'=>'Prioridad inválida'], 400);

  $pdo->prepare("INSERT INTO goals (user_id,name,target_amount,current_amount,deadline,priority,note)
                 VALUES (?,?,?,?,?,?,?)")
      ->execute([$user_id,$name,$target_amount,0,$deadline ?: null,$priority,$note ?: null]);
  json(['id'=>(int)$pdo->lastInsertId()], 201);
}

/* ACTUALIZAR */
if (preg_match('#^/api/goals/(\d+)$#', $path, $m) && $method === 'PUT') {
  $id = (int)$m[1];

  $name = array_key_exists('name',$body) ? trim((string)$body['name']) : null;
  $target_amount = array_key_exists('target_amount',$body) ? (float)$body['target_amount'] : null;
  $current_amount = array_key_exists('current_amount',$body) ? (float)$body['current_amount'] : null;
  $deadline = array_key_exists('deadline',$body) ? (string)$body['deadline'] : null;
  $priority = array_key_exists('priority',$body) ? strtoupper((string)$body['priority']) : null;
  $note = array_key_exists('note',$body) ? trim((string)$body['note']) : null;

  $own = $pdo->prepare('SELECT id FROM goals WHERE id=? AND user_id=?');
  $own->execute([$id,$user_id]);
  if (!$own->fetch()) json(['error'=>'Meta no encontrada'], 404);

  $sets = []; $params = [];
  if ($name !== null) { if ($name===''||strlen($name)>100) json(['error'=>'Nombre requerido (1-100)'],400); $sets[]='name=?'; $params[]=$name; }
  if ($target_amount !== null) { if (!($target_amount > 0)) json(['error'=>'target_amount > 0'],400); $sets[]='target_amount=?'; $params[]=$target_amount; }
  if ($current_amount !== null) { if ($current_amount < 0) json(['error'=>'current_amount >= 0'],400); $sets[]='current_amount=?'; $params[]=$current_amount; }
  if ($deadline !== null) { if ($deadline!=='' && !is_valid_date($deadline)) json(['error'=>'Fecha inválida (YYYY-MM-DD)'], 400); $sets[]='deadline=?'; $params[] = ($deadline===''? null : $deadline); }
  if ($priority !== null) { if (!in_array($priority,['LOW','MED','HIGH'],true)) json(['error'=>'Prioridad inválida'],400); $sets[]='priority=?'; $params[]=$priority; }
  if ($note !== null) { $sets[]='note=?'; $params[] = ($note===''? null : $note); }

  if (!$sets) json(['ok'=>true]);
  $params[]=$id; $params[]=$user_id;
  $sql = "UPDATE goals SET ".implode(', ',$sets)." WHERE id=? AND user_id=?";
  $pdo->prepare($sql)->execute($params);
  json(['ok'=>true]);
}

/* ELIMINAR */
if (preg_match('#^/api/goals/(\d+)$#', $path, $m) && $method === 'DELETE') {
  $id = (int)$m[1];
  $pdo->prepare('DELETE FROM goals WHERE id=? AND user_id=?')->execute([$id,$user_id]);
  json(['ok'=>true]);
}

/* APORTAR a una meta */
if (preg_match('#^/api/goals/(\d+)/contribute$#', $path, $m) && $method === 'POST') {
  $id = (int)$m[1];
  $amount = (float)($body['amount'] ?? 0);
  $cdate = (string)($body['date'] ?? date('Y-m-d'));
  $note  = trim((string)($body['note'] ?? ''));

  if (!($amount > 0)) json(['error'=>'amount > 0'],400);
  if (!is_valid_date($cdate)) json(['error'=>'Fecha inválida (YYYY-MM-DD)'],400);

  $own = $pdo->prepare('SELECT id FROM goals WHERE id=? AND user_id=?');
  $own->execute([$id,$user_id]);
  if (!$own->fetch()) json(['error'=>'Meta no encontrada'],404);

  try{
    $pdo->beginTransaction();
    $pdo->prepare("INSERT INTO goal_contributions (user_id,goal_id,amount,cdate,note)
                   VALUES (?,?,?,?,?)")->execute([$user_id,$id,$amount,$cdate,$note?:null]);
    $pdo->prepare("UPDATE goals SET current_amount = current_amount + ? WHERE id=? AND user_id=?")
        ->execute([$amount,$id,$user_id]);
    $pdo->commit();
    json(['ok'=>true]);
  } catch(Throwable $e){
    if ($pdo->inTransaction()) $pdo->rollBack();
    json(['error'=>'No se pudo aportar'],500);
  }
  /* ========================= Conciliaciones ========================= */
if ($path === '/api/reconciliations' && $method==='GET') {
  $acc = qget('account_id'); $status = qget('status'); // OPEN/CLOSED
  $where = ['r.user_id=?']; $params=[$user_id];
  if ($acc!==null) { $where[]='r.account_id=?'; $params[]=(int)$acc; }
  if ($status) { $where[]='r.status=?'; $params[]=$status; }

  $sql="SELECT r.id, r.account_id, a.name AS account_name,
               r.statement_date, r.opening_balance, r.closing_balance,
               r.status, r.created_at
        FROM reconciliations r
        JOIN accounts a ON a.id=r.account_id AND a.user_id=r.user_id
        WHERE ".implode(' AND ',$where)."
        ORDER BY r.statement_date DESC, r.id DESC";
  $st=$pdo->prepare($sql); $st->execute($params);
  json(['items'=>$st->fetchAll()]);
}

if ($path === '/api/reconciliations' && $method==='POST') {
  $account_id = (int)($body['account_id'] ?? 0);
  $statement_date = (string)($body['statement_date'] ?? '');
  $opening = (float)($body['opening_balance'] ?? 0);
  $closing = (float)($body['closing_balance'] ?? 0);

  if ($account_id<=0) json(['error'=>'account_id requerido'],400);
  if (!is_valid_date($statement_date)) json(['error'=>'statement_date inválido'],400);
  $acc=$pdo->prepare('SELECT id FROM accounts WHERE id=? AND user_id=?'); $acc->execute([$account_id,$user_id]); if(!$acc->fetch()) json(['error'=>'Cuenta inválida'],400);

  $pdo->prepare("INSERT INTO reconciliations (user_id,account_id,statement_date,opening_balance,closing_balance,status)
                 VALUES (?,?,?,?,?,'OPEN')")
      ->execute([$user_id,$account_id,$statement_date,$opening,$closing]);
  json(['id'=>(int)$pdo->lastInsertId()],201);
}

if (preg_match('#^/api/reconciliations/(\d+)$#',$path,$m) && $method==='GET') {
  $id=(int)$m[1];
  $st=$pdo->prepare("SELECT r.*, a.name AS account_name
                     FROM reconciliations r
                     JOIN accounts a ON a.id=r.account_id AND a.user_id=r.user_id
                     WHERE r.id=? AND r.user_id=?");
  $st->execute([$id,$user_id]); $r=$st->fetch(); if(!$r) json(['error'=>'No encontrada'],404);

  $items=$pdo->prepare("SELECT t.id, t.tdate, t.ttype, t.amount, t.note
                        FROM reconciliation_items ri
                        JOIN transactions t ON t.id=ri.transaction_id
                        WHERE ri.reconciliation_id=? ORDER BY t.tdate ASC, t.id ASC");
  $items->execute([$id]); $linked=$items->fetchAll();

  $sum=0.0;
  foreach($linked as $li){ $sum += ($li['ttype']==='IN' ? (float)$li['amount'] : -(float)$li['amount']); }

  json([
    'recon'=>[
      'id'=>(int)$r['id'], 'account_id'=>(int)$r['account_id'], 'account_name'=>$r['account_name'],
      'statement_date'=>$r['statement_date'], 'opening_balance'=>(float)$r['opening_balance'],
      'closing_balance'=>(float)$r['closing_balance'], 'status'=>$r['status'],
      'cleared_sum'=>$sum,
      'expected'=> (float)$r['opening_balance'] + $sum,
      'diff'=> ((float)$r['opening_balance'] + $sum) - (float)$r['closing_balance'],
    ],
    'items'=>$linked
  ]);
}

if (preg_match('#^/api/reconciliations/(\d+)/candidates$#',$path,$m) && $method==='GET') {
  $id=(int)$m[1];
  $st=$pdo->prepare("SELECT * FROM reconciliations WHERE id=? AND user_id=?"); $st->execute([$id,$user_id]); $r=$st->fetch(); if(!$r) json(['error'=>'No encontrada'],404);

  $sql="SELECT t.id, t.tdate, t.ttype, t.amount, t.note
        FROM transactions t
        WHERE t.user_id=? AND t.account_id=? AND t.tdate <= ?
          AND NOT EXISTS (
            SELECT 1 FROM reconciliation_items x
            JOIN reconciliations rr ON rr.id=x.reconciliation_id
            WHERE x.transaction_id=t.id AND rr.account_id=t.account_id
          )
        ORDER BY t.tdate ASC, t.id ASC";
  $st2=$pdo->prepare($sql); $st2->execute([$user_id,$r['account_id'],$r['statement_date']]);
  json(['candidates'=>$st2->fetchAll()]);
}

if (preg_match('#^/api/reconciliations/(\d+)/items$#',$path,$m) && $method==='POST') {
  $id=(int)$m[1];
  $st=$pdo->prepare("SELECT * FROM reconciliations WHERE id=? AND user_id=?"); $st->execute([$id,$user_id]); $r=$st->fetch(); if(!$r) json(['error'=>'No encontrada'],404);

  // Soporta single {transaction_id} o bulk {transaction_ids:[...]}
  $txid = isset($body['transaction_id']) ? (int)$body['transaction_id'] : 0;
  $txids = isset($body['transaction_ids']) && is_array($body['transaction_ids']) ? array_map('intval',$body['transaction_ids']) : [];
  if (!$txid && !$txids) json(['error'=>'transaction_id(s) requerido(s)'],400);
  if ($txid) $txids = [$txid];

  $ins=$pdo->prepare("INSERT IGNORE INTO reconciliation_items (reconciliation_id, transaction_id, cleared) VALUES (?,?,1)");
  $chk=$pdo->prepare("SELECT id, account_id, tdate FROM transactions WHERE id=? AND user_id=?");
  foreach($txids as $tid){
    $chk->execute([$tid,$user_id]); $t=$chk->fetch();
    if(!$t) continue;
    if ($t['account_id'] != $r['account_id']) continue;
    if ($t['tdate'] > $r['statement_date']) continue;
    $ins->execute([$id,$tid]);
  }
  json(['ok'=>true]);
}

if (preg_match('#^/api/reconciliations/(\d+)/items/(\d+)$#',$path,$m) && $method==='DELETE') {
  $id=(int)$m[1]; $tx=(int)$m[2];
  $own=$pdo->prepare("SELECT ri.id FROM reconciliation_items ri JOIN reconciliations r ON r.id=ri.reconciliation_id
                      WHERE ri.transaction_id=? AND ri.reconciliation_id=? AND r.user_id=?");
  $own->execute([$tx,$id,$user_id]); if(!$own->fetch()) json(['error'=>'No encontrado'],404);
  $pdo->prepare("DELETE FROM reconciliation_items WHERE reconciliation_id=? AND transaction_id=?")->execute([$id,$tx]);
  json(['ok'=>true]);
}

if (preg_match('#^/api/reconciliations/(\d+)/close$#',$path,$m) && $method==='POST') {
  $id=(int)$m[1];
  $st=$pdo->prepare("SELECT * FROM reconciliations WHERE id=? AND user_id=?"); $st->execute([$id,$user_id]); $r=$st->fetch(); if(!$r) json(['error'=>'No encontrada'],404);

  $sumst=$pdo->prepare("SELECT SUM(CASE WHEN t.ttype='IN' THEN t.amount ELSE -t.amount END) AS s
                        FROM reconciliation_items ri JOIN transactions t ON t.id=ri.transaction_id
                        WHERE ri.reconciliation_id=?");
  $sumst->execute([$id]); $s=(float)$sumst->fetchColumn();

  $expected = (float)$r['opening_balance'] + $s;
  $diff = $expected - (float)$r['closing_balance'];
  if (abs($diff) > 0.01) json(['error'=>'Diferencia no es cero','expected'=>$expected,'diff'=>$diff],400);

  $pdo->prepare("UPDATE reconciliations SET status='CLOSED' WHERE id=? AND user_id=?")->execute([$id,$user_id]);
  json(['ok'=>true,'expected'=>$expected,'diff'=>0.0]);
}

if (preg_match('#^/api/reconciliations/(\d+)$#',$path,$m) && $method==='DELETE') {
  $id=(int)$m[1];
  $pdo->prepare("DELETE FROM reconciliation_items WHERE reconciliation_id=?")->execute([$id]);
  $pdo->prepare("DELETE FROM reconciliations WHERE id=? AND user_id=?")->execute([$id,$user_id]);
  json(['ok'=>true]);
}

/* ========================= Adjuntos (files) ========================= */
function ensure_upload_dir(): string {
  $dir = __DIR__ . '/uploads';
  if (!is_dir($dir)) @mkdir($dir, 0775, true);
  return $dir;
}

function safe_filename(string $name): string {
  $name = preg_replace('/[^\w\-.]+/u', '_', $name);
  return trim($name, '._') ?: ('file_'.time());
}

if ($path === '/api/attachments' && $method === 'GET') {
  $where = ['a.user_id=?']; $params = [$user_id];
  if (($tx=qget('transaction_id')) !== null) { $where[]='a.transaction_id=?'; $params[]=(int)$tx; }
  if (($gl=qget('goal_id')) !== null)        { $where[]='a.goal_id=?';        $params[]=(int)$gl; }

  $sql = "SELECT a.id, a.transaction_id, a.goal_id, a.file_name, a.mime_type,
                 a.size_bytes, a.storage_path, a.uploaded_at
          FROM attachments a
          WHERE ".implode(' AND ',$where)."
          ORDER BY a.id DESC";
  $st=$pdo->prepare($sql); $st->execute($params);
  json(['items'=>$st->fetchAll()]);
}

if ($path === '/api/attachments' && $method === 'POST') {
  cors(); // importante para multipart
  // Validaciones de relación (opcional cualquiera de las dos)
  $txid = isset($_POST['transaction_id']) ? (int)$_POST['transaction_id'] : 0;
  $glid = isset($_POST['goal_id']) ? (int)$_POST['goal_id'] : 0;
  if ($txid<=0 && $glid<=0) json(['error'=>'transaction_id o goal_id requerido'], 400);

  if ($txid>0) {
    $st=$pdo->prepare('SELECT id FROM transactions WHERE id=? AND user_id=?');
    $st->execute([$txid,$user_id]);
    if(!$st->fetch()) json(['error'=>'Transacción inválida'],400);
  }
  if ($glid>0) {
    $st=$pdo->prepare('SELECT id FROM goals WHERE id=? AND user_id=?');
    $st->execute([$glid,$user_id]);
    if(!$st->fetch()) json(['error'=>'Meta inválida'],400);
  }

  if (!isset($_FILES['file']) || $_FILES['file']['error']!==UPLOAD_ERR_OK) {
    json(['error'=>'Archivo requerido'], 400);
  }

  $tmp  = $_FILES['file']['tmp_name'];
  $orig = $_FILES['file']['name'] ?? 'file';
  $size = (int)($_FILES['file']['size'] ?? 0);
  if ($size <= 0) json(['error'=>'Archivo vacío'],400);
  if ($size > 10*1024*1024) json(['error'=>'Archivo muy grande (máx 10MB)'],413);

  $ext = strtolower(pathinfo($orig, PATHINFO_EXTENSION));
  $allowed = ['pdf','jpg','jpeg','png','webp','gif','txt','csv','json','xls','xlsx','doc','docx','ppt','pptx'];
  if ($ext && !in_array($ext, $allowed, true)) json(['error'=>'Extensión no permitida'],415);

  $uploadDir = ensure_upload_dir();
  $safe = safe_filename(pathinfo($orig, PATHINFO_FILENAME));
  $uniq = $safe . '_' . bin2hex(random_bytes(4)) . ($ext?'.'.$ext:'');
  $dest = $uploadDir . '/' . $uniq;

  if (!move_uploaded_file($tmp, $dest)) json(['error'=>'No se pudo guardar'],500);

  $mime = mime_content_type($dest) ?: ($_FILES['file']['type'] ?? 'application/octet-stream');
  $relPath = 'uploads/'.$uniq;

  $pdo->prepare("INSERT INTO attachments (user_id,transaction_id,goal_id,file_name,mime_type,size_bytes,storage_path)
                 VALUES (?,?,?,?,?,?,?)")
      ->execute([$user_id, $txid?:null, $glid?:null, $orig, $mime, $size, $relPath]);
  json(['id'=>(int)$pdo->lastInsertId(), 'file_name'=>$orig, 'mime_type'=>$mime, 'size_bytes'=>$size],201);
}

if (preg_match('#^/api/attachments/(\d+)(/download)?$#',$path,$m) && $method==='GET') {
  $id=(int)$m[1];
  $st=$pdo->prepare("SELECT * FROM attachments WHERE id=? AND user_id=?");
  $st->execute([$id,$user_id]);
  $a=$st->fetch(); if(!$a) json(['error'=>'No encontrado'],404);

  $abs = __DIR__ . '/' . ltrim($a['storage_path'],'/');
  if (!is_file($abs)) json(['error'=>'Archivo no existe'],404);

  // Descargar/inline
  $download = isset($m[2]) && $m[2]==='/download';
  header('Access-Control-Allow-Origin: *');
  header('Access-Control-Allow-Methods: GET, OPTIONS');
  header('Content-Type: '.$a['mime_type']);
  header('Content-Length: '.filesize($abs));
  header('Content-Disposition: '.($download?'attachment':'inline').'; filename="'.basename($a['file_name']).'"');
  readfile($abs);
  exit;
}

if (preg_match('#^/api/attachments/(\d+)$#',$path,$m) && $method==='DELETE') {
  $id=(int)$m[1];
  $st=$pdo->prepare("SELECT storage_path FROM attachments WHERE id=? AND user_id=?");
  $st->execute([$id,$user_id]); $a=$st->fetch(); if(!$a) json(['error'=>'No encontrado'],404);

  $abs = __DIR__ . '/' . ltrim($a['storage_path'],'/');
  @unlink($abs);
  $pdo->prepare("DELETE FROM attachments WHERE id=? AND user_id=?")->execute([$id,$user_id]);
  json(['ok'=>true]);
}

}



/* ========================= Not Found ========================= */
json(['error'=>'Not Found'], 404);
