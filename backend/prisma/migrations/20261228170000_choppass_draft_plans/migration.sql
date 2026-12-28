-- The supplied catalog is seeded as drafts. Administrators choose real MenuItem records before publishing.
WITH seed(category, slug, name, description, price, duration_value, duration_unit, total_meals, meals_per_delivery, beneficiaries, weekdays, gifting, start_time, end_time, featured) AS (
  VALUES
  ('Student','choppass-student','ChopPass Student','Study more. Spend less on food.',10000,1,'week',5,1,1,ARRAY[1,2,3,4,5],false,'10:00','19:00',true),
  ('Weekly','choppass-weekly','ChopPass Weekly','Your meals for the week, sorted.',15000,1,'week',5,1,1,ARRAY[1,2,3,4,5,6,7],false,'10:00','19:00',true),
  ('Monthly','choppass-work','ChopPass Work','Focus on work. We will handle lunch.',56000,1,'month',20,1,1,ARRAY[1,2,3,4,5],false,'10:00','19:00',true),
  ('Monthly','choppass-premium','ChopPass Premium','A fresh meal every day.',81000,30,'day',30,1,1,ARRAY[1,2,3,4,5,6,7],false,'10:00','19:00',false),
  ('Couples','choppass-duo','ChopPass Duo','Chop together. Save together.',28000,1,'week',10,2,2,ARRAY[1,2,3,4,5,6,7],false,'10:00','19:00',false),
  ('Family','choppass-family','ChopPass Family','More family time. Less cooking.',50000,1,'week',20,4,4,ARRAY[1,2,3,4,5,6,7],false,'10:00','19:00',false),
  ('Gift','choppass-love','ChopPass Love','Send love, one meal at a time.',15000,1,'week',5,1,1,ARRAY[1,2,3,4,5,6,7],true,'10:00','19:00',true),
  ('Flexible','choppass-flex','ChopPass Flex','Your meals. Your schedule.',30000,30,'day',10,1,1,ARRAY[1,2,3,4,5,6,7],false,'10:00','19:00',false),
  ('Specialized','choppass-weekend','ChopPass Weekend','Rest. Relax. We will handle the food.',24000,4,'week',8,1,1,ARRAY[6,7],false,'10:00','19:00',false),
  ('Specialized','choppass-trial','ChopPass Trial','Experience ChopPass for three days.',9000,3,'day',3,1,1,ARRAY[1,2,3,4,5,6,7],false,'10:00','19:00',false),
  ('Specialized','choppass-breakfast','ChopPass Breakfast','Breakfast meals delivered from 10 AM.',30000,1,'month',20,1,1,ARRAY[1,2,3,4,5],false,'10:00','11:30',false),
  ('Specialized','choppass-lunch','ChopPass Lunch','Your daily lunch, taken care of.',56000,1,'month',20,1,1,ARRAY[1,2,3,4,5],false,'11:30','15:00',false),
  ('Specialized','choppass-dinner','ChopPass Dinner','Enjoy dinner without cooking.',60000,1,'month',20,1,1,ARRAY[1,2,3,4,5,6,7],false,'16:00','19:00',false),
  ('Specialized','choppass-fit','ChopPass Fit','Balanced meals for active lifestyles.',70000,1,'month',20,1,1,ARRAY[1,2,3,4,5,6,7],false,'10:00','19:00',false),
  ('Specialized','choppass-local','ChopPass Local','Enjoy traditional Cameroonian meals.',12500,1,'week',5,1,1,ARRAY[1,2,3,4,5,6,7],false,'10:00','19:00',false),
  ('Specialized','choppass-full-day','ChopPass Full Day','Two meals every day.',150000,30,'day',60,1,1,ARRAY[1,2,3,4,5,6,7],false,'10:00','19:00',false),
  ('Business','choppass-business-starter','ChopPass Business Starter','Monthly meals for five employees.',250000,1,'month',100,5,5,ARRAY[1,2,3,4,5],false,'10:00','19:00',false),
  ('Business','choppass-business-growth','ChopPass Business Growth','Monthly meals for ten employees.',480000,1,'month',200,10,10,ARRAY[1,2,3,4,5],false,'10:00','19:00',false),
  ('Business','choppass-business-pro','ChopPass Business Pro','Monthly meals for twenty employees.',920000,1,'month',400,20,20,ARRAY[1,2,3,4,5],false,'10:00','19:00',false),
  ('Business','choppass-business-enterprise','ChopPass Business Enterprise','Monthly meals for fifty employees.',2200000,1,'month',1000,50,50,ARRAY[1,2,3,4,5],false,'10:00','19:00',false)
)
INSERT INTO "ChopPassPlan" (id, category, slug, name, description, price, "durationValue", "durationUnit", "durationDays", "mealCount", "mealsPerDelivery", beneficiaries, featured, rules, "updatedAt")
SELECT 'seed-' || slug, category, slug, name, description, price, duration_value, duration_unit,
  CASE duration_unit WHEN 'week' THEN duration_value * 7 WHEN 'month' THEN duration_value * 30 ELSE duration_value END,
  total_meals, meals_per_delivery, beneficiaries, featured,
  jsonb_build_object(
    'deliveryDays', to_jsonb(ARRAY(SELECT CASE WHEN day_number = 7 THEN 0 ELSE day_number END FROM unnest(weekdays) AS day_number)),
    'timeWindows', jsonb_build_array(start_time || '-' || end_time),
    'defaultTimeSlots', CASE WHEN slug = 'choppass-full-day' THEN jsonb_build_array('12:00','18:00') ELSE jsonb_build_array(start_time) END,
    'allowMealChange', true, 'allowDayChange', true, 'allowTimeChange', true,
    'allowAddressChange', true, 'allowReschedule', true, 'allowGifting', gifting,
    'modificationDeadlineHours', 12
  ), NOW()
FROM seed
ON CONFLICT (slug) DO NOTHING;
