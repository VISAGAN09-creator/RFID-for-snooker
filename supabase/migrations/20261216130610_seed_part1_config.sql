/*
# Seed part 1: settings, tiers, rules, game types, tables, staff, products, packages
*/

INSERT INTO settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

INSERT INTO loyalty_tiers (id, name, min_lifetime_spend_paise, perks, color, sort_order) VALUES
  ('bronze','Bronze',0,'Welcome drink on joining','#CD7F32',1),
  ('silver','Silver',500000,'5% off canteen, priority queue','#C0C0C0',2),
  ('gold','Gold',1500000,'Free 30 min every 10 hrs, 10% off canteen','#D4AF37',3),
  ('platinum','Platinum',5000000,'Free monthly pack, birthday table free','#E5E4E2',4)
ON CONFLICT (id) DO NOTHING;

INSERT INTO bonus_rules (min_recharge_paise, bonus_paise, active, label) VALUES
  (100000, 10000, true, 'Recharge 1000, get 100 free'),
  (50000, 4000, true, 'Recharge 500, get 40 free')
ON CONFLICT DO NOTHING;

INSERT INTO game_types (id, name, pricing_mode, rate_paise) VALUES
  ('SNOOKER','Snooker','PER_MINUTE',500),
  ('WINNER_STAYS','Winner Stays','PER_FRAME',10000)
ON CONFLICT (id) DO NOTHING;

INSERT INTO club_tables (number, name, table_type, status, hourly_rate_paise, pos_row, pos_col) VALUES
  (1,'Table 1','SNOOKER','FREE',30000,0,0),
  (2,'Table 2','SNOOKER','FREE',30000,0,1),
  (3,'Table 3','SNOOKER','FREE',30000,0,2),
  (4,'Champions Table','WINNER_STAYS','FREE',30000,1,0),
  (5,'Table 5','SNOOKER','FREE',30000,1,1)
ON CONFLICT (number) DO NOTHING;

INSERT INTO profiles (full_name, role, pin, active) VALUES
  ('Ravi (Staff)','STAFF','1234',true),
  ('Meena (Owner)','OWNER','0000',true)
ON CONFLICT DO NOTHING;

INSERT INTO products (name, category, price_paise, emoji, available, sort_order) VALUES
  ('Masala Chai','Beverages',2000,'tea',true,1),
  ('Filter Coffee','Beverages',2500,'coffee',true,2),
  ('Cold Drink (Bottle)','Beverages',4000,'soda',true,3),
  ('Mineral Water','Beverages',2000,'water',true,4),
  ('Samosa','Snacks',3000,'samosa',true,5),
  ('Vada Pav','Snacks',2500,'vadapav',true,6),
  ('Chips','Snacks',2000,'chips',true,7),
  ('Sandwich','Snacks',6000,'sandwich',true,8)
ON CONFLICT DO NOTHING;

INSERT INTO packages (name, hours, price_paise) VALUES
  ('10-Hour Pack',10,270000),
  ('20-Hour Pack',20,500000),
  ('5-Hour Trial',5,140000)
ON CONFLICT DO NOTHING;
