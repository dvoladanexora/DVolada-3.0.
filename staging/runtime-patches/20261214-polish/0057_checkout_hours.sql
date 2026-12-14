-- QA additive. Persisted profile hours use Monday first; Honduras local time UTC−06:00.
-- Missing profile remains under the existing manual online_state gate.
CREATE TRIGGER IF NOT EXISTS trg_checkout_restaurant_hours
BEFORE INSERT ON online_orders
WHEN EXISTS(SELECT 1 FROM restaurant_profiles WHERE restaurant_id=NEW.restaurant_id)
BEGIN
 SELECT CASE WHEN NOT EXISTS (
  WITH local_clock AS (
   SELECT ((CAST(strftime('%w','now','-6 hours') AS INTEGER)+6)%7) AS weekday,
          strftime('%H:%M','now','-6 hours') AS minute
  ), hours AS (
   SELECT json_extract(r.hours,'$['||c.weekday||'][0]') AS today_open,
          json_extract(r.hours,'$['||c.weekday||'][1]') AS today_close,
          json_extract(r.hours,'$['||((c.weekday+6)%7)||'][0]') AS yesterday_open,
          json_extract(r.hours,'$['||((c.weekday+6)%7)||'][1]') AS yesterday_close,
          c.minute AS minute
     FROM restaurant_profiles r CROSS JOIN local_clock c
    WHERE r.restaurant_id=NEW.restaurant_id AND json_type(r.hours)='array' AND json_array_length(r.hours)=7
  )
  SELECT 1 FROM hours
  WHERE (
   today_open GLOB '[0-2][0-9]:[0-5][0-9]' AND today_close GLOB '[0-2][0-9]:[0-5][0-9]'
   AND today_open<'24:00' AND today_close<'24:00'
   AND minute>=today_open AND ((today_open<today_close AND minute<today_close) OR today_open>today_close)
  ) OR (
   yesterday_open GLOB '[0-2][0-9]:[0-5][0-9]' AND yesterday_close GLOB '[0-2][0-9]:[0-5][0-9]'
   AND yesterday_open<'24:00' AND yesterday_close<'24:00'
   AND yesterday_open>yesterday_close AND minute<yesterday_close
  )
 ) THEN RAISE(ABORT,'RESTAURANT_HOURS_CLOSED') END;
END;
