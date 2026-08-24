-- Handwritten, concurrency-safe inventory + order-number functions.
-- All are single-statement conditional updates: Postgres row locks serialize
-- concurrent callers, so no advisory locks and no read-modify-write races.

CREATE OR REPLACE FUNCTION claim_quota(p_variant_id uuid, p_qty int)
RETURNS boolean
LANGUAGE sql
AS $$
  WITH updated AS (
    UPDATE variants
    SET claimed = claimed + p_qty
    WHERE id = p_variant_id
      AND p_qty > 0
      AND (quota IS NULL OR claimed + p_qty <= quota)
    RETURNING id
  )
  SELECT EXISTS (SELECT 1 FROM updated);
$$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION release_quota(p_variant_id uuid, p_qty int)
RETURNS boolean
LANGUAGE sql
AS $$
  WITH updated AS (
    UPDATE variants
    SET claimed = GREATEST(claimed - p_qty, 0)
    WHERE id = p_variant_id AND p_qty > 0
    RETURNING id
  )
  SELECT EXISTS (SELECT 1 FROM updated);
$$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION reserve_stock(p_variant_id uuid, p_qty int)
RETURNS boolean
LANGUAGE sql
AS $$
  WITH updated AS (
    UPDATE variants
    SET reserved = reserved + p_qty
    WHERE id = p_variant_id
      AND p_qty > 0
      AND stock - reserved >= p_qty
    RETURNING id
  )
  SELECT EXISTS (SELECT 1 FROM updated);
$$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION release_stock(p_variant_id uuid, p_qty int)
RETURNS boolean
LANGUAGE sql
AS $$
  WITH updated AS (
    UPDATE variants
    SET reserved = GREATEST(reserved - p_qty, 0)
    WHERE id = p_variant_id AND p_qty > 0
    RETURNING id
  )
  SELECT EXISTS (SELECT 1 FROM updated);
$$;
--> statement-breakpoint

-- Consumes an order's reservations on payment approval. Pre-order claims stay
-- claimed (that IS the sale); stocked units convert reserved -> sold.
-- Returns the consumed rows so the caller can write inventory_movements.
CREATE OR REPLACE FUNCTION confirm_reservation(p_order_id uuid)
RETURNS TABLE(variant_id uuid, qty int, mode reservation_mode)
LANGUAGE sql
AS $$
  WITH consumed AS (
    UPDATE reservations r
    SET released = true
    WHERE r.order_id = p_order_id AND r.released = false
    RETURNING r.variant_id, r.qty, r.mode
  ),
  stock_totals AS (
    SELECT c.variant_id AS vid, SUM(c.qty)::int AS total
    FROM consumed c
    WHERE c.mode = 'stock'
    GROUP BY c.variant_id
  ),
  stock_sold AS (
    UPDATE variants v
    SET reserved = GREATEST(v.reserved - st.total, 0),
        stock = GREATEST(v.stock - st.total, 0)
    FROM stock_totals st
    WHERE v.id = st.vid
    RETURNING v.id
  )
  SELECT c.variant_id, c.qty, c.mode FROM consumed c;
$$;
--> statement-breakpoint

-- Releases every overdue, still-held reservation of orders that are still
-- waiting for payment. Flipping `released` in the same statement that selects
-- the rows makes repeated runs a no-op: nothing is ever double-released.
-- Orders in payment_submitted keep their hold while the slip is under review.
CREATE OR REPLACE FUNCTION release_expired_reservations(p_now timestamptz)
RETURNS TABLE(reservation_id uuid, order_id uuid, variant_id uuid, qty int, mode reservation_mode)
LANGUAGE sql
AS $$
  WITH expired AS (
    UPDATE reservations r
    SET released = true
    FROM orders o
    WHERE o.id = r.order_id
      AND r.released = false
      AND r.expires_at < p_now
      AND o.status = 'pending_payment'
    RETURNING r.id, r.order_id, r.variant_id, r.qty, r.mode
  ),
  quota_totals AS (
    SELECT e.variant_id AS vid, SUM(e.qty)::int AS total
    FROM expired e
    WHERE e.mode = 'quota'
    GROUP BY e.variant_id
  ),
  quota_released AS (
    UPDATE variants v
    SET claimed = GREATEST(v.claimed - qt.total, 0)
    FROM quota_totals qt
    WHERE v.id = qt.vid
    RETURNING v.id
  ),
  stock_totals AS (
    SELECT e.variant_id AS vid, SUM(e.qty)::int AS total
    FROM expired e
    WHERE e.mode = 'stock'
    GROUP BY e.variant_id
  ),
  stock_released AS (
    UPDATE variants v
    SET reserved = GREATEST(v.reserved - st.total, 0)
    FROM stock_totals st
    WHERE v.id = st.vid
    RETURNING v.id
  )
  SELECT e.id, e.order_id, e.variant_id, e.qty, e.mode FROM expired e;
$$;
--> statement-breakpoint

-- Atomic per-Bangkok-day sequence for PO-YYMMDD-XXXX numbers.
CREATE OR REPLACE FUNCTION next_order_number(p_date_key text)
RETURNS int
LANGUAGE sql
AS $$
  INSERT INTO order_counters (date_key, counter)
  VALUES (p_date_key, 1)
  ON CONFLICT (date_key) DO UPDATE SET counter = order_counters.counter + 1
  RETURNING counter;
$$;
