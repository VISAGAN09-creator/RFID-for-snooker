ALTER TABLE public.settings
  ALTER COLUMN club_name SET DEFAULT 'Best Snooker Academy',
  ALTER COLUMN receipt_footer SET DEFAULT 'Thank you for playing at Best Snooker Academy!',
  ALTER COLUMN club_logo_emoji SET DEFAULT 'BS';

UPDATE public.settings
SET
  club_name = 'Best Snooker Academy',
  receipt_footer = replace(receipt_footer, 'CueClub', 'Best Snooker Academy'),
  club_logo_emoji = 'BS';
