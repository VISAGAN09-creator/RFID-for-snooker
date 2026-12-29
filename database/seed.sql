USE snooker_academy;
INSERT INTO system_settings(setting_key,setting_value) VALUES ('academy_name','Best Snooker Academy'),('currency','INR'),('billing_mode','PER_MINUTE'),('hourly_rate','300.00'),('minimum_balance','50.00'),('billing_rounding_minutes','1'),('scan_session_seconds','120'),('rfid_simulation_enabled','1');
INSERT INTO snooker_tables(table_name,hourly_rate) VALUES ('Table 1',300.00),('Table 2',300.00),('Table 3',300.00),('Table 4',300.00),('Table 5',300.00);
