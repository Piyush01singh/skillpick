-- Aggregate reports over opted-in installations. Each statement stands alone.
-- Days are UTC days since 1970. "Use" means find, load, feedback or
-- first_search. Nothing here counts people.

-- Setup completion. Denominator: installations that started setup in the last 28 days.
WITH e AS (
  SELECT install_id, json_extract(value, '$.action') AS action,
    json_extract(value, '$.stage') AS stage,
    coalesce(json_extract(value, '$.day'), batches.day) AS day
  FROM batches, json_each(batches.events)
),
started AS (
  SELECT DISTINCT install_id FROM e
  WHERE action = 'setup_start' AND day > CAST(unixepoch('now') / 86400 AS INTEGER) - 28
),
done AS (SELECT DISTINCT install_id FROM e WHERE action = 'setup'),
broke AS (SELECT DISTINCT install_id FROM e WHERE stage = 'setup')
SELECT 'setup_completion' AS report,
  count(*) AS started,
  count(done.install_id) AS completed,
  count(CASE WHEN done.install_id IS NULL THEN broke.install_id END) AS failed,
  round(1.0 * count(done.install_id) / nullif(count(*), 0), 3) AS rate
FROM started
LEFT JOIN done USING (install_id)
LEFT JOIN broke USING (install_id);

-- First successful search. Denominator: installations first seen in the last 28 days.
WITH e AS (
  SELECT install_id, json_extract(value, '$.action') AS action,
    coalesce(json_extract(value, '$.day'), batches.day) AS day
  FROM batches, json_each(batches.events)
),
fresh AS (
  SELECT install_id, max(action IN ('find', 'first_search')) AS searched
  FROM e GROUP BY install_id
  HAVING min(day) > CAST(unixepoch('now') / 86400 AS INTEGER) - 28
)
SELECT 'first_search' AS report,
  count(*) AS installations,
  coalesce(sum(searched), 0) AS searched,
  round(1.0 * sum(searched) / nullif(count(*), 0), 3) AS rate
FROM fresh;

-- Weekly active installations: any use in the 7 complete days before today.
WITH e AS (
  SELECT install_id, json_extract(value, '$.action') AS action,
    coalesce(json_extract(value, '$.day'), batches.day) AS day
  FROM batches, json_each(batches.events)
)
SELECT 'weekly_active' AS report,
  count(DISTINCT install_id) AS weekly_active_installations
FROM e
WHERE action IN ('find', 'load', 'feedback', 'first_search')
  AND day BETWEEN CAST(unixepoch('now') / 86400 AS INTEGER) - 7
    AND CAST(unixepoch('now') / 86400 AS INTEGER) - 1;

-- Seven-day retention. Denominator: installations first seen 8 to 35 days ago.
WITH e AS (
  SELECT install_id, json_extract(value, '$.action') AS action,
    coalesce(json_extract(value, '$.day'), batches.day) AS day
  FROM batches, json_each(batches.events)
),
cohort AS (
  SELECT install_id, min(day) AS first FROM e GROUP BY install_id
  HAVING min(day) BETWEEN CAST(unixepoch('now') / 86400 AS INTEGER) - 35
    AND CAST(unixepoch('now') / 86400 AS INTEGER) - 8
),
flags AS (
  SELECT cohort.install_id,
    coalesce(max(e.day BETWEEN first + 1 AND first + 7), 0) AS within7,
    coalesce(max(e.day = first + 7), 0) AS on7
  FROM cohort
  LEFT JOIN e ON e.install_id = cohort.install_id
    AND e.action IN ('find', 'load', 'feedback', 'first_search')
  GROUP BY cohort.install_id
)
SELECT 'retention_7d' AS report,
  count(*) AS cohort,
  coalesce(sum(within7), 0) AS returned_days_1_to_7,
  coalesce(sum(on7), 0) AS active_on_day_7,
  round(1.0 * sum(within7) / nullif(count(*), 0), 3) AS rate
FROM flags;

-- Skill loads in the last 28 days. A null ID is a skill outside the public catalog.
WITH e AS (
  SELECT install_id, json_extract(value, '$.action') AS action,
    json_extract(value, '$.skill_id') AS skill_id,
    coalesce(json_extract(value, '$.day'), batches.day) AS day
  FROM batches, json_each(batches.events)
)
SELECT 'skill_loads' AS report, skill_id,
  count(*) AS loads, count(DISTINCT install_id) AS installations
FROM e
WHERE action = 'load' AND day > CAST(unixepoch('now') / 86400 AS INTEGER) - 28
GROUP BY skill_id ORDER BY loads DESC LIMIT 25;

-- Failures by stage in the last 28 days, with active installations for scale.
WITH e AS (
  SELECT install_id, json_extract(value, '$.stage') AS stage,
    coalesce(json_extract(value, '$.day'), batches.day) AS day
  FROM batches, json_each(batches.events)
),
recent AS (SELECT * FROM e WHERE day > CAST(unixepoch('now') / 86400 AS INTEGER) - 28)
SELECT 'failures' AS report, stage,
  count(*) AS failures, count(DISTINCT install_id) AS installations,
  (SELECT count(DISTINCT install_id) FROM recent) AS reporting_installations
FROM recent WHERE stage IS NOT NULL
GROUP BY stage ORDER BY failures DESC;
