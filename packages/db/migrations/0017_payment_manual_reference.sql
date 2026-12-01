-- What the owner typed when confirming a transfer by hand: "SCB 14:32 ฿890
-- from SOMCHAI". Set by Mark as paid and Confirm late payment, the two paths
-- that confirm money without a reviewed slip. The payments page shows it next
-- to the amount so every bank credit can be ticked off against an order.

ALTER TABLE "payments" ADD COLUMN "manual_reference" text;
