<?php
declare(strict_types=1);
final class WalletService {
  public function __construct(private PDO $db) {}
  public function recharge(string $uid, string $amount, string $method, int $staff, string $key): array {
    if (!preg_match('/^[0-9A-Za-z:-]{4,64}$/', $uid) || !preg_match('/^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/', $amount) || !in_array($method, ['CASH','UPI'], true) || !preg_match('/^[0-9a-f-]{36}$/i', $key)) throw new InvalidArgumentException('Invalid card, amount, payment method, or request key.');
    [$rupees,$paise]=array_pad(explode('.', $amount, 2),2,''); $amountPaise=(int)$rupees*100+(int)str_pad($paise,2,'0'); if ($amountPaise<1) throw new InvalidArgumentException('Recharge amount must be greater than zero.');
    $this->db->beginTransaction();
    try {
      $q=$this->db->prepare("SELECT c.id card_id,c.customer_id,c.card_status status,c.card_uid uid,cu.name,cu.phone,w.id wallet_id,w.balance FROM rfid_cards c JOIN customers cu ON cu.id=c.customer_id JOIN wallets w ON w.customer_id=cu.id WHERE c.card_uid=? FOR UPDATE"); $q->execute([$uid]); $row=$q->fetch();
      if (!$row || $row['status']!=='ACTIVE') throw new RuntimeException('Unknown or inactive card.');
      $q=$this->db->prepare('SELECT id FROM wallet_transactions WHERE idempotency_key=?'); $q->execute([$key]); if ($q->fetch()) throw new RuntimeException('This recharge was already submitted.');
      $beforePaise=(int)round((float)$row['balance']*100); $afterPaise=$beforePaise+$amountPaise;
      $money=static fn(int $p): string => intdiv($p,100).'.'.str_pad((string)($p%100),2,'0',STR_PAD_LEFT);
      $this->db->prepare('UPDATE wallets SET balance=?,updated_at=NOW() WHERE id=?')->execute([$money($afterPaise),$row['wallet_id']]);
      $this->db->prepare("INSERT INTO wallet_transactions(transaction_code,customer_id,wallet_id,transaction_type,amount,balance_before,balance_after,payment_method,performed_by,description,idempotency_key) VALUES(?,?,?,?,?,?,?,?,?,?,?)")->execute(['TX'.bin2hex(random_bytes(5)),$row['customer_id'],$row['wallet_id'],'RECHARGE',$money($amountPaise),$money($beforePaise),$money($afterPaise),$method,$staff,'Wallet recharge',$key]);
      $this->db->commit(); return ['name'=>$row['name'],'phone'=>$row['phone'],'uid'=>$row['uid'],'balance'=>$money($afterPaise)];
    } catch (Throwable $e) { if ($this->db->inTransaction()) $this->db->rollBack(); throw $e; }
  }
}
