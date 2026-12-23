UPDATE "computers"
SET "reported_inventory" = "reported_inventory" - 'onePassword'
WHERE "reported_inventory" ? 'onePassword';
