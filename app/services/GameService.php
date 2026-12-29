<?php
declare(strict_types=1);
final class GameService {
  public function __construct(private PDO $db) {}
  private function paise(string $money): int { [$r,$p]=array_pad(explode('.', $money, 2),2,''); return (int)$r*100+(int)str_pad($p,2,'0'); }
  private function money(int $paise): string { return intdiv($paise,100).'.'.str_pad((string)($paise%100),2,'0',STR_PAD_LEFT); }
  private function setting(string $key, string $fallback): string { $q=$this->db->prepare('SELECT setting_value FROM system_settings WHERE setting_key=?');$q->execute([$key]);return (string)($q->fetchColumn() ?: $fallback); }
  public function start(string $uid,int $tableId,int $staff): array {
    $this->db->beginTransaction();
    try {
      $t=$this->db->prepare('SELECT id,table_status,hourly_rate FROM snooker_tables WHERE id=? FOR UPDATE');$t->execute([$tableId]);$table=$t->fetch();if(!$table||$table['table_status']!=='FREE')throw new RuntimeException('That table is not available.');
      $c=$this->db->prepare('SELECT c.id card_id,c.customer_id,c.card_status,cu.name,w.id wallet_id,w.balance FROM rfid_cards c JOIN customers cu ON cu.id=c.customer_id JOIN wallets w ON w.customer_id=cu.id WHERE c.card_uid=? FOR UPDATE');$c->execute([$uid]);$card=$c->fetch();if(!$card||$card['card_status']!=='ACTIVE')throw new RuntimeException('Unknown or inactive card.');
      $minimum=$this->paise($this->setting('minimum_balance','50.00'));if($this->paise((string)$card['balance'])<$minimum)throw new RuntimeException('Insufficient balance to authorize a game.');
      $active=$this->db->prepare("SELECT id FROM game_sessions WHERE customer_id=? AND session_status='ACTIVE' LIMIT 1");$active->execute([$card['customer_id']]);if($active->fetch())throw new RuntimeException('This customer already has an active game.');
      $rate=$this->paise((string)$table['hourly_rate']);$code='G'.date('ymdHis').bin2hex(random_bytes(2));$this->db->prepare("INSERT INTO game_sessions(session_code,customer_id,table_id,started_at,rate,session_status,started_by) VALUES(?,?,?,NOW(),?,'ACTIVE',?)")->execute([$code,$card['customer_id'],$tableId,$this->money($rate),$staff]);$id=(int)$this->db->lastInsertId();$this->db->prepare("UPDATE snooker_tables SET table_status='PLAYING' WHERE id=?")->execute([$tableId]);$this->db->commit();return ['id'=>$id,'customer'=>$card['name'],'table'=>$tableId,'rate'=>$this->money($rate)];
    } catch(Throwable $e){if($this->db->inTransaction())$this->db->rollBack();throw $e;}
  }
  public function end(int $sessionId,int $staff): array {
    $this->db->beginTransaction();
    try {
      $x=$this->db->prepare('SELECT table_id FROM game_sessions WHERE id=?');$x->execute([$sessionId]);$tableId=$x->fetchColumn();if(!$tableId)throw new RuntimeException('Game session not found.');
      $this->db->prepare('SELECT id FROM snooker_tables WHERE id=? FOR UPDATE')->execute([$tableId]);
      $q=$this->db->prepare('SELECT s.*,w.id wallet_id,w.balance,c.name FROM game_sessions s JOIN wallets w ON w.customer_id=s.customer_id JOIN customers c ON c.id=s.customer_id WHERE s.id=? FOR UPDATE');$q->execute([$sessionId]);$s=$q->fetch();if(!$s||$s['session_status']!=='ACTIVE')throw new RuntimeException('Game is already closed.');
      $time=$this->db->prepare('SELECT TIMESTAMPDIFF(SECOND,?,NOW())');$time->execute([$s['started_at']]);$seconds=(int)$time->fetchColumn();$mins=max(1,(int)ceil(max(0,$seconds)/60));$round=max(1,(int)$this->setting('billing_rounding_minutes','1'));$mins=(int)(ceil($mins/$round)*$round);$rate=$this->paise((string)$s['rate']);$charge=intdiv($rate*$mins+3599,3600);$balance=$this->paise((string)$s['balance']);$charge=min($charge,$balance);
      $after=$balance-$charge;$money=fn(int $p)=>$this->money($p);$this->db->prepare("UPDATE wallets SET balance=?,updated_at=NOW() WHERE id=?")->execute([$money($after),$s['wallet_id']]);$this->db->prepare("INSERT INTO wallet_transactions(transaction_code,customer_id,wallet_id,transaction_type,amount,balance_before,balance_after,payment_method,performed_by,description,idempotency_key) VALUES(?,?,?,?,?,?,?,?,?,?,?)")->execute(['TX'.bin2hex(random_bytes(5)),$s['customer_id'],$s['wallet_id'],'GAME_DEDUCTION',$money($charge),$money($balance),$money($after),'SYSTEM',$staff,'Snooker game charge','game-'.$sessionId]);$this->db->prepare("UPDATE game_sessions SET ended_at=NOW(),duration_minutes=?,total_amount=?,session_status='COMPLETED',ended_by=? WHERE id=? AND session_status='ACTIVE'")->execute([$mins,$money($charge),$staff,$sessionId]);$this->db->prepare("UPDATE snooker_tables SET table_status='FREE' WHERE id=?")->execute([$tableId]);$this->db->commit();return ['customer'=>$s['name'],'minutes'=>$mins,'amount'=>$money($charge),'balance'=>$money($after)];
    } catch(Throwable $e){if($this->db->inTransaction())$this->db->rollBack();throw $e;}
  }
}
