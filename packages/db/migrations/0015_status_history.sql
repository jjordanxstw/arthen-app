-- Every status an order has been moved to, and when. The tracking page shows
-- the customer the day and hour each stage was reached; until now only three
-- of the stages left a timestamp behind (confirmed, shipped, cancelled).
--
-- A jsonb array of {status, at} rather than a column per stage: it records
-- every stage there is or will be, and a stage entered twice (a slip
-- rejected and resubmitted) is two entries, which is the truth.

ALTER TABLE "orders" ADD COLUMN "status_history" jsonb DEFAULT '[]'::jsonb NOT NULL;

-- Backfill from the timestamps that were kept, in the order they happen.
UPDATE "orders" SET "status_history" = (
  SELECT COALESCE(jsonb_agg(stamp ORDER BY at), '[]'::jsonb)
  FROM (
    SELECT jsonb_build_object('status', 'pending_payment', 'at', to_char("created_at" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) AS stamp, "created_at" AS at
    UNION ALL
    SELECT jsonb_build_object('status', 'confirmed', 'at', to_char("confirmed_at" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')), "confirmed_at" WHERE "confirmed_at" IS NOT NULL
    UNION ALL
    SELECT jsonb_build_object('status', 'shipped', 'at', to_char("shipped_at" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')), "shipped_at" WHERE "shipped_at" IS NOT NULL
    UNION ALL
    SELECT jsonb_build_object('status', 'cancelled', 'at', to_char("cancelled_at" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')), "cancelled_at" WHERE "cancelled_at" IS NOT NULL
  ) stamps
);
