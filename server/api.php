<?php
/**
 * POSTAL · avisos compartits de bústies que no hi són
 *
 * Una sola peça PHP + SQLite per penjar a qualsevol hosting (Hostinger, etc.).
 *
 *   POST api.php   {"action":"report","box":"n123","kind":"missing"|"present","device":"…"}
 *   GET  api.php?action=hidden   → {"hidden":["n123",…],"threshold":5}
 *
 * Regla: una bústia s'amaga per a tothom quan HIDE_AFTER dispositius diferents diuen
 * que no hi és, comptant només els avisos posteriors a l'últim «hi és» (algú hi ha
 * deixat una carta). Així, si la tornen a posar, torna a aparèixer.
 *
 * Privadesa: només es desa l'identificador de la bústia, un identificador aleatori del
 * dispositiu (no és personal) i l'hora. La IP només serveix per limitar abusos i es desa
 * xifrada amb una sal que canvia cada dia.
 */

const HIDE_AFTER = 5;          // persones que han de dir «no hi és»
const MAX_PER_DAY = 30;        // avisos per IP i dia
const DB_FILE = __DIR__ . '/data/postal.sqlite';

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
header('Content-Type: application/json; charset=utf-8');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }

function out($data, int $code = 200) { http_response_code($code); echo json_encode($data); exit; }

function db(): PDO {
    if (!is_dir(dirname(DB_FILE))) mkdir(dirname(DB_FILE), 0700, true);
    $db = new PDO('sqlite:' . DB_FILE, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $db->exec('PRAGMA journal_mode = WAL');
    $db->exec('CREATE TABLE IF NOT EXISTS reports (
        box TEXT NOT NULL, device TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL,
        PRIMARY KEY (box, device, kind))');
    $db->exec('CREATE TABLE IF NOT EXISTS limits (ip TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (ip, day))');
    return $db;
}

function hidden(PDO $db): array {
    $sql = "SELECT r.box FROM reports r
            WHERE r.kind = 'missing'
              AND r.at > COALESCE((SELECT MAX(p.at) FROM reports p WHERE p.box = r.box AND p.kind = 'present'), 0)
            GROUP BY r.box HAVING COUNT(DISTINCT r.device) >= " . (int)HIDE_AFTER;
    $st = $db->query($sql);
    return $st->fetchAll(PDO::FETCH_COLUMN);
}

try {
    $db = db();

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        header('Cache-Control: public, max-age=600');
        out(['hidden' => hidden($db), 'threshold' => HIDE_AFTER]);
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') out(['error' => 'method'], 405);

    $in = json_decode(file_get_contents('php://input'), true) ?: $_POST;
    $box = (string)($in['box'] ?? '');
    $kind = (string)($in['kind'] ?? '');
    $device = (string)($in['device'] ?? '');
    if (!preg_match('/^[nwr]\d{1,13}$/', $box)) out(['error' => 'box'], 400);
    if (!in_array($kind, ['missing', 'present'], true)) out(['error' => 'kind'], 400);
    if (!preg_match('/^[a-z0-9-]{8,64}$/', $device)) out(['error' => 'device'], 400);

    // límit per IP (xifrada amb una sal diària; no es pot tornar enrere)
    $day = gmdate('Y-m-d');
    $ip = hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . '|' . $day . '|' . __FILE__);
    $db->prepare('DELETE FROM limits WHERE day < :d')->execute([':d' => $day]);
    $db->prepare('INSERT INTO limits (ip, day, n) VALUES (:ip, :d, 1) ON CONFLICT(ip, day) DO UPDATE SET n = n + 1')
       ->execute([':ip' => $ip, ':d' => $day]);
    $n = $db->prepare('SELECT n FROM limits WHERE ip = :ip AND day = :d');
    $n->execute([':ip' => $ip, ':d' => $day]);
    if ((int)$n->fetchColumn() > MAX_PER_DAY) out(['error' => 'limit'], 429);

    $db->prepare('INSERT INTO reports (box, device, kind, at) VALUES (:b, :dv, :k, :t)
                  ON CONFLICT(box, device, kind) DO UPDATE SET at = excluded.at')
       ->execute([':b' => $box, ':dv' => $device, ':k' => $kind, ':t' => (int)round(microtime(true) * 1000)]);

    // quants falten perquè s'amagui
    $st = $db->prepare("SELECT COUNT(DISTINCT device) FROM reports r WHERE box = :b AND kind = 'missing'
        AND at > COALESCE((SELECT MAX(at) FROM reports p WHERE p.box = :b2 AND p.kind = 'present'), 0)");
    $st->execute([':b' => $box, ':b2' => $box]);
    $count = (int)$st->fetchColumn();
    out(['ok' => true, 'count' => $count, 'threshold' => HIDE_AFTER, 'hidden' => $count >= HIDE_AFTER]);
} catch (Throwable $e) {
    out(['error' => 'server'], 500);
}
