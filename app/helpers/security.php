<?php
declare(strict_types=1);
function require_login(): void { if (empty($_SESSION['user'])) throw new RuntimeException('Sign in required.',401); }
function require_csrf(): void { if (!hash_equals($_SESSION['csrf'] ?? '', $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '')) throw new RuntimeException('Request expired. Reload and try again.',419); }
function json_input(): array { return json_decode(file_get_contents('php://input'), true, 512, JSON_THROW_ON_ERROR); }
function json_response(array $data, int $status = 200): never { http_response_code($status); header('Content-Type: application/json; charset=utf-8'); echo json_encode($data, JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_AMP | JSON_HEX_QUOT); exit; }
