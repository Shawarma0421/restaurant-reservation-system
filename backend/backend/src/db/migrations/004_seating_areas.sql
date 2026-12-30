-- Seating areas (design brief): each table belongs to an area such as "Window" or "Outdoor terrace".
-- Customers may pick an area when booking; the booking page shows how many tables are left in each.
ALTER TABLE dining_tables ADD COLUMN area VARCHAR(30) NOT NULL DEFAULT 'Main dining room';

-- Spread existing tables over three areas so every branch starts with a choice (managers can change this)
WITH ranked AS (
  SELECT id, row_number() OVER (PARTITION BY branch_id ORDER BY label) AS rn FROM dining_tables
)
UPDATE dining_tables t
   SET area = CASE ranked.rn % 3 WHEN 1 THEN 'Main dining room' WHEN 2 THEN 'Window' ELSE 'Outdoor terrace' END
  FROM ranked WHERE ranked.id = t.id;

-- The area the customer asked for (NULL = no preference)
ALTER TABLE reservations ADD COLUMN seating_area VARCHAR(30);
